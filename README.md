# <img src="public/postie.svg" width="32" height="32" alt=""> Postie

**Just another HTTP client.** The sign-up flow is particularly fast. There isn’t one.

Postie is a free, [open-source](LICENSE) HTTP client that runs locally with no cloud sync. The goal is to keep it lightweight and focused on sending requests, organizing collections and testing APIs.

If you’ve used **Postman**, the request editor, test scripts and collection runner should feel familiar. Inspired by **Bruno**, Postie saves each request in its own YAML file so you can review changes in Git alongside your code.

## UI highlights

- One-click toggle between 50/50 and your custom split
- Automatic tab grouping by collection or folder
- Sidebar filters for open, pinned and unsaved requests
- Undo and redo across tabs
- Point-and-click variable capture with conditions
- Interactive trend charts and run comparisons

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/editor-light.png">
  <img src="docs/images/postie-in-motion.gif" width="100%" alt="Postie in action. Adjust the split, organize tabs, capture and reuse a response value, search the workspace, run a collection and compare results in an offline HTML report.">
</picture>

## Quick start

With Node.js 22.13+ and npm installed, run these commands from the repo root.

```sh
npm ci
npm run build
npm start
```

Open [Postie](http://127.0.0.1:3210), choose **Storefront API → Products → Get all products** and click **Send**. The sample API runs locally. You can also import Postman v2 collections and environments.

[Browser demo](https://michael-baker-us.github.io/postie/) (simulated API) · [User guide](docs/guide.md) · [Development](docs/development.md)
