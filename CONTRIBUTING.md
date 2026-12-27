# Contributing to Postie

Postie focuses on sending HTTP requests and testing collections locally. For a larger change, open an [issue](https://github.com/michael-baker-us/postie/issues) describing the workflow you want to improve. Use the [security policy](SECURITY.md) for vulnerabilities.

## Getting started

1. Install Node.js 22.13 or newer, npm, and Google Chrome for browser tests.
2. Run `npm ci`, then `npm run dev`. Open [Postie](http://127.0.0.1:3210).
3. Use the sample Storefront API for reproductions. Set `POSTIE_HOME` to a temporary directory before launching to keep your changes separate from the tracked examples.

See [Development](docs/development.md) for the project layout, test commands, and coverage requirements.

## Before opening a pull request

- Keep changes focused and add tests for the behavior. For a bug, include the steps to reproduce it and the expected result.
- Run `npm run typecheck`, `npm test`, and `npm run test:ui`. Run `npm run coverage` when changing executable code.
- Update the guide when a workflow changes. For UI changes, include a screenshot with sample data.
- Check `git diff --cached` and `git status`. Keep private workspaces, exports, credentials, and unrelated sample edits out of the patch.
- Include attribution for third-party work and only contribute material you have permission to share under the [project license](LICENSE).
