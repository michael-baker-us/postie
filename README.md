# <img src="public/postie.svg" width="32" height="32" alt=""> Postie

**Just another HTTP client.** The sign-up flow is particularly fast. There isn’t one.

Postie runs locally in your browser, with no cloud sync. Postman inspired the editor and collection runner. Bruno inspired the Git workflow. Each request lives in its own YAML file, so changing one URL makes a one-line diff.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/editor-light.png">
  <img src="docs/images/postie-in-motion.gif" width="100%" alt="Postie resizes the response pane, captures a product ID by category and price, highlights a slow run, and compares two responses.">
</picture>

## Quick start

Use Node.js 22.13+ and npm. Run these commands from the repo root.

```sh
npm ci
npm run build
npm start
```

Open [Postie](http://127.0.0.1:3210) or [browse the interactive tour](http://127.0.0.1:3210/tour/). To skip setup, open `docs/tour/index.html` in your browser.

Try **Storefront API → Products → Get all products → Send**. The sample API runs locally. You can also import Postman v2 collections and environments.

## Things to try

- **Make room for JSON.** Drag the divider, toggle back to 50/50, and pin related tabs together.
- **Chain requests.** Capture the ID of a product under $100 and reuse `{{productId}}` even when the list changes order.
- **Catch regressions.** Run a saved test sequence with CSV or JSON data. Track response times, compare failures in an offline HTML report, or run tests in CI with Newman.

[Walkthrough](docs/walkthrough.md) · [User guide](docs/guide.md) · [Development](docs/development.md) · [MIT license](LICENSE)
