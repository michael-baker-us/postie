# Postie user guide

[README and demo](../README.md) · [Walkthrough](walkthrough.md) · [Compare clients](#client-comparison) · [Development and tests](development.md)

| Task | Topics |
| --- | --- |
| Get started | [Explore Postie](#explore-postie) · [Run locally](#run-locally) · [Workspaces](#local-workspaces) · [First request](#first-request) · [OpenAPI specs](#openapi-specs) · [Import](#bring-your-own-api) |
| Send requests | [Environments](#environments-and-variables) · [Variables](#variable-autocomplete) · [Parameters and headers](#parameters-and-headers) · [Authorization](#authorization) · [Bodies and headers](#body-formats-and-headers) · [cURL](#copy-a-curl-snippet) · [Downloads](#download-a-response) |
| Reuse responses | [Inspect](#inspect-a-response) · [Search](#search-a-response) · [Capture a value](#save-a-response-value) · [Match by conditions](#find-a-matching-item) |
| Run tests | [Scripts](#pre-request-and-post-response-scripts) · [Script snippets](#script-snippets) · [Saved runs](#saved-configurations) · [History](#run-history) · [Run order](#run-order) · [Results](#run-summary) · [HTML reports](#html-reports) · [Postie CLI](cli.md) · [Newman](#run-saved-collections-with-newman) · [Export](#export-standalone-files) |
| Organize your desk | [Settings and shortcuts](#settings-and-shortcuts) · [History and console](#history-and-console) · [Workspace search](#workspace-search) · [Themes](#color-themes) · [Fonts](#fonts) · [Footer controls](#footer-controls) · [Sidebar](#collections-and-sidebar) · [Tabs](#groups-and-pins) · [Split views](#split-views-and-console) · [Undo](#undo-and-redo) |
| Manage local data | [Files and Git](#files-and-git) · [Scope and trust](#scope-and-trust) |

## Run locally

Use Node 22.13 or newer and npm.

```sh
npm ci
npm run build
npm start
```

Open [Postie](http://127.0.0.1:3210). A local Node process serves the interface, sends your requests and writes the workspace. Postie bundles its fonts and icons. Override the default workspace directory or port when launching the app.

```sh
POSTIE_HOME="$HOME/projects/my-api/postie" PORT=3210 npm start
```

## Explore Postie

![The tour highlights the current control and offers a list of steps.](images/help/tour.png)

Click **Help & documentation** in the header or press **F1**. Search for an action, a label, or a CLI flag. Open an image for a closer look. Use **Back** to return to your results. Escape closes the image first, then Help.

Select **Tour** in the header to highlight controls in your own workspace. Try a control, then close its dialog to resume the guide. Use **All steps** to jump to a feature or **Esc** to leave. The tour never sends a request for you.

- **Requests** lets you open a blank tab, fill in a sample GET and save it in a collection.
- **Environments** shows how to edit a variable and return to your request. Try adding `pageSize` with value `2`, saving, then replacing `limit=2` with `limit={{pageSize}}`.
- **Tabs and Collections** highlights an open tab and its sidebar row together. In the browser demo, jump to **Spot unsaved changes** and choose **Try an unsaved URL edit**. Collapse the folder to follow the dot, then try **Undo** and **Redo** from another tab.
- **Footer** highlights each button and its shortcut. Try **Keep tabs open** to compare browsing in one preview tab with opening a separate tab for each request.

The [browser demo](https://michael-baker-us.github.io/postie/#tour) runs without installation. It simulates the sample API and its built-in checks. URLs you enter aren't contacted, custom scripts don't execute, and workspace edits and runner history last until you reload. Use sample data here and keep credentials in your local app.

For short recordings of individual features, run `npm run build:tour` after installing dependencies, then open `docs/tour/index.html` and choose **All demos**. The regular build also compiles the tour.

## Local workspaces

![Workspace picker with the local directory and reload action.](images/help/workspace.png)

Click the workspace name in the header (the folder icon on narrow screens) and choose **New workspace**. Each workspace starts empty with its own collections and environments. Use the same menu to switch workspaces or click the pencil next to the active workspace to rename it. Renaming keeps the folder path unchanged.

Each browser tab remembers its active workspace. Switching preserves open requests, unsaved edits, responses, history, cookies, and undo steps separately for each workspace. Save edits before refreshing or closing the browser tab, including edits in other workspaces. Drafts and response data are held in memory. Appearance and layout settings apply across workspaces.

## First request

![A GET request and its formatted JSON response in Postie.](images/help/editor.png)

To start from scratch, choose **New → HTTP request** or use the plus in the tab bar. Pick the method, enter a URL and choose **Send**. Click **Save** to choose a name and parent collection or folder. Use the arrow beside Save for **Save as…** to make a separate copy.

![The New menu creates requests, collections, folders, environments and Runner configurations.](images/help/new.png)

To try a request with the local example API, follow these steps.

1. Open **Storefront API → Products → Get all products** with **Development** selected. The unmodified starter example displays a live response from a built-in loopback endpoint on first load. Workspace scripts only run when you send a request or start a run.
2. Change the limit in **Params** and press **Send**. Inspect the response under **Body**, **Headers**, and **Test Results**. The sample API handles writes without retaining changes.
3. Choose **Scripts** to edit JavaScript before sending or after receiving the response. Click **Console** below **Add snippet** or the terminal icon in the footer to view logs. Save with Cmd+S or Ctrl+S.

## Environments and variables

![Development environment with an enabled baseUrl variable.](images/help/environment.png)

Choose **New → Environment**, name it and open it from **Environments**. Add a variable named `pageSize` with value `2`, leave its checkbox enabled and save. Select the environment beside the tab strip. In **Params**, set `limit` to `{{pageSize}}`. Use the eye next to the environment picker to check which values are active.

![The workspace environment picker open above a Runner configuration.](images/help/workspace-environment.png)

The workspace environment picker stays in the tab bar across all sections, whether **Shared tabs** is on or off. New Runner configurations start with the active environment. Changing it leaves existing Runner configurations unchanged.

For a value shared by one collection, open that collection and select **Variables**. An active environment value overrides a collection value with the same key. Choose the **secret** type to mask the value on screen. **Show secrets** reveals it. Environment files are still plaintext.

## Parameters and headers

![The URL and the matching query parameter rows.](images/help/params.png)

Edit **Query Params** or the URL. Changing one updates the other. To try a different limit, change the value beside `limit` and send again. Uncheck a row to omit it without deleting it. Imported path variables appear under **Path Variables**.

Use **Headers** to add a key such as `Accept` and a value such as `application/json`. In **Bulk Edit**, put one `key:value` pair per line. Prefix a line with `//` to disable it. Click **Apply changes** before saving.

![Generated Content-Type and editable request headers.](images/help/headers.png)

## Authorization

![Auth Type menu on the Authorization tab.](images/help/auth.png)

Select **Authorization** on a request, folder or collection. Choose **Bearer Token** and enter `{{accessToken}}` to use a variable. **Basic Auth** takes a username and password. **API Key** lets you choose the key, value and placement in the header or query.

Use **Inherit auth from parent** to share credentials across a folder. Choose **No Auth** on a public endpoint to opt out. Check the target URL and environment before sending.

## Inspect a response

![Response toolbar, status, timing and formatted JSON.](images/help/response.png)

Read the status, duration and size above the response. **Pretty** formats recognized data, **Raw** shows the response text and **Preview** renders supported content. Use the toolbar to wrap lines, search, copy, or save a response to a file.

Inspect **Cookies** for Set-Cookie values, **Headers** for the complete header list and **Test Results** for individual assertions. Try the starter request, then change a test in **Scripts → Post-response** and resend to see the difference.

## History and console

![History on the rail and a previously sent request.](images/help/history.png)

Open **History** on the rail to revisit a sent request. Click an entry to edit a separate copy. Use **Save as…** to keep it in a collection. **Clear history** removes the list. Reloading clears this session’s history.

Use **Scripts → Console** or the terminal icon in the footer to inspect requests and `console.log` output. Clear the console to isolate the next send. Resize it by dragging its top edge.

![The console records a request with its status and duration.](images/help/console.png)

## Collection runner

Choose **New → Runner** from any section to open a blank configuration. Choose a collection and optionally a folder. You can also choose **Run** from a collection or folder menu to start with that selection.

Select **Runner** on the left rail to browse saved configurations. Click to preview a saved configuration or double-click to keep its tab open. To open another blank setup, click the play icon with a plus beside **Configurations** or click **+** in the tab bar.

Each tab keeps its own setup, attached data, results and history view while you switch tabs. You can edit requests or prepare the next run while one runs in the background. Postie runs one configuration at a time per workspace and keeps the running tab open until the run finishes or you stop it.

![The Runner tab shows the saved Product lookup configuration in the sidebar, with two GET requests selected for two iterations.](images/runner-workspace.png)

### Saved configurations

![Saved configuration with the request selection and run options.](images/help/saved-config.png)

1. Open **Runner**. Choose a collection, optional folder, and environment. Select the requests and set the order, iterations, delay, stop behavior, and summary options.
2. Click **Save configuration**, enter a name such as `Product lookup`, and click **Save**. To save a setup after a run, first click **Configure run**.
3. Next time, select the saved name in the **Configurations** sidebar. Filter by configuration, collection or folder name. The chart icon beside each name opens its run history. Use **+** in the tab bar to start a new configuration.

When the sidebar is collapsed, switch configurations using the dropdown above the setup. An orange dot marks unsaved edits to a saved configuration. Save before closing the tab, switching workspaces or reloading. Attached data and unrecorded results stay in memory.

**Save changes** updates or renames the configuration and keeps its history. **Save as new configuration** starts a separate history. Use a separate configuration for each environment or workload you want to compare. The trash button deletes the configuration and its local history after confirmation.

Postie saves one `runs/*.run.yaml` file per configuration in the workspace. It references requests and environments by ID. It saves a data file’s name, so avoid sensitive filenames. Reattach the CSV or JSON after reopening the runner. Its rows stay in memory. Newly added requests start unchecked. If a collection, folder, or environment is missing, choose a replacement before running.

### Run history

**Record history** is off by default. Turn it on for a saved configuration to record the next run and any reruns. Postie remembers that choice in this browser for the current workspace. Save configuration changes before recording, or turn recording off for a one-off experiment.

Open **Run history** from setup or the results. Select a metric card to chart it and highlight its column in the table. Hover to preview a run, then click the chart or a table row to select it. Use the left and right arrow keys on the chart to move between runs.

![Twelve simulated product lookups. Average response time peaked at 143 ms on run 8 and settled to 74 ms on run 12.](images/run-history.png)

The dashed line marks the median for the visible runs. Red dots mark failed or interrupted runs. Diamonds flag collection changes since the preceding run. In this example, run 8 failed and took 143 ms on average. Select it to see how much slower it was than run 7, or choose **Compare runs** to inspect the collection snapshots.

Filter by request to isolate an endpoint. As history grows, switch between all recorded runs and the last 10 or 25. Each point represents one run, regardless of the time between runs.

- **Avg. response** and **P95 response** use measured response times. P95 is the smallest time at or below which at least 95% of the measurements fall. Missing timings appear as gaps.
- **Failure rate** counts requests with a runtime error, an HTTP status of 400 or higher, or a failed test. Each request counts at most once. Skipped requests are excluded. Changes are measured in percentage points (pp).
- **Run duration** measures the entire run including delays and script execution. Status, iterations, and duration in the table always describe the whole run. Stopped runs and run errors retain their partial results.

#### Compare runs

Click **Changed** in the **Collection** column to see what changed since the previous recording. To compare a slow run with an earlier baseline, select a chart point, click **Compare runs**, then pick **From** and **To**. The first snapshot is the baseline. Older runs marked **No snapshot** still have timing data.

![Side-by-side Git versions of a renamed request. The diff highlights a larger page size and an added header.](images/collection-changes.png)

Postie compares the whole collection as it appeared when each run started, including unsaved edits and requests outside the selected folder. Choose a changed item to see its average response time and compare the YAML **Side by side** or **Unified**. The arrows move between changes. Environment values, runtime script effects, runner settings and data files are outside the comparison.

**Session** means the definition is still in memory. Postie keeps up to 100 recent versions until you reload or switch workspaces. For older runs it looks through recent local Git history (up to 300 commits touching the workspace’s collections). A **Git** label identifies a commit with matching item ID and recorded fields. The commit may differ from the one checked out when the run started. If Postie can’t verify both sides, it shows which fields changed. Common credentials are masked, but check scripts and payloads for secrets before sharing a screenshot.

Postie keeps the last 100 recordings per configuration under `.local/` in the workspace, outside Git. They include timestamps, outcomes, timing statistics, item names, IDs, methods, folder structure and field fingerprints. Keep sensitive values out of names. Postie does not save raw URLs, headers, bodies, scripts, logs or variable values in run history. **Clear history** removes recordings and snapshots while keeping the configuration. Turning off recording leaves earlier runs intact.

### Runner data files

In **Runner → Data file**, choose a CSV or JSON file. Postie sets **Iterations** to the number of rows. Each iteration uses the next row for every selected request. **Rerun** reuses the loaded data. Use **Configure run** to replace or remove the file.

Try `{{baseUrl}}/products/{{productId}}` with the Development environment. Both examples fetch products 1 and 2. You can also read the current value in a script with `pm.iterationData.get("productId")`.

**CSV** uses the first row for variable names. Give each column a unique name. Values stay strings, including IDs like `007`.

```csv
productId
1
2
```

**JSON** takes an array of objects and preserves types such as numbers and booleans.

```json
[
  { "productId": 1 },
  { "productId": 2 }
]
```

### Run order

![The runner shows a drop target while reordering requests.](images/help/runner-drag.png)

Drag a request or an entire folder in **Run order**. You can also focus a row’s checkbox and press Alt+↑ or Alt+↓ to move it among its siblings. The numbers show the execution order for each iteration. A folder’s checkbox selects its contents, while its arrow only changes what you see. Requests keep their original folder scripts and authorization even when you drag them across folders.

**Rerun** repeats the configuration. **Configure run** lets you edit it, and **Reset order** restores the saved order while keeping your selections. Changing the scope or closing the runner discards unsaved ordering. Reopening a saved configuration restores its order. To change the saved order, drag items in the **Collections** sidebar.

### Run summary

![Run results and the response for one selected request.](images/help/runner-summary.png)

Set **Request details** and **Response details** independently. Both default to **All requests**. Choose **Selected requests** to tick individual requests or whole folders in the extra columns beside the run order. **Failures and errors** keeps details for HTTP errors (400 and above), failed assertions, and runtime errors. **None** leaves out that side’s headers and body. These choices apply to every iteration and carry over to reruns.

Results appear in pages of 100. Filters and totals cover the whole run. Click a request in **Console log** to open its page in **All**.

Select a result to inspect its response, headers, resolved request, or tests. The summary keeps bodies smaller than 300 KB. Scripts still see the full response within the normal send limit. Headers and bodies can contain credentials. The URL, status, timing, test outcomes, and script logs remain available regardless of the detail settings.

### HTML reports

HTML reports are off by default. To enable them, check **Download HTML report after run** beside the Run button. Postie remembers the choice in this browser for each saved configuration, independently of **Record history**. Uncheck it to run without generating a file.

Each run or rerun downloads one self-contained HTML file. Open it offline or choose **View report** in the results. Use **Download HTML** there if the browser blocked the automatic download. A stopped or interrupted run includes the results received so far.

In this simulated checkout run, the shipping endpoint returned HTTP 200 but charged $12 instead of $8. Select **Estimate shipping** under **Needs attention** to open the failed test and the response that explains it.

![Postie report showing three failures, the slowest requests, and the shipping response with an unexpected fee.](images/html-report.png)

- **Review all** opens every failure and error. Runs without either show a breakdown by HTTP status. Each retry has its own row. The request pass rate excludes skipped results, and the test total excludes skipped tests.
- **Slowest requests** ranks up to four requests by their longest recorded time. Select a row to inspect that exact attempt.
- **Compare responses** opens two attempts of the same request in this run. Postie prefers a passing reference with a retained body. Choose another attempt to compare status, timing, headers and bodies. The table shows up to 30 changed JSON fields, matching array items by index.
- Search for a URL, assertion, response value or log message. Combine search with outcome and iteration filters. **Reset** clears the filters. **Print / PDF** expands matching results and restores your view afterward.

![Side-by-side comparison showing the shipping fee changing from 8 to 12.](images/response-comparison.png)

Set **Request details** and **Response details** before running. The [run summary limits](#run-summary) also apply to the file. Comparisons and copy buttons use only the values displayed in the report.

**Review the file before sharing.** Postie masks common credentials such as authorization headers, cookies and JSON passwords. URLs, custom fields, tests and logs can still reveal sensitive values. The report stays separate from workspace files and run history. Clearing history leaves downloaded reports on disk.

## OpenAPI specs

The Specs viewer lets you inspect endpoints without sending requests.

![The Petstore reference and operations in the Specs tab.](images/help/petstore.png)

Try **Specs → Swagger Petstore** in the default local workspace or the browser demo. Expand **GET /pet/{petId}**, choose **Open request**, then click **Send** in the editor. The sample points to Postie’s stateless simulator. It works offline, and adding or deleting pets leaves the sample data unchanged.

Open several specs to compare them. Each tab keeps its own filters, expanded endpoints and source view while you switch between tabs. Selecting the same file again returns to its open tab.

Choose **Specs → Import spec** to drop a file or paste JSON or YAML. Postie reads HTTP paths from OpenAPI 3.0–3.2 and Swagger 2.0. Use one file up to 5 MB. Bundle external references first. Postie resolves local references and flags missing ones without fetching linked files.

![Postie showing a product creation endpoint with its required header and request body options.](images/spec-viewer.png)

Pick a server and use **Variables** to preview a different host or base path. **Authorization** lists the available schemes. Click the lock on an operation to check its required scopes. The viewer is read-only and the Send shortcut is disabled here.

Expand an endpoint to see parameter constraints, response codes, headers and links. Switch media types or named examples, then select **Schema** to explore nested fields. The chain icon copies a link that opens the operation in the same local workspace. Webhooks and callbacks are documented separately and stay out of generated collections.

- **Open request** prepares an unsaved draft with the selected example. Review it in the editor before sending.
- **Save to collection** lets you name the request and choose a destination folder.
- **Save as collection** copies every operation into a new collection, grouped by first tag. Use **Save filtered** for just the matches. Bulk conversion prefers JSON and uses the first available example.

Postie uses schema defaults or sample values when examples are missing. Check path variables, optional query parameters and headers (disabled initially), and any authentication placeholders. Relative servers use `{{baseUrl}}`. For an absolute server, generated collections store the common address in a collection variable. Operations can specify their own server. Complex security combinations, cookie parameters and file uploads may need manual setup.

**Source** shows the original document. Postie saves a copy under `specs/` in your workspace, preserving comments. Check it for secrets before committing. After a Git pull, choose **Refresh specs** to read changes from disk. Generated requests are independent copies. Updating or removing a spec leaves them intact. Spec file removal is outside Undo.

## Bring your own API

![Import a multiline cURL command as an unsaved request.](images/help/import.png)

Paste a command into **Import** and choose **Import cURL**, or paste it directly into the **Request URL** field. Postie opens an unsaved request for review. Pasting into a fresh, empty request uses that tab. Existing requests and edits stay in their own tabs.

```sh
curl -X 'GET' \
  'https://petstore3.swagger.io/api/v3/pet/findByStatus?status=available' \
  -H 'accept: application/json'
```

Check **Params** for `status=available` and **Headers** for `accept: application/json`. You can also import inline data, JSON, text form fields and basic auth. Postie parses one command at a time without running a shell or reading referenced files. Review credentials before you **Save** or **Send**.

Use **Import** to drop or select Postman v2.0 or v2.1 collection JSON files and environment exports. Postie reads the JSON contents, so older exports work without renaming. You can also paste one JSON document. Check the active environment at the top right. Review imported scripts, credentials, and target URLs before sending requests. Use the sidebar menu on any collection or folder to open its scripts and inherited authorization settings.

The request editor supports query parameters, headers, raw and form bodies, basic auth, bearer tokens, API keys, and inherited auth. Postie uses the [collection runtime](https://github.com/postmanlabs/postman-runtime) and its SDK to execute requests and scripts. For example, a pre-request script can set a header.

```js
pm.request.headers.upsert({ key: "X-Trace", value: pm.variables.replaceIn("{{$guid}}") })
```

A post-response script can check the result and update an environment variable.

```js
pm.test("Returns an array", () => {
  pm.response.to.have.status(200)
  pm.expect(pm.response.json().data).to.be.an("array")
})
pm.environment.set("lastCount", String(pm.response.json().data.length))
```

The selected environment persists changes on successful run completion. Collection variable changes from scripts and HTTP cookies last for the page session. Clear cookies under **Settings**. Request history, logs, and response bodies stay in memory. Tab IDs, theme, and UI preferences use local browser storage.

## Pre-request and post-response scripts

![Post-response assertions in the script editor.](images/help/tests.png)

Open **Scripts**. Choose **Pre-request** to prepare variables and headers, or **Post-response** to validate the result. Use **Add snippet** to insert a template at the cursor. Save the request to keep the script. Scripts on parent collections and folders apply to their child requests.

Try this post-response check on a local request. Open **Test Results** to read the assertion and the console to see the logged status.

```js
pm.test("Successful response", () => {
  pm.expect(pm.response.code).to.be.within(200, 299)
})
console.log("Received", pm.response.code)
```

The browser demo simulates the example checks. Run Postie locally for custom JavaScript.

## Script snippets

![Search the snippet library by task.](images/help/snippets.png)

Open **Scripts → Pre-request** or **Post-response** and click **Add snippet**. Search by name or code, such as `429`, `pm.test` or `text/csv`. Click a result or use ↑, ↓ and Enter. Postie appends editable JavaScript below your existing script and moves the cursor to the new block. Adjust field names and conditions to match your API before sending. Folder and collection scripts apply to every request beneath them.

| To do this | Choose these snippets |
| --- | --- |
| Pass an ID between requests | Add **Save a JSON ID** to the first response. Use `{{productId}}` in the second URL, then **Compare with a saved ID** on the second response. |
| Sign in once per run | Add **Save a token for this run** to the login response and **Use a bearer token** before the next request. The example reads `access_token` into a run-local variable. Run both requests together. |
| Generate a body | Set **Body → raw** to `{{payload}}` without quotes. Pick a **Build** snippet for JSON, CSV, XML, GraphQL, URL-encoded form data or plain text. It sets the matching content type at send time. |
| Handle several response formats | Use **Validate body by content type** to choose a check from the response header. For stricter checks, search for JSON schema, CSV columns, XML, HTML selectors, GraphQL errors or regular expressions. |
| Test data rows | Add **Skip disabled data rows** before sending and **Check status from runner data** afterward. Supply `enabled` and `expectedStatus` in a [CSV or JSON file](#runner-data-files). |
| Change the run order conditionally | **Branch to another request** jumps on HTTP 201. Set `nextRequest` to the name or ID of a later selected request. **Stop iteration on HTTP error** ends the current iteration on 4xx or 5xx. |
| Fetch more pages | Start with an empty `cursor` variable and `?cursor={{cursor}}` in the URL. **Follow paginated JSON results** reads `nextCursor` and stops on the last page, a repeated cursor or ten pages. |

### Retries and polling

![Retry templates in the post-response snippet picker.](images/help/retry.png)

Choose **one** repeat snippet under **Post-response** for a request. These scripts can repeat a single **Send** as well as a request in the runner.

- **Retry transient HTTP errors** retries GET and HEAD on 408, 429, 500, 502, 503 or 504. The default waits are 250 ms, 500 ms and 1 second.
- **Poll while HTTP status is 202** repeats a GET or HEAD while work is pending.
- **Poll until a JSON condition matches** repeats a GET while the response is 200 and `status` differs from `"ready"`. Change that expression to match your API.

Polling waits 500 ms by default. All three honor `Retry-After` in seconds or HTTP date format. A wait over three seconds, an invalid delay or a fourth unsuccessful attempt fails a test and ends that iteration. Postie limits each script to five seconds.

The runner shows **each attempt**. An earlier 503 still counts as a failure even if the next request succeeds. Leave **Stop on error or test failure** off when a separate assertion could fail on an intermediate response. Use **Console** to see retry counts and waits.

## Variable autocomplete

![Dynamic variable suggestions in the URL.](images/help/autocomplete.png)

Type `{{` in the URL, a parameter, a header, or a request body. Keep typing to filter names, or type `{{$` to find generators. Use ↑ and ↓ to move through matches, Enter or Tab to insert a complete token, and Escape to dismiss. Ctrl+Space opens suggestions at the caret. You can turn off **Variable autocomplete** in Settings.

The prompt marks environment, collection, and global entries with E, C, and G. A warning marks overridden definitions. Hover over a completed reference to see its scope and value. Secret values stay masked until you click the eye or hold Cmd or Ctrl. Red references are empty or unknown to the editor. Runner data and script-created values may only be available at execution time.

Postie supports the collection SDK’s [dynamic variables](https://learning.postman.com/docs/tests-and-scripts/write-scripts/variables-list/). `{{$uuid}}` is a Postie alias for `{{$guid}}`. For example, a JSON body can use the following placeholders.

```json
{
  "requestId": "{{$uuid}}",
  "createdAt": "{{$isoTimestamp}}",
  "email": "{{$randomExampleEmail}}"
}
```

Each occurrence is evaluated at send time, including each runner iteration. To reuse a single generated value across several fields, set it once in a pre-request script with `pm.variables.set("requestId", pm.variables.replaceIn("{{$guid}}"))` and use `{{requestId}}` in those fields.

## Body formats and headers

![Searching for price in a raw JSON request with the replacement field open.](images/help/body.png)

Use **none** for a request without a payload. Choose **form-data** for multipart fields or **x-www-form-urlencoded** for URL-encoded pairs. For a JSON request, choose **raw**, select **JSON**, then paste your payload. Use **Beautify** to format valid JSON.

To search a raw body, click the magnifying glass or press Ctrl+F (Cmd+F on Mac). Select text first to use it as your search. You can match case, search for whole words or use a regular expression. Press Enter or Shift+Enter to move between matches.

Expand the arrow beside the search field to **Replace** the current match or **Replace all**. To edit multiple matches at once, choose **All** and type. Press Escape to close search and return to the body.

Choose a raw format (JSON, text, CSV, JavaScript, XML, or HTML) or a form type in **Body**. Postie shows the corresponding media type in **Headers**. The runtime generates the header when sending a nonempty body, including a fresh boundary for multipart forms. **Body → raw → CSV** sends your CSV text with `Content-Type: text/csv`. With **none**, there is no generated header.

An enabled manual `Content-Type` overrides the automatic one, even if you change the body format. To restore automatic selection, uncheck the manual entries in **Headers** and enable the generated row. To send a body without the generated header, uncheck its row in **Headers**.

## Copy a cURL snippet

![The cURL preview with the environment values switch off.](images/help/curl.png)

Open **Generate code** beside Save. The cURL snippet keeps `{{variable}}` names by default. Turn on **Use environment values** to preview and copy the active environment’s values in the URL, headers and body. Disabled or missing variables stay as placeholders. The command can include secrets in plain text, so the switch resets when you close the dialog.

## Download a response

![Send and Download in the Send menu.](images/help/download.png)

Open the arrow beside **Send** and choose **Send and Download** for large responses or binary files. Postie sends the current request once and hands the original response bytes to your browser for download. It uses the server’s suggested filename when available. Headers, cookies and test results remain available in the response pane. The next regular **Send** opens the body viewer again.

The local runtime buffers the response so scripts and saved capture rules can still use the body. Regular sends and collection runs allow up to 10 MiB per response. **Send and Download** allows up to 512 MiB. Large downloads require enough local memory for the response and any processing your scripts perform.

## Search a response

![Search for price in the response body.](images/help/find.png)

Click the magnifying glass in the response toolbar, or focus the response and press Cmd+F or Ctrl+F. The search bar appears above the body. Toggle case sensitivity, whole words or regular expressions. Enter moves to the next match, Shift+Enter moves back, and Escape closes search. In Pretty JSON, the bookmark-plus icon beside the match controls opens that field for capture.

## Save a response value

![Browse fields by path, value and type.](images/help/capture.png)

1. Send a request. In **Pretty → JSON**, right-click a field, or choose **Capture value** in the response toolbar. Search by path or value, filter by type, then use the arrow keys and Enter to select a field. You can also capture a header using the bookmark-plus icon beside it, or save a whole text response.
2. Give it a name such as `productId`. The active environment saves values locally in plaintext. Choose **Collection** to keep the value in memory for the page session.
3. Click **Save variable**. You can use `{{productId}}` immediately in a URL, header, or body, including in the same request on the next send.

The capture panel opens on the right beside the response. Hover over a field or use the arrow keys to preview its value. In Pretty JSON, Postie highlights the matching line in the response. Select a field to configure the variable. **Change field** returns to the filtered list. Press Escape or click **Capture value** again to close the panel.

**Auto-update** is on by default. Choose **Save once** for a one-time copy. The rule runs after your request's post-response scripts and uses the active environment or collection. Only HTTP 2xx responses update it. A missing or null field leaves the previous value in place. Arrays and objects become JSON strings.

### Find a matching item

![Choose a matching item by its properties.](images/help/match-conditions.png)

Open **Storefront API → Products → Get all products** and select an ID such as `data[2].id`. Choose **Conditions** and match **all** of these conditions.

| Field | Comparison | Value |
| --- | --- | --- |
| category | equals | Electronics |
| price | less than | 100 |

The preview shows the matching path and value. In the sample response, this selects the Mechanical Keyboard with ID `2` even if the products change order. Choose **any** for alternatives. A field outside an array can also be saved conditionally using other fields in the response. For nested arrays, select which array to search. Other array positions stay fixed.

By default, zero or multiple matches keep the previous value. You can explicitly use the first or last match. **Save rule** lets you keep a rule for a future response when there is no unique match now.

The request stores the rule, including comparison values, separately from the captured value. Keep secrets out of conditions. Save a draft request to keep its rules. After a send, open **Scripts → Post-response** to edit a rule using the latest response. Removing a rule keeps the last value. Exports include the rules as post-response scripts.

For XML, CSV, tokens and other formats, try the [script snippets](#script-snippets).

## Run saved collections with Newman

After `npm ci`, run Newman from the project directory. Select a saved collection and optional environment by exact name or ID. For this example, start Postie with `npm start` in another terminal to serve the demo API and create the Development environment.

```sh
npm run newman -- --list
npm run newman -- "Storefront API" -e Development
npm run newman -- store -e development --folder Products -n 2
```

Your own APIs can run without the Postie server. The command reads saved files from `workspace/` or `POSTIE_HOME`, assembles a temporary v2.1 collection, runs the installed Newman CLI, and removes the temporary files. It supplies `postieOrigin` (using `PORT`, default 3210) and `$uuid` as globals. Unsaved edits and browser session cookies are excluded. Script changes stay in the run unless you explicitly export them with a Newman flag such as `--export-environment`.

For CI, provide an environment JSON file with `-e ./ci.environment.json` or pass values with `--env-var`. Newman options such as `-d rows.csv`, `-d rows.json`, `--bail`, and reporters work as usual. Failed tests return a nonzero exit code. This example runs against the demo server without a saved environment.

```sh
npm run newman -- store --env-var baseUrl=http://127.0.0.1:3210/demo \
  -r cli,junit --reporter-junit-export newman/results.xml
```

### Export standalone files

Choose **Export for Newman → Download JSON** from the sidebar menu of a collection or environment. To generate both files in the Git-ignored `newman/` directory and run them directly, use the following commands.

```sh
npm run export -- "Storefront API" -e Development
npx --no-install newman run newman/storefront-api.postie_collection.json \
  -e newman/development.postie_environment.json
```

Omit `-e` to export only the collection. Exports replace matching filenames. Standalone files include referenced Postie placeholders as fallback variables. Scripts that explicitly access Postie globals through `pm.globals` should use `npm run newman` or provide the globals separately. Environment exports include plaintext secrets, and reports may contain request or response data. Keep them out of Git and review them before sharing.

## Settings and shortcuts

![Settings for requests, tabs, layout and local data.](images/help/settings.png)

Open the gear in the header or press **Cmd+,** or **Ctrl+,**. Search settings by name, or use `in:settings word wrap` in workspace search to jump to a section. Clear the search box to see all sections. Changes apply immediately and stay in sync with the editor, sidebar and footer.

| Section | What you can change |
| --- | --- |
| Appearance | Color theme, interface and code fonts, and app size. |
| Requests | Timeout, redirects, variable autocomplete, request tab and script tab. Clear session cookies here. The request editor’s **Settings** tab opens this section. |
| Sidebar & tabs | Sidebar visibility and width, collection tree view, status filters, tree lines, grouping, keeping tabs open and sharing tabs across sections. |
| Layout | Side-by-side or stacked panes, request/response split, console visibility and height. |
| Responses | Response tab, body view, Pretty format and word wrap for Pretty and Raw. |
| Workspace | Active environment, workspace details and keyboard shortcuts. |

Use the sliders to size the panes. The arrow beside each slider resets that size. Sidebar width scales with the app and available space. Turn on **Show console** to adjust its height. **Split evenly** remembers the previous split, including a fully collapsed pane.

![Layout settings with a saved split and the console height slider.](images/help/settings-layout.png)

Collection view and tab grouping apply to the current workspace, even when you change them from another rail section. To filter by tab status, open Collections. Changing the tree view clears those filters. Runner recording and HTML report preferences stay with each saved run configuration.

Select the keyboard icon in the footer to see shortcuts for this device. Use Cmd on macOS or Ctrl on Windows and Linux. Try Cmd+Enter or Ctrl+Enter to send a request or start a run. Press **F1** for Help.

![The shortcut list includes general commands and footer actions.](images/help/shortcuts.png)

## Color themes

![Theme picker with light and dark palettes.](images/help/themes.png)

Use the arrow beside the sun or moon in the header, or open **Settings → Color theme**. Hover over a theme or move with the arrow keys to preview it across the app, including the request and response editors. Click or press Enter to apply it. Escape cancels the preview. The sun or moon switches between your last light and dark choices across workspaces.

The editor-inspired palettes include GitHub Light and Dark, Solarized Light and Dark, Catppuccin Latte and Mocha, Nord, Dracula, Monokai, One Dark, Gruvbox Dark, and Tokyo Night. Postie also includes its original Light and Dark themes.

## Fonts

![Separate controls for interface and code fonts.](images/help/fonts.png)

Open **Settings → Fonts** or click the **T** beside **App size** in the footer. Hover or use the arrow keys to preview a font. Click or press Enter to save it, then press Esc to close the picker. Postie remembers both choices across workspaces on this device.

- **Interface** changes menus, tabs, fields, and navigation. Choose Inter, IBM Plex Sans, Source Sans 3, Geist, Roboto, or System UI.
- **Code & payloads** changes scripts, request and response bodies, and diffs. Choose JetBrains Mono, Fira Code, Source Code Pro, Cascadia Code, Geist Mono, IBM Plex Mono, Roboto Mono, or System Mono.

For a matching pair, try Geist with Geist Mono, IBM Plex Sans with IBM Plex Mono, or Roboto with Roboto Mono. Compare `0O` and `1l` in the picker to see which characters you can tell apart at a glance.

**Reset fonts** restores Inter and JetBrains Mono. All choices work offline.

## Workspace search

![Search results organized by source below the header.](images/help/search.png)

Type directly in **Search Postie** in the header, or press **Cmd+K** or **Ctrl+K** to focus it. Press the shortcut again to select your query. The **×** clears the text and keeps your filters. Search starts in the current workspace. Select **All workspaces** to include the other local workspaces. Pick one or more sources to show matches from any of them. Counts update as you type. **All sources** clears those selections.

Search names, URLs, parameters, headers, bodies, variables, scripts, capture rules, settings and saved run configurations. You can also paste a relative file path such as `collections/storefront-api/products/get-all-products.request.yaml`. Postie searches the loaded workspace. Reload after external file edits.

| Try | Find |
| --- | --- |
| `method:post "Travel Pouch"` | POST requests containing the exact phrase |
| `in:console status:4xx` | Console entries for client errors |
| `in:history status:error` | Requests that failed before a response arrived |
| `in:responses "Mechanical Keyboard"` | The latest available response for each matching request |
| `in:scripts pm.test` | Matching scripts, including collection and folder scripts |
| `in:tabs is:unsaved` | Open tabs with edits. Also try `is:pinned`, `is:grouped` or `is:preview` |
| `in:run-history status:failed` | Failed runs with recorded summaries |
| `in:specs method:post products` | Matching API operations, including paths, tags and operation IDs |
| `workspace:"Store team" is:open` | Open items in a matching workspace within the selected scope |

Words match across fields, regardless of case. Use quotes to keep words together. Press **↑** or **↓** to select a result, **Enter** to open it, or **Esc** to return to your previous field. Opening a result never sends a request. **Search tips** has examples you can click.

History and Console share the last 100 entries in each workspace in this browser tab. Reloading clears those entries, drafts and live responses. Saved runner summaries remain available if you enabled recording. Postie skips unrelated repository files, cookies, authentication values and marked variable values. Queries and the search index stay in memory. Treat snippets from scripts, logs and payloads as sensitive because arbitrary text can contain credentials.

## Request and response layout

![Request and response panes side by side in the workspace.](images/help/layout.png)

The rail on the left switches between **Collections**, **Environments**, **Runner**, **Specs** and **History**. Open an item in the sidebar to view its tab. Use the breadcrumbs above a request to open its parent folder or collection.

Select the environment name to switch environments. The eye button beside it opens a quick look at the active variables with secrets masked. Click the same button again or click outside to dismiss the panel.

![The Collections tree control, split controls and Console shortcut in Scripts.](images/help/workspace-actions.png)

The sidebar uses a box with a plus for **New collection**, layers with a plus for **New environment**, and a play icon with a plus for **New configuration**. The **+** in the tab bar opens a new request in Collections, opens a blank configuration in Runner, or imports a spec in Specs. With shared tabs on, it follows the section you’re browsing.

Use the leftmost footer button to collapse or reopen the sidebar. In **Collections**, the tree icon beside **New collection** cycles through tree views. Above a request, the two buttons between **Save** and **Generate code** control pane orientation and size. In a narrow workspace, open **Pane layout** for both actions.

### Footer controls

![Navigation controls on the left, layout and display controls on the right.](images/help/footer.png)

Drag the divider and watch the percentages change above the footer. Press **Cmd+Option+7** on Mac or **Ctrl+Alt+7** on Windows and Linux to switch to 50/50. Press it again to restore your split.

The **Keep tabs open** button appears whenever the sidebar is expanded. The tree button appears in Collections. Automatic tab grouping is available in Collections and on the shared tab bar. Split controls appear while viewing a request.

Hold **Cmd+Option** or **Ctrl+Alt** and press a key below. Shortcuts work when their controls are visible and enabled.

| Key | Control | What changes |
| --- | --- | --- |
| `1` | Sidebar | Cycle between the full sidebar, the navigation rail, and the editor alone. |
| `2` | Collection tree | Show just collections, show all folders, or restore the branches you opened by hand. |
| `3` | Keep tabs open | Keep each tab or reuse one preview per sidebar section. |
| `T` | Share tabs | Switch between one tab bar for the workspace and separate tabs for each rail section. |
| `4` | Tab groups | Group open requests by collection or folder, then return to your custom groups. |
| `5` | Console | Show or hide recent requests and script logs. Drag the top edge to resize. |
| `6` | Split orientation | Switch between stacked and side-by-side panes while keeping the same ratio. |
| `7` | Split ratio | Drag the divider to set a custom ratio, then toggle between it and 50/50. |
| `8` | Local only | Open the workspace picker, see the folder on disk, or reload saved files. |
| `9` | Keyboard shortcuts | Open the shortcut list for general actions and footer buttons. |
| `F` | Fonts | Choose interface and code fonts independently. |
| `0` | App size | Cycle through Medium, Large, and Small. |

### Preview tabs

![The tab menu provides options for keeping requests open.](images/help/preview-menu.png)

By default, each sidebar section reuses one preview tab with an italic title. Click two unopened requests, environments, saved runner configurations, specs or History entries in the same section. The second replaces the first. Each section keeps its own preview even when you share the tab bar.

Double-click an item or its tab, choose **Keep this tab open** from the tab menu, pin it, or add it to a custom group. Editing, sending a request or starting a run also keeps the tab open. New and imported items open in regular tabs.

Turn on **Keep tabs open** to keep all current previews and give each item you open its own tab. Turning it off leaves existing tabs open. The **Keep tabs open** button in the bottom-left footer turns blue when enabled. You can also change this preference from any tab menu, **More actions** in Collections or Environments, or **Settings → Sidebar & tabs**. Postie remembers your choice in this browser.

### Collections and sidebar

Drag the sidebar’s right edge to resize it. Double-click the edge to restore the default width, even when only the navigation rail is visible. You can give the sidebar most of the window while keeping room for the editor. If you shrink the window, Postie restores your preferred sidebar width when space allows.

Keep dragging left past the sidebar’s minimum width to collapse it to the navigation rail. Drag the rail’s right edge to open the sidebar at a new width, or click a section to restore the previous width.

In **Collections**, a blue tab icon marks each collection, folder, or request with an open tab. Pinned tabs show a pin, and preview names appear in italics. Click the icon to jump to that tab, even inside a collapsed tab group. Clicking a folder's name still expands or collapses its branch.

Drag a request, folder, or collection onto a folder or collection to move it inside. Pause to expand a closed branch. Drop at the blue line along a row’s edge to reorder. Hold near the top or bottom of the tree to scroll. Press Escape to cancel. Moves save immediately and keep open tabs and unsaved edits intact.

A collection becomes a folder when you move it inside another collection. Its requests join the destination’s runner and Newman export and use the destination’s collection variables. Its scripts and authorization stay with the folder. To turn any folder into a collection, drag it onto **Make collection** above the tree, between top-level collections, or into the empty space below the last collection. You can also right-click and choose **Move to… → Top level**. Postie restores any saved collection variables when you move the folder back out.

![Draft markers in the sidebar and corresponding request tabs.](images/help/sidebar-drafts.png)

A solid orange dot in the sidebar marks unsaved changes to that item. A hollow orange dot on a collection or folder means it contains hidden items with unsaved changes. Expand the branch to find them. Saving or discarding the edits clears the marker.

![Filter by open, pinned, unsaved, grouped or preview tabs.](images/help/filters.png)

Click **Filter by tab status** beside the Collections search field to narrow the tree to **Open**, **Pinned**, **Unsaved**, **Grouped**, or **Preview** items. Select multiple filters to match all of them. For example, **Pinned** and **Unsaved** together show pinned items with edits. You can also search by name or URL. Press Escape to close the panel and use the × on each tag to remove a filter. Clearing the filters restores the previous tree view.

With **Collections** visible, use the tree view button beside **New collection** in the sidebar or beside **Collapse sidebar** in the footer to cycle through **Collections only**, **Collections and folders**, and **Custom view**. The folders view shows every level of folders and hides requests. Custom view restores the branches you last opened or closed. Changing a branch by hand sets a new custom view. Postie remembers both the current view and your custom branches across reloads.

The **App size** button at the far right cycles through Medium (100%), Large (110%), and Small (90%). Use **Cmd+Option+0** or **Ctrl+Alt+0** to cycle without moving focus. Postie remembers your choice on this device.

The leftmost footer button cycles through the full sidebar, the navigation rail only, and both hidden. It stays blue in both collapsed views. Use **Cmd+Option+1** or **Ctrl+Alt+1** for the same cycle. Click a section on the rail to open it directly.

By default, each section has its own tabs. The badge counts all open tabs, including previews, pins and tabs inside collapsed groups. Switching sections brings back the last active tab. Search finds tabs across sections and takes you to the right one.

![Two new requests. Only the second tab has an unsaved dot because its URL has changed.](images/help/scratch-requests.png)

A new blank request closes without a prompt. Once you edit the URL, method, or another field, a dot appears on the tab and Postie asks before discarding your changes. Undoing all edits clears the dot.

![Shared tabs and collection grouping active beside the environment selector.](images/help/tab-controls.png)

Use the link button beside the environment picker to turn on **Share tabs across rail sections**. The button turns blue when sharing is on.

![Five tabs fit beside the compact Tab settings menu and environment picker.](images/help/crowded-tabs.png)

When the workspace is narrow or open tabs fill the bar, the sharing and grouping buttons combine into **Tab settings** to make room. The menu also includes **Keep tabs open**. It stays open if you change groups or switch to a section with no tabs. Press Escape or click outside to close it. The separate buttons return when there’s enough room.

With sharing on, browsing the rail keeps the current tab visible until you open something else. Turn sharing off to return to the selected section’s tabs. Switching modes keeps your drafts, pins and open tabs. You can also change sharing in **Settings**. Postie remembers this preference across local workspaces. Each workspace still has its own tabs.

**Runner** and **Specs** support the same drag, group, pin and close actions as **Collections**. Click the open-tab or pin icon beside a saved configuration or spec to jump to its tab, even in a collapsed group.

**History** opens a separate copy of a sent request, so edits leave your Collections draft alone. History copies stay in memory until you close them or reload Postie.

Postie restores the sidebar view, width, selected section, collection status filters and console visibility after a reload. Reloading clears search text and console output.

### Editor preferences

![Response tabs, body mode, format selector and word wrap.](images/help/preferences.png)

The response tab, body view (**Pretty**, **Raw**, or **Preview**), word wrap and format selection apply across requests and reloads. Choose **Auto** in the Pretty format menu to detect JSON or text for each response.

Postie remembers the selected request tab across requests and reloads in this browser. For example, if you select **Scripts → Post-response** and switch requests, you'll see the next request's post-response script. Opening a collection, folder, or environment leaves that selection unchanged.

### Groups and pins

![Name a tab group and choose its color.](images/help/group-editor.png)

Use the grouping button beside **Shared tabs** in the tab bar or footer to cycle from **Custom** (the default) to **By collection**, **By folder**, and back to **Custom**. Grouping is available in Collections and when sharing tabs across sections. The tooltip shows the current mode and the next action. Postie remembers your choice locally.

Each time you switch to **By collection** or **By folder**, the groups start collapsed. Click a group label to expand it, or open a request from the sidebar to reveal its group. Reloading keeps the groups you expanded in the current mode.

Automatic groups follow open requests, including the preview tab. **By folder** uses the nearest folder and falls back to the collection for top-level requests. Unsaved new requests stay separate until you save them. Pinned requests group separately. You can collapse, pin, or close automatic groups. Return to **Custom** to restore your manual layout, drag tabs, or edit groups.

Drag a tab to the blue insertion line to reorder it. Hold **Shift** to reorder without grouping, even when you pause over another tab or a group label. Keep the pointer near either end of a long row to scroll. Press Escape or drag away from the row and release to cancel. Postie remembers the tab order in this browser and keeps the collection order unchanged.

To group two tabs, pause over the middle of the destination tab. A short progress bar fills, then the tab gets a blue outline and the preview says **Drop to group**. Release to name and color the new group. Drop directly on an existing group label to join it, or pause over one of its tabs. Move to the edge of the tab to return to reordering.

You can also right-click a tab or press Shift+F10 on a focused tab and choose **Add tab to new group**, **Add to** an existing group, or **Remove from group**. Click outside the menu or press Escape to dismiss it.

Click a group label to collapse or expand it. Drag the label to move the entire group. Right-click it to change its name or color, open a new request in the group, ungroup its tabs, or close them together. **Ungroup** keeps every tab open. Postie saves groups and their collapsed state in this browser. Save new requests before reloading to keep them in the group.

![A pinned group stays together on the left of the tab strip.](images/help/pinned-group.png)

Right-click a tab and choose **Pin tab** to keep it on the left while you scroll. Pinning moves the tab out of its group. You can drag pinned tabs to reorder them. Click the blue pin or choose **Unpin tab** to return a tab to the regular row. Postie remembers pins for saved requests, environments, run configurations and specs in this browser.

Right-click a group label and choose **Pin group** to keep the whole group on the left. Its name, color, tab order, and collapsed state stay intact. New tabs in that group are pinned too. Choose **Unpin group** to move the group back together, or **Ungroup** to keep its tabs as individual pins.

Right-click any tab or group label and choose **Close unpinned tabs** to keep your pins open, or **Close all tabs** to close every tab in the current section, including collapsed groups. In shared mode this closes tabs across all sections. Postie asks for confirmation before a bulk close that includes pins or unsaved changes. Saved requests stay in their collections.

### Split views and console

![The live split indicator as the divider moves.](images/help/vertical-drag.png)

Click the outlined split icon in the request header or footer to switch between stacked and side-by-side views. The icon shows the current layout, and the tooltip names the view you can switch to. Click the caret at the right of either pane’s tabs or drag the divider to an edge to collapse the pane into a labeled **Request** or **Response** strip. Drag the strip back out to resize, or click it to restore the previous size. Switching layouts keeps the same request and response percentages, including any collapsed pane. Postie remembers the layout across requests and reloads in this browser.

The filled icon beside it alternates between **Split evenly (50/50)** and your last manual split, including **100/0** and **0/100**. Restoring a collapsed split brings back the labeled strip. Click the strip to reopen the pane at its previous size. Its icon mirrors the current panes. A tooltip above the footer button shows the request and response percentages as you drag. Hover over the button or focus it with the keyboard to see the current split and the next action. After a click, the tooltip briefly shows the new percentages. Double-click the divider to restore the default size. With the divider focused, use the arrow keys to resize, Home or End to collapse a pane, and Enter to reset.

Drag the top edge of **Postie Console** to resize it. Drag down until **Release to close** appears, then release. Use the terminal button in **Scripts** or the footer to reopen the console at its last height. Double-click the divider to restore the default height. With the divider focused, use the up and down arrows to resize, End to maximize, Home to close, and Enter to reset.

## Undo and redo

![Undo and redo controls beside the workspace picker.](images/help/undo-header.png)

Use the curved arrows in the header to undo or redo changes across tabs. Hover to see which change comes next. Press **Cmd+Z** or **Ctrl+Z** to undo and **Cmd+Shift+Z** or **Ctrl+Shift+Z** to redo. **Ctrl+Y** also redoes a change.

Postie keeps the last 60 changes in memory until you reload or close the page. Quick typing in the same field is grouped together. Saving immediately after editing combines the save with the most recent edit. Undoing a draft leaves the files alone. Undoing a saved change writes the earlier state back to disk, with the same check for external changes as Save. Making a new edit clears Redo.

History includes request and environment edits, discarded drafts, imports, moves, conversions, deletions, and local variable updates. Undo cannot reverse an HTTP request or its effects on a server. Redo never resends requests. Search fields, dialogs, and unapplied **Bulk Edit** text use their own keyboard undo.

## Files and Git

The original **Local Workspace** stays in `workspace/` or the directory specified by `POSTIE_HOME`. Only the initial workspace includes sample collections and a Development environment. The special global `{{postieOrigin}}` resolves to the current loopback server.

```text
workspace/
  collections/
    _order.yaml
    storefront-api/
      _collection.yaml
      products/
        _folder.yaml
        get-all-products.request.yaml
  environments/
    development.environment.yaml
  specs/
    catalog-api.openapi.yaml
  runs/
    product-lookup.run.yaml
  .local/
    <configuration-id>.history.yaml
```

Postie saves one YAML file per request. [Scripts](https://github.com/michael-baker-us/postie/blob/main/workspace/collections/storefront-api/products/get-all-products.request.yaml) and [multiline bodies](https://github.com/michael-baker-us/postie/blob/main/workspace/collections/storefront-api/products/create-product.request.yaml) stay readable in diffs. Quote strings like `"007"`, `"true"`, and `"{{baseUrl}}/products"` when editing by hand. Postie leaves unchanged files alone. Saving edits rewrites the affected files, so keep lasting notes in description fields.

**Upgrading a JSON workspace?** Start Postie once before using the CLI. Postie checks that each converted file reads back with the same data, writes the YAML files, then removes the old workspace JSON files. If both versions exist and disagree, reconcile them and restart. Commit the YAML additions and JSON deletions together. Postman v2 imports and Newman exports still use JSON.

Additional workspaces live in `workspaces/<folder>/` under the original workspace. Each has its own `_workspace.yaml` with a stable ID and display name, plus the same collection and environment layout shown above. The workspace menu shows the active folder path. To use Newman or export from a specific workspace, set `POSTIE_HOME` to that path for the command.

```sh
POSTIE_HOME="$PWD/workspace/workspaces/payments" npm run newman -- --list
```

Commit the collection tree and its metadata files, including `_workspace.yaml` when present. Request files have stable IDs. The file `collections/_order.yaml` records the collection order. Existing workspaces without it keep their original order until you change it. Folder metadata holds the ordered child IDs, shared scripts, and authorization. Editing one request normally changes just that file. Rename, move, or reorder items from their sidebar menus. After pulling changes, open the workspace menu and choose **Reload from disk**. A revision check blocks writes over newer on-disk changes.

Environment files are plaintext and ignored by Git in the default workspace. A new workspace creates its own `.gitignore` when one is absent. Verify ignore rules if reusing a directory. Put credentials in an environment and use placeholders such as `{{token}}` in collections. Literal secrets in request headers, bodies, scripts, examples, collection variables, or auth settings can enter Git. Secret fields only mask values in the UI.

## Scope and trust

```text
Postie
├── Local app and CLI
│   ├── Workspace on disk    Collections, environments and saved runs
│   └── Request worker      HTTP requests and scripts
└── Browser demo
    └── Temporary samples   Simulated responses, reset on reload
```

This version focuses on HTTP requests, text response viewing and file downloads. It does not include native desktop packaging, file uploads from request scripts, OAuth login flows, gRPC, WebSockets, or cloud integrations. Imported configurations outside the editable auth types use the runtime where supported. Scripts have a 5-second timeout by default. The CLI can override it with `--timeout-script`.

Only execute collections you trust. In the app and native CLI, scripts run through the runtime’s sandbox in a separate Node process with restricted file access and can send requests to external and local services. This is not a security boundary for hostile code. The optional Newman CLI uses its own runtime, file access settings and timeouts. Use trusted iteration data and review the [known dependency advisories](../SECURITY.md#dependency-review) before using sensitive environments.

## Client comparison

| Feature | Postie | Postman | Bruno |
| --- | :---: | :---: | :---: |
| Cost | [Free & open source (MIT)](../LICENSE) | [Free & paid plans](https://www.postman.com/pricing/) | [Free & open source](https://github.com/usebruno/bruno) + [paid plans](https://www.usebruno.com/pricing) |
| HTTP requests | ✓ | ✓ | ✓ |
| Collections & environments | ✓ | ✓ | ✓ |
| JavaScript tests & scripts | ✓ | ✓ | ✓ |
| Response variables | ✓ | ✓ | ✓ |
| Collection runner | ✓ | ✓ | ✓ |
| Collections without sign-in (app) | ✓ | [Sign-in required](https://learning.postman.com/docs/getting-started/basics/using-api-client/) | [✓](https://docs.usebruno.com/introduction/getting-started) |
| Runner data files in the app | [CSV, JSON (free)](#runner-data-files) | [CSV, JSON (paid)](https://learning.postman.com/docs/tests-and-scripts/running-collections/test-data/working-with-data-files/) | [CSV, JSON (paid)](https://docs.usebruno.com/testing/automate-test/data-driven-testing) |
| Collection files in Git | [YAML](#files-and-git) | [v3 YAML](https://learning.postman.com/docs/reference/newman-cli/migrate-to-postman-cli) | [YAML, `.bru`](https://docs.usebruno.com/bru-lang/language) |
| CLI | [Postie CLI](cli.md) and [Newman](#run-saved-collections-with-newman) | [Postman CLI, Newman](https://learning.postman.com/docs/reference/newman-cli/migrate-to-postman-cli) | [Bruno CLI](https://docs.usebruno.com/bru-cli/quick-start) |
