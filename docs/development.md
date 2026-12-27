# Developing Postie

[README](../README.md) · [User guide](guide.md)

Use Node.js 22.13 or newer. Run `npm ci` once, then `npm run dev` to serve the app at [127.0.0.1:3210](http://127.0.0.1:3210). Refresh after UI changes and restart the process after server changes. To test the production bundle, use `npm run build` followed by `npm start`.

Postie uses strict TypeScript throughout. Run `npm run typecheck` to check the app, demo, server, CLI, tooling, and tests without building. Node runs the server and scripts directly with type stripping. Use explicit `.ts` extensions for local Node imports and `import type` for types. Keep pre-request and post-response scripts in JavaScript for compatibility with the sandbox and Newman.

## Repository layout

`src/main.tsx` loads the local workspace and restores its session. `src/app/App.tsx` connects the feature modules. Shared data types and request helpers live in `src/model.ts`, browser HTTP and download code in `src/api.ts`, and stored preferences in `src/preferences.ts`.

| Directory | Responsibility |
| --- | --- |
| `src/app/` | App layout, settings, dialogs, shortcuts, themes, and console |
| `src/workspace/` | Collection tree, environments, search, imports, drafts, and undo history |
| `src/editor/` | Request editing, sending, responses, autocomplete, and split views |
| `src/capture/` | Response field selection, conditions, and variable capture |
| `src/runner/` | Saved run configurations, request order, results, and local timing trends |
| `src/tabs/` | Open tabs, groups, pinning, and drag behavior |
| `src/help/` | Searchable in-app guides and CLI reference |
| `src/ui/` | Shared controls, menus, and tooltips |
| `src/styles/` | Feature styles in the order defined by `src/style.css`. The theme picker module loads the color palettes separately. |
| `shared/` | API and worker message types shared by the browser and server |
| `cli/` | Native Postie commands, CI checks and report writers |
| `server/` | Local HTTP server, file storage, runner profiles and history, request worker, and Newman CLI |
| `demo/` | Browser-only sample API, temporary workspace and Pages smoke tests |
| `tests/`, `e2e/`, `scripts/` | Node tests, Playwright tests, and coverage tooling |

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

GitHub Actions runs the tests on pushes to `main` and on pull requests. It also checks the license files in the build. When updating Lucide, compare its installed license with [the copy that accompanies the screenshots](licenses/lucide.txt) and update the copy if needed.

### Browser demo

`npm run build:demo` builds the same editor with an in-memory workspace and the sample data from `server/demo.ts`. Preview it with `npx vite preview --outDir dist-demo --base /postie/`. Add `#tour` to the URL to open the guide. `npm run test:demo` verifies the built site under this subpath.

After checks pass on `main`, GitHub Actions publishes only `dist-demo/` to GitHub Pages. The local workspace and Node server stay out of the published site.

### Coverage

Run `npm run coverage` to test both suites with instrumentation. Open `coverage/index.html` for the per-file results or use `coverage/coverage-summary.json` for automation. This run uses the Vite development server and leaves the production build untouched.

Coverage includes every executable TypeScript file in `src/` and `server/`, including files the tests never import. The command requires 100% line and function coverage for every file. Server and CLI files also require 100% of statements and branches. To require all four measures for the client too, run `npm run coverage -- --strict`.
