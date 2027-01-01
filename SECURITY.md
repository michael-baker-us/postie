# Security

## Reporting a vulnerability

Keep vulnerability details out of public issues. If the repository offers [Report a vulnerability](https://github.com/michael-baker-us/postie/security/advisories/new), use that private form. Otherwise [request a private channel](https://github.com/michael-baker-us/postie/issues/new) with only the message “How can I send a private security report?” Wait for a private channel before sharing any details.

In the private report, include the affected commit or package version, OS, Node.js version, impact and a minimal reproduction with synthetic data. Remove credentials, cookies, identifying details and private URLs. If a credential was exposed, revoke or rotate it. Deleting the latest copy leaves older copies in Git history.

## Running Postie safely

- The server binds to `127.0.0.1`. Browser API requests are checked for host and origin. Local programs can still reach the server. Avoid public tunnels, port forwarding and shared hosts.
- Review collections, cURL imports, scripts, endpoints, redirects, variables and data files before running them. The app and native CLI use a separate Node process with restricted filesystem reads, worker access and an empty initial environment. Scripts can make requests to local and external services. [Node permissions](https://nodejs.org/api/permissions.html) do not safely isolate hostile code.
- Newman uses its own file access, networking and script settings. Only run trusted collections and plugins. Avoid putting credentials in command-line arguments or shell history.
- The [Pages demo](https://michael-baker-us.github.io/postie/) is a hosted, simulated workspace. GitHub serves the site. Use sample data only. The demo does not send entered requests, run custom scripts or persist the workspace on reload.

## Where data lives

| Location              | Contents and precautions                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace directory   | Plaintext YAML collections, environments, specs and run configurations. Set `POSTIE_HOME` to a private directory. Verify ignores with `git check-ignore` before saving secrets. Masked fields are still plaintext. |
| Workspace `.local/`   | Optional run summaries, item names, IDs, methods and fingerprints. [Run comparisons](docs/guide.md#run-history) can read local Git history. Avoid secrets in names.                                                |
| Browser storage       | Preferences, workspace selection, open tab IDs and groups can remain between visits. Clear site data to reset browser settings. This leaves workspace files intact.                                                |
| Browser memory        | Drafts, response data, cookies, console and request history are session data. Save intentional edits before reloading.                                                                                             |
| Downloads and exports | Reports, bodies, Newman exports and CI artifacts may expose data even with masking. Inspect them before sharing. Clearing history leaves downloaded files intact.                                                  |

## Dependency review

Run `npm ci` and `npm audit` in the checkout. The lockfile pins the reviewed tree. For the packaged CLI, [extract it and restore the bundled lockfile](docs/cli.md#get-started), then run `npm ci --omit=dev` and `npm audit --omit=dev`. Direct global or project installs of the tarball can reintroduce vulnerable versions of Handlebars, node-forge and other packages because [npm applies overrides only at the project root](https://docs.npmjs.com/cli/v10/configuring-npm/package-json/#overrides).

The Postman Collection SDK brings in [Faker](https://github.com/advisories/GHSA-qxc2-j82w-r537). Optional Newman includes an older [CSV parser](https://github.com/advisories/GHSA-8cw4-87c7-c6xx). Postie’s own runner uses a separate parser. Review upstream fixes and test compatibility before changing the pinned SDK or Newman dependencies. See the [release checklist](docs/releasing.md) for validation.
