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
  <a href="#postie-in-action">Walkthrough</a> ·
  <a href="#run-history-and-reports">History &amp; reports</a> ·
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
- **[Customize a run](docs/guide.md#saved-configurations).** Drag a folder to run first, keep response bodies only for failures, and save that setup without changing the collection.
- **[Investigate a regression](#run-history-and-reports).** Pick a spike on the chart to see what changed in the collection. Compare two responses to find the JSON field that broke a test.

## Postie in motion

[**Start the tour →**](docs/tour/split.md) or pick a feature below. Each demo takes 4–13 seconds and loops until you choose **Previous**, **Next** or **All demos**.

<p align="center">
  <a href="docs/tour/split.md"><img src="docs/tour/media/split.png" width="49%" alt="Play the split view demo showing a 70/30 split"></a>
  <a href="docs/tour/trends.md"><img src="docs/tour/media/trends.png" width="49%" alt="Play the run history demo showing a failed run on the P95 chart"></a>
</p>

| Requests & testing | Results & workspace |
| --- | --- |
| [01 · Resize the split view](docs/tour/split.md) | [09 · Compare responses](docs/tour/reports.md) |
| [02 · Search a response](docs/tour/search.md) | [10 · Investigate a slow run](docs/tour/trends.md) |
| [03 · Search script snippets](docs/tour/snippets.md) | [11 · Preview themes](docs/tour/themes.md) |
| [04 · Capture a matching ID](docs/tour/capture.md) | [12 · Send a JSON body](docs/tour/body.md) |
| [05 · Reuse a variable](docs/tour/autocomplete.md) | [13 · Undo, pin and import](docs/tour/actions.md) |
| [06 · Copy as cURL](docs/tour/curl.md) | [14 · Organize requests](docs/tour/tabs.md) |
| [07 · Reorder a run](docs/tour/order.md) | [15 · Inspect the console](docs/tour/console.md) |
| [08 · Save a run configuration](docs/tour/save.md) | [16 · Adjust the workspace](docs/tour/workspace.md) |

**Have a local checkout?** Open [`docs/tour/index.html`](docs/tour/index.html) from disk for a slideshow with arrow keys, replay and a still-image mode. It works offline without starting Postie.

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

Under **Scripts → Post-response**, add this price check.

```js
pm.test("The product costs less than $100", () => {
  pm.expect(pm.response.json().price).to.be.below(100)
})
```

Click **Send**, then **Save**. You should see the keyboard and one passing test. The capture rule handles the lookup. The script checks the price returned by the detail endpoint.

**Prefer a starting point?** Open [**Add snippet**](docs/guide.md#script-snippets). Search for `text/csv` under **Pre-request** to build a CSV payload or `429` under **Post-response** to [retry a rate-limited request](docs/guide.md#retries-and-polling). Press Enter to insert the code and edit it in place.

### 3. Run both requests twice

Open **Runner**, choose **Storefront API → Products**, and leave only the two GET requests checked, with **Get all products** first. Select **Development** and set **Iterations** to `2`.

To follow the screenshot, click **Save configuration**, name it `Product lookup`, and enable **Record history** and **Download HTML report after run**. Both options are off by default. For a one-off check, skip this step.

Click **Run Products**.

![Collection Runner shows four requests over two iterations and six passing tests. The selected request resolves to /products/2 and returns the keyboard.](docs/images/run.png)

The list request ships with two tests. Add your price check and you get **six passing tests across four requests**. Select a result to see the resolved URL, headers, body and tests for that iteration.

**Want a different product each time?** Click **Configure run**, select only **Get product by ID** and load a [CSV or JSON data file](docs/guide.md#runner-data-files) with a `productId` column or field. Each row supplies one iteration. Use **Save as new configuration** to keep the original setup and its history.

### 4. Take it to the terminal

Leave the demo server running. In a second terminal, run the same two saved requests with Newman.

```sh
npm run newman -- "Storefront API" -e Development \
  --folder "Get all products" --folder "Get product by ID" -n 2
```

Postie converts the capture rule into a post-response script for Newman. The CLI reads saved files, so save edits before switching to the terminal. [CI, reporters, and standalone exports →](docs/guide.md#run-saved-collections-with-newman)

## Run history and reports

### Did the endpoint get slower?

Save a [runner configuration](docs/guide.md#saved-configurations), enable **Record history** and run it a few times. In [**Run history**](docs/guide.md#run-history), select **Avg. response**, **P95 response**, **Failure rate** or **Run duration**. Filter by request to isolate one endpoint, or narrow the chart to the last 10 or 25 runs.

[![A simulated product lookup history. Red dots flag failures, diamonds mark collection changes, and a dashed line shows the median.](docs/images/run-history.png)](docs/tour/trends.md)

In this simulated example, requests in run **#8** averaged **143 ms**. The median across runs was **88 ms**. Select the spike to see the matching row. Click **Changed** on run **#10** to inspect a collection change, or use [**Compare runs**](docs/guide.md#compare-runs) to compare any two snapshots.

### How did HTTP 200 fail a test?

Enable [**Download HTML report after run**](docs/guide.md#html-reports). Open the file offline or click **View report** in Postie. **Needs attention** takes you straight to a failing attempt. **Slowest requests** takes you to the longest wait for each listed request.

[![A simulated checkout comparison. Both attempts returned HTTP 200, but the shipping fee changed from 8 to 12.](docs/images/response-comparison.png)](docs/tour/reports.md)

Here, **Compare responses** catches a shipping fee that jumped from **$8 to $12**. Both responses said `200 OK`. The pricing test had other opinions.

History keeps up to 100 recordings per configuration on your machine. The [offline report](docs/images/html-report.png) is a separate file containing the request and response details you chose to retain. Review it for secrets before sharing.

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

Saved runner configurations live in `runs/*.run.yaml`. Commit them to share request order, iterations and summary settings. Postie saves the data filename, so reattach the CSV or JSON when you reopen a configuration. Recorded metrics and collection snapshots stay in `.local/` outside Git.

**Environment files are plaintext.** Keep credentials out of tracked requests and scripts. Check ignore rules if you use a custom workspace. Save drafts before reloading, since drafts and responses live in memory.

[Files and Git](docs/guide.md#files-and-git) · [Local workspaces](docs/guide.md#local-workspaces) · [Scope and trust](docs/guide.md#scope-and-trust) · [Repository layout and tests](docs/development.md)

## Project

Postie is free and open source under the [MIT license](LICENSE). [Third-party notices](THIRD_PARTY_NOTICES.md) cover bundled libraries, icons, and fonts.

[Contributing](CONTRIBUTING.md) · [Report a security issue](SECURITY.md) · [Known dependency advisories](SECURITY.md#dependency-review)
