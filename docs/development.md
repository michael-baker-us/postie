# Developing Postie

[README](../README.md) · [User guide](guide.md) · [Releasing](releasing.md) · [Security](../SECURITY.md)

Use Node.js 22.13 or newer. Run `npm ci` once, then `npm run dev` to serve the app at [127.0.0.1:3210](http://127.0.0.1:3210). Refresh after UI changes and restart the process after server changes. To test the production bundle, use `npm run build` followed by `npm start`.

Postie uses strict TypeScript throughout. Run `npm run typecheck` to check the app, demo, server, CLI, tooling, and tests without building. Node runs the server and scripts directly with type stripping. Use explicit `.ts` extensions for local Node imports and `import type` for types. Keep pre-request and post-response scripts in JavaScript for compatibility with the sandbox and Newman.

## Configuration

The source server uses `workspace/` at the repository root and binds to `127.0.0.1:3210`. Set `POSTIE_HOME` to an absolute directory for a separate workspace and `PORT` to an unused port. These are process environment variables. The server does not load a dotenv file. Use the same values in every terminal that needs the same workspace and sample server.

```sh
export POSTIE_HOME="$(mktemp -d)"
export PORT=3211
npm run dev
```

This POSIX example creates a temporary directory. In PowerShell, set `$env:POSTIE_HOME` and `$env:PORT` instead. Open [127.0.0.1:3211](http://127.0.0.1:3211). A fresh primary workspace seeds samples. Additional workspaces start empty. The [native CLI](cli.md#choose-what-to-run) also accepts `--workspace`. Back up older JSON workspaces before the [automatic YAML migration](guide.md#files-and-git).

## Architecture

The browser calls the loopback server in `server/http.ts`. The server checks browser API requests, reads and writes workspace YAML with revision checks, and delegates execution to a disposable request worker. The native CLI shares the worker and collection logic. Newman runs separately. The Pages build uses an in-memory simulator. Keep browser code free of Node-only imports and keep workspace data out of static assets. See [where data lives](../SECURITY.md#where-data-lives).

### Repository layout

`src/main.tsx` loads the local workspace and restores its session. `src/app/App.tsx` connects the feature modules. Shared data types and request helpers live in `src/model.ts`, browser HTTP and download code in `src/api.ts`, and stored preferences in `src/preferences.ts`.

| Directory                    | Responsibility                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                   | App layout, settings, dialogs, shortcuts, themes, and console                                                        |
| `src/workspace/`             | Collection tree, environments, search, imports, drafts, and undo history                                             |
| `src/editor/`                | Request editing, sending, responses, autocomplete, and split views                                                   |
| `src/search/`, `src/specs/`  | Workspace indexing, OpenAPI inspection and request generation                                                        |
| `src/capture/`               | Response field selection, conditions, and variable capture                                                           |
| `src/runner/`                | Saved run configurations, request order, results, and local timing trends                                            |
| `src/tabs/`                  | Open tabs, groups, pinning, and drag behavior                                                                        |
| `src/help/`                  | Searchable in-app guides and CLI reference                                                                           |
| `src/ui/`                    | Shared controls, menus, and tooltips                                                                                 |
| `src/styles/`                | Feature styles in the order defined by `src/style.css`. The theme picker module loads the color palettes separately. |
| `shared/`                    | API and worker message types shared by the browser and server                                                        |
| `cli/`                       | Native Postie commands, CI checks and report writers                                                                 |
| `server/`                    | Local HTTP server, file storage, runner profiles and history, request worker, and Newman CLI                         |
| `demo/`                      | Browser-only sample API, temporary workspace and Pages smoke tests                                                   |
| `tests/`, `e2e/`, `scripts/` | Node tests, Playwright tests, and coverage tooling                                                                   |

## Native CLI

`npm run build:cli` bundles the TypeScript CLI and its restricted worker into `build/`. `npm run postie -- list` rebuilds and runs it directly from the checkout. The production build also includes the CLI. Run `npm pack` to create a local installable package with the browser build. See the [CLI guide](cli.md) for examples.

The packaged worker uses a pinned Postman Runtime build. `scripts/build-runtime.ts` replaces the internal instruction queue’s zero-delay continuation timer with `setImmediate`. It leaves script timers, request delays, Newman and the source server intact. Review that scheduling point on runtime upgrades. `npm run benchmark:cli` compares native YAML, native JSON and Newman JSON using one status assertion per request, a warm-up and five timed runs in rotating order. Times include process startup.

## Updating Help

Edit [the user guide](guide.md) or [the CLI guide](cli.md) to update in-app Help. When adding or renaming a heading, update its ID in `src/help/topics.ts`. The command reference uses the CLI’s own help text. Capture screenshots in a temporary sample workspace and save them as PNG files in `docs/images/help/`. Run `npm run test:ui -- e2e/help.spec.ts` to check the bundled guides.

## Verification

```sh
npm test
npm run test:ui
npm run test:demo
```

The Node suite tests the client modules, HTTP server, request worker, file storage, native CLI, and Newman integration. The UI suite builds the app and drives headless Chrome against a temporary workspace on port 3275. It requires Google Chrome installed locally.

For [large collection and load tests](performance.md), run `npm run test:performance`. This opt-in suite builds Postie, writes temporary workspaces, drives Chrome and sends requests to an isolated local demo API.

Run one UI file with `npm run test:ui -- e2e/split.spec.ts`. For a fast rerun after building, use `npx --offline playwright test e2e/split.spec.ts`. Run `npx --offline prettier --check src/app/App.tsx` with the paths you changed. There is no separate linter configured.

GitHub Actions runs the suites on pushes to `main` and on pull requests. It validates local links, dependency notices, both static builds and a temporary npm package. See the [release checklist](releasing.md) to reproduce these checks.

### Browser demo

`npm run build:demo` builds the same editor with an in-memory workspace and the sample data from `server/demo.ts`. Preview it with `npx vite preview --outDir dist-demo --base /postie/`. Add `#tour` to the URL to open the guide. `npm run test:demo` verifies the built site under this subpath.

After checks pass on `main`, GitHub Actions publishes only `dist-demo/` to GitHub Pages. The local workspace and Node server stay out of the published site.

### Coverage

Run `npm run coverage` to test the Node, UI and demo suites with instrumentation. Open `coverage/index.html` for the per-file results or use `coverage/coverage-summary.json` for automation. This run uses the Vite development server and leaves the production build untouched.

Coverage includes every executable TypeScript file in `src/` and `server/`, including files the tests never import. The command requires 100% line and function coverage for every file. The files under `server/` also require 100% of statements and branches. The separate `cli/` directory has integration tests but is outside that per-file gate. To require all four measures for the client too, run `npm run coverage -- --strict`.

## Troubleshooting

| Symptom                                           | Check                                                                                                                                              |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server reports a missing build or CLI entry point | From the root run `npm ci` and `npm run build`. Use Node 22.13+ for TypeScript stripping.                                                          |
| Address already in use                            | Set `PORT` for the app. Free 3275 for UI tests and 3388 for demo tests.                                                                            |
| Chrome executable missing                         | Install Google Chrome. Both Playwright configurations select the Chrome channel.                                                                   |
| Sample requests fail in the CLI                   | Start the local app first. Check the port, workspace and Development environment in both terminals.                                                |
| Edits conflict with disk                          | Preserve unsaved edits, then use **Reload from disk**. Review Git changes before retrying a save.                                                  |
| Notice check fails                                | Reinstall with `npm ci`, including optional packages. Review the [dependency changes](releasing.md#dependency-review) before regenerating notices. |
