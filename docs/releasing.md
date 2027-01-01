# Checking a Postie release

[Development](development.md) · [Changelog](../CHANGELOG.md) · [Third-party notices](../THIRD_PARTY_NOTICES.md)

Postie builds a local server and browser app, an installable CLI archive and a standalone Pages demo. The package is marked private. The workflow deploys the demo from `main` after checks pass. It does not publish to npm or create GitHub releases.

## Dependency review

Use Node.js 22.13+ and npm with development and optional dependencies installed. Check the lockfile diff, including transitive changes and overrides. Review `npm audit` against [known advisories](../SECURITY.md#dependency-review). Test native and Newman runs before accepting updates. Postman Runtime upgrades also require reviewing [the queue change](development.md#native-cli).

```sh
npm ci
npm run notices
git diff -- THIRD_PARTY_NOTICES.md docs/licenses
npm run check:notices
```

Regenerate only for intentional dependency or attribution changes. The generator reads published package files, groups identical license texts and checks installed names, versions and declarations against the lockfile. Review new licenses, notices, embedded vendors, copyrights and modifications manually. Keep source headers intact. For a new asset outside npm, record provenance and terms in the notices introduction and ship the license with the asset.

When either Postman Sandbox version changes, review its `lib/environment.js`, imports in `lib/sandbox/`, vendored files and declared build versions. Refresh [sandbox notices](licenses/sandbox.txt) from the corresponding npm release archives. Inspect changes to the prebuilt bootcode with upstream if the component list is unclear.

The esbuild and Rollup platform variants use the matching parent package terms. The macOS-only fsevents license is copied from the exact npm package for checks on other platforms. On an upgrade, compare it to the new tarball and update the versioned copy. Check [SPDX](https://spdx.org/licenses/WTFPL.html) for the supplemental stream-length text. Verify [Petstore](https://github.com/swagger-api/swagger-petstore) changes against the upstream definition and retain its license and modification header.

## Validate the candidate

Use a clean checkout with Google Chrome and `tar` available. Run the following after `npm ci`.

```sh
npm run check:docs
npm run check:notices
npm run typecheck
npm test
npm run test:ui
npm run test:demo
npm run check:release
```

The browser suites build `dist/`, `build/` and `dist-demo/`. The release check compares notices with their sources, creates a temporary npm archive, checks the contents and runs the extracted CLI’s version command. For code changes also review [coverage](development.md#coverage).

## Version and package

1. For a planned release, choose a [semantic version](https://semver.org/) based on compatibility. Update the package and lockfile together, for example with `npm version patch --no-git-tag-version` for a patch. Review CLI examples and move applicable changelog notes out of Unreleased only when the release is confirmed. Repeat validation after changing versions.
2. Run `npm pack` to create a local archive. The prepack hook checks notices and rebuilds. Inspect the filename printed by npm with `tar -tzf`. Follow the [locked CLI installation](cli.md#get-started) in an empty directory. Run `npm audit --omit=dev` there and compare it to the checkout. Installing the tarball as a dependency or globally can bypass the reviewed overrides.
3. Keep all files in each output together. The CLI needs its worker, chunks, modified runtime, licenses and installed dependencies. The local app also needs its Node server. Only `dist-demo/` works as a standalone static site. Keep all of its `assets/` files.
4. For a source archive, export a reviewed Git revision using `git archive --format=zip --output=postie-source.zip HEAD`. This excludes uncommitted files. Check the archive for the lockfile, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `docs/licenses/`, guides and intended samples. Never zip a working directory with private data. Review `public/` too, since Vite copies it into both sites.
