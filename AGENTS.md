# Repository Guidelines

## Project structure

Postie is a local HTTP client and CLI. Start at `src/main.tsx` and `src/app/App.tsx`. Keep React features in their respective directories under `src/` and load styles through `src/style.css`. The Node server, YAML storage, imports and request worker live in `server/`. Native commands live in `cli/`. Share API types through `shared/contracts.ts`. The Pages simulator lives in `demo/`. The user and CLI guides in `docs/` also power in-app Help.

## Build and development

Use Node.js 22.13+ and `npm ci`. Run `npm run dev` for the loopback server. Refresh the browser after UI edits and restart for server changes. Run `npm run build` followed by `npm start` to test production assets. Use `npx --offline postie list` to check the built CLI.

## Style and naming

Follow strict TypeScript, two spaces, single quotes and no semicolons. Use PascalCase for React components, camelCase for functions and `use` prefixes for hooks. Use type-only imports and explicit `.ts` extensions in Node modules. Format changed code with the installed Prettier. Keep sandbox scripts in JavaScript.

## Testing

Run `npm run typecheck` and `npm test` for Node tests in `tests/*.test.ts`. Cover changed interactions in `e2e/*.spec.ts` with Playwright. Run `npm run test:ui` and `npm run test:demo` with Google Chrome installed. Prefer role-based locators and observable results over sleeps. See [development](docs/development.md) for coverage and release checks.

## Security and delivery

Use a temporary `POSTIE_HOME` for experiments. Preserve loopback restrictions, worker permissions, workspace revision checks and demo isolation. Never commit real credentials, exports or local history. Review dependency changes with `npm run notices` and inspect the generated diff.

Use focused, imperative commits such as `fix: retain the split after dragging`. Describe the workflow, reproduction, tests and any migration impact in the pull request. Include sanitized screenshots for visual changes. Update in-app Help alongside changed behavior.
