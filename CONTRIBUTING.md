# Contributing to Postie

Postie focuses on sending HTTP requests and testing collections locally. For a larger change, [open an issue](https://github.com/michael-baker-us/postie/issues) describing the workflow you want to improve. Read the [code of conduct](CODE_OF_CONDUCT.md) and use [private reporting](SECURITY.md#reporting-a-vulnerability) for security issues.

## Get started

Install Node.js 22.13+, npm and Google Chrome. From a checkout, run `npm ci` and start a sample workspace outside the repository. The following example uses a POSIX shell.

```sh
POSTIE_HOME="$(mktemp -d)" npm run dev
```

Open [Postie](http://127.0.0.1:3210) and use the sample Storefront API. See [Development](docs/development.md) for the architecture, troubleshooting and test commands.

## Before opening a pull request

- Keep the change focused and include tests for the behavior. Use a short imperative commit subject, for example `fix: retain the selected environment`.
- Run `npm run typecheck`, `npm test`, `npm run test:ui` and `npm run test:demo`. Run `npm run coverage` for executable changes. Include any checks that failed or were skipped in the PR.
- Update [Help](docs/development.md#updating-help) when a workflow changes. Check local links with `npm run check:docs`. Include sanitized before-and-after screenshots for visual changes.
- Include attribution for third-party work. For dependency changes, follow the [notice review](docs/releasing.md#dependency-review). Only submit original material you have permission to share under the [project license](LICENSE).
- Review `git status`, `git diff --cached` and `git diff --check`. Keep private workspaces, exports, credentials and unrelated sample edits out of the patch.
