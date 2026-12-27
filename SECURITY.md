# Security

## Reporting a vulnerability

Use [GitHub’s private reporting form](https://github.com/michael-baker-us/postie/security/advisories/new) if available. If you cannot access the form, open a [public issue](https://github.com/michael-baker-us/postie/issues/new) asking the maintainer for a private contact channel. Keep all vulnerability details and reproduction steps out of that issue.

In the private report, include the commit, Node.js version, operating system, impact, and a minimal reproduction using fake data. Remove credentials, cookies, private URLs, and identifying details from logs and screenshots. Reports should target the current `main` branch. Postie has no separate maintenance branches.

## Running Postie safely

- Keep the server on loopback. Other software on your machine may be able to reach it. Do not expose it through a public tunnel or reverse proxy.
- Review imported collections, scripts, environments, and iteration data before running them. Scripts can make network requests. Use trusted inputs in Postie and Newman.
- **Environment files and exports contain plaintext.** Masking a field only changes its display. Use a separate directory via `POSTIE_HOME` for private work. Before sharing a collection, review URLs, headers, bodies, auth settings, scripts, examples, and variables.
- If a credential was committed or published, revoke or rotate it promptly. Removing the current file leaves earlier copies in Git history.

## Dependency review

Run `npm audit` after `npm ci`. The Postman collection SDK pins a version of [Faker covered by an advisory](https://github.com/advisories/GHSA-qxc2-j82w-r537). Newman also pins an older [CSV parser](https://github.com/advisories/GHSA-8cw4-87c7-c6xx). Postie uses a separate, updated CSV parser in its browser runner. Use trusted data files and review upstream updates before changing these dependencies.

See [Scope and trust](docs/guide.md#scope-and-trust) for the request worker and Newman execution models.
