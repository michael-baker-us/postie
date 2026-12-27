# <img src="public/postie.svg" width="32" height="32" alt=""> Postie

**Just another HTTP client.** The sign-up flow is particularly fast. There isn’t one.

Postie is a free, [open-source](LICENSE) HTTP client that runs locally with no cloud sync. The goal is to keep it lightweight and focused on sending requests, organizing collections and testing APIs.

If you’ve used **Postman**, the request editor, test scripts and collection runner should feel familiar. Inspired by **Bruno**, Postie saves each request in its own YAML file so you can review changes in Git alongside your code.

Postie adds a few thoughtful UI touches to make everyday testing easier. **[Try Postie in your browser](https://michael-baker-us.github.io/postie/)** with a simulated API.

## Quick start

With Node.js 22.13+ and npm installed, run these commands from the repo root.

```sh
npm ci
npm run build
npm start
```

Press **F1** or click **?** in the header for illustrated guides and CLI examples.

The [Postie CLI](docs/cli.md) runs collections and saved configurations locally or in CI. Try `npx --offline postie list` after building.

[User guide](docs/guide.md) · [Development](docs/development.md)
