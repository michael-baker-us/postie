# Postie

Postie is a local HTTP client with a Postman-style editor and a collection runner. A Node process bound to loopback serves the UI, writes the workspace, and sends requests. There are no accounts, shared workspaces, telemetry, or sync services. The app bundles its fonts and icons.

## Run locally

Use Node 22.13 or newer and npm.

```sh
npm ci
npm run build
npm start
```

Open [Postie](http://127.0.0.1:3210). For development, use `npm run dev` and refresh after UI changes. Restart the process after editing the server. Override the default workspace directory or port when launching the app.

```sh
POSTIE_HOME="$HOME/projects/my-api/postie" PORT=3210 npm start
```

## First request

1. Open **Storefront API → Products → Get all products** with **Development** selected. The unmodified starter example displays a live response from a built-in loopback endpoint on first load. Workspace scripts only run when you send a request or start a run.
2. Change the limit in **Params** and press **Send**. Inspect the response under **Body**, **Headers**, and **Test Results**. The sample API handles writes without retaining changes.
3. Choose **Scripts** to edit JavaScript before sending or after receiving the response. Open **Console** in the footer for logs. Save with Cmd+S or Ctrl+S.
4. Open **Runner** to run a collection or folder. Select the requests to include, choose an environment, and set the iteration count, delay, and failure behavior. You can supply a JSON array of objects for `pm.iterationData`. Click a result to inspect its body and failures.

## Request and response layout

The footer icons switch between a horizontal split (stacked) and a vertical split (side by side). You can also use **Settings → Two-pane view**. Drag the divider to resize, use the arrow keys when it has focus, or double-click to reset. The browser remembers the layout and each split size locally.

## Body formats and headers

Choose a raw format (JSON, text, CSV, JavaScript, XML, or HTML) or a form type in **Body**. Postie shows the corresponding media type in **Body** and **Headers**. The runtime generates the header when sending a nonempty body, including a fresh boundary for multipart forms. **Body → raw → CSV** sends your CSV text with `Content-Type: text/csv`. With **none**, there is no generated header.

An enabled manual `Content-Type` overrides the automatic one, even if you change the body format. **Use auto** disables manual entries without deleting them. To send a body without the generated header, uncheck its row in **Headers**.

## Bring your own API

Use **Import** to drop or select one or more Postman v2.0 or v2.1 collection JSON files and environment exports. You can also paste one JSON document. Check the active environment at the top right. Review imported scripts, credentials, and target URLs before sending requests. Use the sidebar menu on any collection or folder to open its scripts and inherited authorization settings.

The request editor supports query parameters, headers, raw and form bodies, basic auth, bearer tokens, API keys, and inherited auth. The execution engine uses [Postman Runtime](https://github.com/postmanlabs/postman-runtime) and the Postman Collection SDK. For example, a pre-request script can set a header.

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

## Run saved collections with Newman

After `npm ci`, run Newman from the project directory. Select a saved collection and optional environment by exact name or ID. For this example, start Postie with `npm start` in another terminal to serve the demo API and create the Development environment.

```sh
npm run newman -- --list
npm run newman -- "Storefront API" -e Development
npm run newman -- store -e development --folder Products -n 2
```

Your own APIs can run without the Postie server. The command reads saved files from `workspace/` or `POSTIE_HOME`, assembles a temporary Postman v2.1 collection, runs the installed Newman CLI, and removes the temporary files. It supplies `postieOrigin` (using `PORT`, default 3210) and `$uuid` as globals. Unsaved edits and browser session cookies are excluded. Script changes stay in the run unless you explicitly export them with a Newman flag such as `--export-environment`.

For CI, provide an environment JSON file with `-e ./ci.environment.json` or pass values with `--env-var`. Newman options such as `-d rows.csv`, `-d rows.json`, `--bail`, and reporters work as usual. Failed tests return a nonzero exit code. This example runs against the demo server without a saved environment.

```sh
npm run newman -- store --env-var baseUrl=http://127.0.0.1:3210/demo \
  -r cli,junit --reporter-junit-export newman/results.xml
```

### Export standalone files

Choose **Export for Newman → Download JSON** from the sidebar menu of a collection or environment. To generate both files in the Git-ignored `newman/` directory and run them directly, use the following commands.

```sh
npm run export -- "Storefront API" -e Development
npx --no-install newman run newman/storefront-api.postman_collection.json \
  -e newman/development.postman_environment.json
```

Omit `-e` to export only the collection. Exports replace matching filenames. Standalone files include referenced Postie placeholders as fallback variables. Scripts that explicitly access Postie globals through `pm.globals` should use `npm run newman` or provide the globals separately. Environment exports include plaintext secrets, and reports may contain request or response data. Keep them out of Git and review them before sharing.

## Variable autocomplete

Type `{{` in the URL, a parameter, a header, or a request body. Keep typing to filter names, or type `{{$` to find generators. Use ↑ and ↓ to move through matches, Enter or Tab to insert a complete token, and Escape to dismiss. Ctrl+Space opens suggestions at the caret. You can turn off **Variable autocomplete** in Settings.

The prompt marks environment, collection, and global entries with E, C, and G. A warning marks overridden definitions. Hover over a completed reference to see its scope and value. Secret values stay masked until you click the eye or hold Cmd or Ctrl. Red references are empty or unknown to the editor. Runner data and script-created values may only be available at execution time.

Postie uses the installed Postman SDK's [dynamic variables](https://learning.postman.com/docs/tests-and-scripts/variables-list/). `{{$uuid}}` is a Postie alias for `{{$guid}}`. For example, a JSON body can use the following placeholders.

```json
{
  "requestId": "{{$uuid}}",
  "createdAt": "{{$isoTimestamp}}",
  "email": "{{$randomExampleEmail}}"
}
```

Each occurrence is evaluated at send time, including each runner iteration. To reuse a single generated value across several fields, set it once in a pre-request script with `pm.variables.set("requestId", pm.variables.replaceIn("{{$guid}}"))` and use `{{requestId}}` in those fields.

## Files and Git

By default, Postie stores data in `workspace/`. New workspaces include sample collections and a Development environment. The special global `{{postieOrigin}}` resolves to the current loopback server.

```text
workspace/
  collections/
    storefront-api/
      _collection.json
      products/
        _folder.json
        get-all-products.request.json
  environments/
    development.environment.json
```

Commit the collection tree and its metadata files. Request files have stable IDs. Folder metadata holds the ordered child IDs, shared scripts, and authorization. Editing one request normally changes just that file. Rename, move, or reorder items from their sidebar menus. After pulling changes, choose **Local Workspace → Reload from disk**. A revision check blocks writes over newer on-disk changes.

Environment files are plaintext and ignored by Git in the default workspace. A new workspace creates its own `.gitignore` when one is absent. Verify ignore rules if reusing a directory. Put credentials in an environment and use placeholders such as `{{token}}` in collections. Literal secrets in request headers, bodies, scripts, examples, collection variables, or auth settings can enter Git. Secret fields only mask values in the UI.

## Scope and trust

This version focuses on HTTP requests and text responses. It does not include native desktop packaging, file uploads from request scripts, OAuth login flows, gRPC, WebSockets, or Postman cloud integrations. Imported configurations outside the editable auth types use the runtime where supported. Request execution caps response bodies at 10 MiB and scripts at 5 seconds.

Only execute collections you trust. In the app, scripts run through the Postman sandbox in a separate Node process with restricted file access and can send requests to external and local services. This is not a security boundary for hostile code. The Newman CLI uses its own runtime, file access settings and timeouts. The Postman SDK and Newman dependency trees include versions of Faker and csv-parse flagged by npm audit. Use trusted iteration data and review dependency advisories before using sensitive environments.

## Verification

```sh
npm test
npm run test:ui
```

The first command tests workspace persistence, imports, variables, scripts, and cookies against local servers. The UI suite builds the app and drives headless Chrome against a temporary workspace on port 3275. It requires Google Chrome installed locally.
