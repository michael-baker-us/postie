<h1 align="center">
  <img src="public/postie.svg" width="32" height="32" align="absmiddle" alt="">
  Postie
</h1>

<p align="center">
  <strong>Just another HTTP client.</strong><br>
  The sign-up flow is particularly fast. There isn’t one.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features &amp; comparison</a> ·
  <a href="#postie-in-motion">App tour</a> ·
  <a href="#postie-in-action">Postie in action</a> ·
  <a href="docs/guide.md">User guide</a> ·
  <a href="docs/development.md">Development</a>
</p>

Postie runs locally in your browser. Send HTTP requests, turn responses into variables, and run a collection of tests. Each saved request gets its own YAML file, so you can review it in the same pull request as the code it tests.

[Postman](https://www.postman.com/) inspired the request editor, scripts, and collection runner. [Bruno](https://www.usebruno.com/) inspired the idea that your collections should feel at home in a Git repo.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png">
  <img src="docs/images/editor-light.png" width="100%" alt="Postie with grouped request tabs, a saved product ID rule and two passing post-response tests beside the live JSON response">
</picture>

## Quick start

Install **Node.js 22.13+** and npm, then run these commands from the repository root.

```sh
npm ci
npm run build
npm start
```

Open [Postie at 127.0.0.1:3210](http://127.0.0.1:3210). A local Node process serves the UI, sends requests, and saves your workspace. There’s no cloud sync, telemetry, or shared workspace service.

**Already have collections?** [Import](docs/guide.md#bring-your-own-api) Postman v2.0 or v2.1 JSON and environment exports. Postie can’t import Postman v3 YAML or Bruno files directly. Review URLs and scripts before sending.

## Features

| Feature | Postie | Postman | Bruno |
| --- | :---: | :---: | :---: |
| Cost | [Free & open source (MIT)](LICENSE) | [Free & paid plans](https://www.postman.com/pricing/) | [Free & open source](https://github.com/usebruno/bruno) + [paid plans](https://www.usebruno.com/pricing) |
| HTTP requests | ✓ | ✓ | ✓ |
| Collections & environments | ✓ | ✓ | ✓ |
| JavaScript tests & scripts | ✓ | ✓ | ✓ |
| Response variables | ✓ | ✓ | ✓ |
| Collection runner | ✓ | ✓ | ✓ |
| Collections without sign-in (app) | ✓ | [Sign-in required](https://learning.postman.com/docs/getting-started/basics/using-api-client/) | [✓](https://docs.usebruno.com/introduction/getting-started) |
| Runner data files in the app | [CSV, JSON (free)](docs/guide.md#runner-data-files) | [CSV, JSON (paid)](https://learning.postman.com/docs/tests-and-scripts/running-collections/test-data/working-with-data-files/) | [CSV, JSON (paid)](https://docs.usebruno.com/get-started/bruno-basics/run-a-collection) |
| Collection files in Git | [YAML](#what-goes-into-git) | [v3 YAML](https://learning.postman.com/docs/reference/newman-cli/migrate-to-postman-cli) | [YAML, `.bru`](https://docs.usebruno.com/bru-lang/language) |
| CLI | [Newman](#4-take-it-to-the-terminal) | [Postman CLI, Newman](https://learning.postman.com/docs/reference/newman-cli/migrate-to-postman-cli) | [Bruno CLI](https://docs.usebruno.com/bru-cli/quick-start) |

### Where Postie stands out

#### Coming from Postman?

Like Bruno, Postie keeps your [collections on disk](#what-goes-into-git). Save requests, switch environments, and run tests without an account or cloud sync. Each request gets its own YAML file, so changing one URL makes a one-line diff. Bring your `pm.*` scripts and [run them in Newman](#4-take-it-to-the-terminal) without a manual export.

#### Coming from Bruno?

The Git workflow will feel familiar. Here’s what to try in the editor and runner.

- **[Capture the right value](#1-find-the-right-id).** Filter products by category and price, preview the matching ID, and reuse it even when the array changes order.
- **[Tame the tabs](docs/guide.md#groups-and-pins).** Group requests by folder, pin a whole group, and filter the sidebar to show only unsaved edits.
- **[Make room for the response](docs/guide.md#split-views-and-console).** Drag the divider all the way over, then toggle between your custom split and 50/50.
- **[Customize a run](docs/guide.md#run-order).** Drag a folder to run first, keep response bodies only for failures, and leave the saved collection order alone.

## Postie in motion

Follow the **01 / 12** counter in the GIF, or pick a feature below to try it yourself.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/live-split.png">
  <img src="docs/images/postie-tour.gif" width="100%" alt="Postie switches to side-by-side editing and shows live percentages while the divider moves. The demo captures a product ID, sends and tests a request, runs a collection, and customizes the workspace.">
</picture>

1. **[Split views](docs/guide.md#split-views-and-console)** — Drag side-by-side panes to see live percentages. Toggle between your split and 50/50.
2. **[Response search](docs/guide.md#search-a-response)** — Search JSON and review [pre-request and post-response scripts](#2-use-it-in-the-next-request).
3. **[Capture a value](#1-find-the-right-id)** — Match a product by category and price, then check its ID in the active environment.
4. **[Variable autocomplete](#2-use-it-in-the-next-request)** — Find a request, insert `{{productId}}` in the URL, send, and check the tests.
5. **[Copy as cURL](docs/guide.md#copy-a-curl-snippet)** — Keep variable names or fill in environment values.
6. **[Collection runner](docs/guide.md#run-order)** — Drag folders to reorder one run, then inspect each response and its tests.
7. **[Themes](docs/guide.md#color-themes)** — Preview colors across the whole app before choosing.
8. **[JSON bodies](docs/guide.md#body-formats-and-headers)** — Autocomplete `{{$uuid}}` for a fresh ID on every send. Postie sets `Content-Type` for you.
9. **[Quick actions](docs/guide.md#undo-and-redo)** — Undo and redo unsaved edits, [pin a tab](docs/guide.md#groups-and-pins), or [import collections and environments](docs/guide.md#bring-your-own-api).
10. **[Tabs and folders](docs/guide.md#collections-and-sidebar)** — Restore your folder view, keep tabs open, and group them by collection or folder.
11. **[Console and sidebar](docs/guide.md#footer-controls)** — Inspect recent requests, then hide the sidebar and navigation rail for more room.
12. **[Workspace controls](docs/guide.md#footer-controls)** — Switch workspaces, reload from disk, look up shortcuts, or resize the whole app.

[Open the looping GIF](docs/images/postie-tour.gif) · [Try the example](#postie-in-action) · [Explore the controls](docs/guide.md#footer-controls)

## Postie in action

The built-in **Storefront API** runs on your machine. Let’s find a piece of electronics under $100, fetch its details, and check the price. No API key, credit card, or actual keyboard purchase required.

This walkthrough edits two sample request files. To keep your checkout clean, [set `POSTIE_HOME`](docs/guide.md#run-locally) to an empty directory before starting Postie. Use the same directory for Newman.

### 1. Find the right ID

Open **Storefront API → Products → Get all products**, select **Development**, and click **Send**. The response includes headphones, a mechanical keyboard, and a backpack. Today the keyboard is second. Tomorrow somebody adds a mouse.

1. Click **Capture value** in the response toolbar. Search for `.id` and select any product ID, even the backpack’s `data[2].id`.
2. Choose **Conditions** and set `category` **equals** `Electronics`. Click **Add condition** and set `price` **less than** `100`. Leave **Match all** selected.
3. Name the variable `productId`, keep **Environment · Development** and **Auto-update** selected, then click **Save variable**.

![Postie highlights the mechanical keyboard’s ID in the JSON while the capture panel previews one match for both conditions.](docs/images/capture.png)

The preview finds **Mechanical Keyboard**, ID **2**, at **$89.95**. The rule checks each successful response, even if the products change order. If that new mouse also qualifies, Postie keeps the previous value by default. [You can change how it handles multiple matches.](docs/guide.md#find-a-matching-item)

### 2. Use it in the next request

Open **Get product by ID**. Replace the final `1` in its URL with `{{productId}}`. Type `{{` to see suggestions and press Enter to accept one.

```http
GET {{baseUrl}}/products/{{productId}}
```

Under **Scripts → Post-response**, add a price check. For common checks, **Add snippet** lets you [search by name or code](docs/guide.md#script-snippets), including [retries and polling](docs/guide.md#retries-and-polling).

```js
pm.test("The product costs less than $100", () => {
  pm.expect(pm.response.json().price).to.be.below(100)
})
```

Click **Send**, then **Save**. You should see the keyboard and one passing test. The capture rule handles the lookup. The script checks what the detail endpoint actually returned.

### 3. Run both requests twice

Open **Runner**, choose **Storefront API → Products**, and leave only the two GET requests checked, with **Get all products** first. Select **Development**, set **Iterations** to `2`, and click **Run Products**.

![Collection Runner shows four requests over two iterations and six passing tests. The selected request resolves to /products/2 and returns the keyboard.](docs/images/run.png)

The list request ships with two tests. Add your price check and you get **six passing tests across four requests**. Click any result to inspect the URL, headers, body, and tests for that iteration.

**Why did iteration 17 fail?** Turn on [Download HTML report after run](docs/guide.md#html-reports). Jump to a failure or the slowest request, then compare its response with a passing attempt. It all works offline.

**Did that endpoint get slower?** Click **Configure run → Save configuration**, give it a name, and turn on **Record history**. After a few runs, open [Run history](docs/guide.md#run-history) to compare average and p95 response times for the whole run or one request. Click [**Compare runs**](docs/guide.md#compare-runs) to see which requests, folders, or scripts changed alongside the timings. It all stays on your machine.

### 4. Take it to the terminal

Leave the demo server running. In a second terminal, run the same two saved requests with Newman.

```sh
npm run newman -- "Storefront API" -e Development \
  --folder "Get all products" --folder "Get product by ID" -n 2
```

Postie converts the capture rule into a post-response script for Newman. The CLI reads saved files, so save edits before switching to the terminal. [CI, reporters, and standalone exports →](docs/guide.md#run-saved-collections-with-newman)

## Small things that add up

| When you’re… | Try this |
| --- | --- |
| Hunting for one request | Press **Cmd/Ctrl+K** to search by name or URL. Browsing reuses a [preview tab](docs/guide.md#preview-tabs) until you edit or send. |
| Comparing several endpoints | [Group tabs](docs/guide.md#groups-and-pins) by folder or collection, pin a group, or hold **Shift** while dragging to reorder without grouping. |
| Reading a wall of JSON | [Drag the divider](docs/guide.md#split-views-and-console) to give the response the whole pane. Switch between stacked and side-by-side views without losing your split. |
| Sharing a reproduction | [Generate cURL](docs/guide.md#copy-a-curl-snippet) with variable names intact. Opt in to resolved environment values when you need them. Check for secrets before sharing. |
| Regretting a drag and drop | [Undo](docs/guide.md#undo-and-redo) restores saved moves and unsaved edits. It can’t unsend a `DELETE`. We asked. |
| Settling the light vs. dark debate | [Preview 14 themes](docs/guide.md#color-themes), including Tokyo Night, Nord, Dracula, and Catppuccin. Postie remembers a favorite for each mode. |

## What goes into Git?

Change the URL in the walkthrough and the diff lives in [`get-product-by-id.request.yaml`](workspace/collections/storefront-api/products/get-product-by-id.request.yaml).

```diff
-  url: "{{baseUrl}}/products/1"
+  url: "{{baseUrl}}/products/{{productId}}"
```

Postie [upgrades existing workspaces](docs/guide.md#files-and-git) to YAML automatically. Commit the collection tree and its metadata. The capture rule lives with the list request. The captured value lives in the Development environment, which the default workspace ignores in Git.

**Environment files are plaintext.** Keep credentials out of tracked requests and scripts. Check ignore rules if you use a custom workspace. Save drafts before reloading, since drafts and responses live in memory.

[Files and Git](docs/guide.md#files-and-git) · [Local workspaces](docs/guide.md#local-workspaces) · [Scope and trust](docs/guide.md#scope-and-trust) · [Repository layout and tests](docs/development.md)

## Project

Postie is free and open source under the [MIT license](LICENSE). [Third-party notices](THIRD_PARTY_NOTICES.md) cover bundled libraries, icons, and fonts.

[Contributing](CONTRIBUTING.md) · [Report a security issue](SECURITY.md) · [Known dependency advisories](SECURITY.md#dependency-review)
