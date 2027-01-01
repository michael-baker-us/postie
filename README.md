# <img src="public/postie.svg" width="32" height="32" alt=""> Postie

**Just another HTTP client.** The sign-up flow is particularly fast. There isn’t one.

Postie is a free, lightweight HTTP client for sending requests, organizing collections and testing APIs locally. No account or cloud sync.

The editor, JavaScript tests and collection runner should feel familiar to **Postman** users. Inspired by **Bruno**, Postie saves each request in its own Git-friendly YAML file. Capture a response value without writing a script, then reuse it in the next request or a data-driven run.

**[Try the browser demo](https://michael-baker-us.github.io/postie/)** · [Take the tour](https://michael-baker-us.github.io/postie/#tour) · [Follow the walkthrough](docs/walkthrough.md)

![Postie’s collection tree, request parameters and JSON response for the local Storefront API](docs/images/help/editor.png)

## Run locally

Run these commands from the repository root with Node.js 22.13+ and npm installed.

```sh
npm ci
npm run build
npm start
```

Open [127.0.0.1:3210](http://127.0.0.1:3210) and press **F1** for illustrated help. The browser demo simulates requests and resets on reload. The local app sends real requests and saves changes under `workspace/` by default. [Set a private workspace](docs/guide.md#run-locally) before using credentials.

Import cURL, Postman collections and environments, or OpenAPI specs. Run saved tests in a terminal with the [Postie CLI](docs/cli.md). Start with `npx --offline postie list` after building.

[User guide](docs/guide.md) · [Development](docs/development.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
