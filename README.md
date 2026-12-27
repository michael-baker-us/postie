# <img src="public/postie.svg" width="32" height="32" alt=""> Postie

**Just another HTTP client.** The sign-up flow is particularly fast. There isn’t one.

Postie runs locally, with no cloud sync. Postman inspired the editor and collection runner. Bruno inspired the Git workflow. Each request lives in its own YAML file, so changing one URL makes a one-line diff.

**[Try Postie in your browser](https://michael-baker-us.github.io/postie/)** · **[Take the guided tour](https://michael-baker-us.github.io/postie/#tour)**

The demo uses a simulated API. Try sending requests, capturing values and running a collection. Changes reset on reload. Run locally for real HTTP requests, custom scripts and files on disk.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/editor-light.png">
  <img src="docs/images/postie-in-motion.gif" width="100%" alt="Postie resizes the response pane, captures a value using conditions, highlights a slow run, and compares two responses.">
</picture>

## Quick start

Use Node.js 22.13+ and npm. Run these commands from the repo root.

```sh
npm ci
npm run build
npm start
```

Open [Postie](http://127.0.0.1:3210) and select **Tour** in the header, or try **Storefront API → Products → Get all products → Send**. You can also import Postman v2 collections and environments.

## Things to try

- **Find a request from a clue.** Press Cmd+K or Ctrl+K and try a response value, a YAML path, or `in:console status:4xx`.
- **Make room for JSON.** Drag the divider, toggle back to 50/50, and pin related tabs together.
- **Chain requests.** Use conditions to pick a value from a response and reuse it as a variable in the next request.
- **Catch regressions.** Run a saved test sequence with CSV or JSON data. Track response times, compare failures in an offline HTML report, or run tests in CI with Newman.

[Walkthrough](docs/walkthrough.md) · [User guide](docs/guide.md) · [Development](docs/development.md) · [MIT license](LICENSE)
