# Postie CLI

Use the same YAML collections, saved configurations, scripts, and reports as the Postie app. The CLI runs your requests directly. Only the built-in sample API needs a running Postie server.

## Get started

From a checkout with Node.js 22.13 or newer, run `npm ci` and `npm run build`. Use the local executable with `npx --offline postie`.

```sh
npx --offline postie list
npx --offline postie validate
npx --offline postie --help
```

For a standalone installation, run `npm pack` in the checkout. Extract the resulting archive in an empty directory and restore the supplied lockfile before installing. Substitute the filename printed by npm. This example uses a POSIX shell.

```sh
mkdir postie-local
tar -xzf postie-0.1.0.tgz -C postie-local
cd postie-local/package
cp build/package-lock.json .
npm ci --omit=dev
npx --offline postie --version
```

The archive includes the app, CLI and request worker. Your workspace stays on your machine. Use `npx --offline postie` in place of `postie` in the examples below, or create a `postie` symlink to the extracted `build/postie.js` in a directory on your PATH. Set `POSTIE_HOME` to a private directory outside the installation.

**Installing the tarball globally or as a dependency can select older vulnerable transitive packages.** npm ignores overrides from dependencies. Prefer the locked installation above and read the [security notes](../SECURITY.md#dependency-review).

After installation, check the version and browse the commands. Example output is abbreviated throughout this guide.

```terminal
$ postie --version
0.1.0
$ postie --help
Postie  /  local HTTP client

  postie list                       Browse saved requests
  postie validate                   Check the workspace
  postie send <request>             Send one request
  postie run <collection>           Run a collection
  postie run --config <name>        Run a saved configuration
  postie start                      Start the local app
  postie newman run <file or URL>   Use Newman directly
```

## Choose what to run

Use exact names or IDs from `postie list`. IDs take priority. If two entries share a name, use an ID or narrow the search with `--collection` for a single request.

```sh
postie start
```

With the sample server running, try these in another terminal in the same directory.

```sh
postie send "Get all products" -e Development
postie run "Storefront API" --folder Products -e Development
postie run store -e development --iterations 3 --delay 250
```

`postie start` serves the app on loopback and initializes the workspace like `npm start`. Set `PORT` to change the default 3210. For native commands, `--workspace <directory>` takes precedence over `POSTIE_HOME`. Otherwise Postie uses the current directory if it contains `collections/`, or `./workspace`. To target another saved workspace, pass its directory, for example `--workspace workspace/workspaces/payments`.

`postie validate` checks saved YAML, entry IDs and names, request methods and URLs, environment lists, and saved configuration references without running scripts or sending requests. It does not check whether a URL resolves or credentials work. With a Git checkout, supply any untracked environments the configuration references.

The right column of `list` contains IDs. You can copy an ID directly into a command. The following example uses the default sample workspace.

```terminal
$ postie list
Collections
Storefront API  store
  Products  products
    Get all products   list-products
    Get product by ID  get-product
    Create product     create-product

$ postie validate
Valid workspace · 3 collections · 1 environment · 0 configurations

$ postie send get-product -e development
  ✓ GET   Get product by ID           200    7 ms
{"id":1,"name":"Wireless Headphones","category":"Electronics",…}
```

## Read a run

Try `postie run store -e development --folder Products` while the sample server is running. Timings vary by machine.

```terminal
POSTIE  Storefront API
Products  ·  Development  ·  1 iteration  ·  5 planned
─────────────────────────────────────────────────────────────
    METHOD  REQUEST                      HTTP    TIME   TESTS
  ✓ GET     Get all products              200    7 ms     2/2
  ✓ GET     Get product by ID             200    2 ms
  ✓ POST    Create product                201    2 ms
  ✓ PUT     Update product                200    1 ms
  ✓ DELETE  Delete product                200    1 ms
─────────────────────────────────────────────────────────────
PASSED  5 passed  ·  0 failed  ·  0 skipped  ·  2/2 assertions
351 ms total  ·  avg 3 ms  ·  p95 7 ms  ·  5/5 planned

Slowest requests  average
  ━━━━━━━━━━━━     7 ms  Get all products
  ━━━─────────     2 ms  Get product by ID
  ━━━─────────     2 ms  Create product
```

The terminal groups requests by folder and iteration. Each row shows the method, name, HTTP status, elapsed time and assertions passed. The live progress bar disappears from piped output. The summary includes failed assertions, average and p95 response times, and a chart of the slowest requests by average time.

| To do this | Use |
| --- | --- |
| Check the order before sending anything | `--dry-run` or `--dry-run --json` |
| Select multiple folders in collection order | `--folder Products --folder Orders` |
| See only failures and the summary | `--summary` (automatic above 40 planned requests) |
| Show each assertion, response size and script log | `--verbose` |
| Use plain text in a CI log | `--color off --disable-unicode` |
| Write reports without terminal output | `--silent --report html,junit` |
| Stop on a test failure | `--bail failure` or `--stop` |
| Inspect a redirect response | `--ignore-redirects` |

A plan lists the initial selection. Scripts can still skip, repeat or redirect requests. Terminal colors default to automatic detection and respect `NO_COLOR`. Run `postie run --help` for options.

## Run local JSON files

Use a Postman v2 collection directly without creating a Postie workspace. You can also pass an environment JSON file to a saved collection. Existing JSON paths take precedence over saved names.

```sh
postie run ./api.json -e ./local.json -g globals.json \
  --env-var region=eu --global-var build=42 --iteration-data users.csv \
  --export-environment out/next.json --export-cookie-jar out/cookies.json

postie run ./follow-up.json -e out/next.json --cookie-jar out/cookies.json
```

Repeat `--env-var` and `--global-var` to override individual values. The last override wins within each scope. To save the final globals or collection variables, use `--export-globals` or `--export-collection` with a JSON path. Exports can contain plaintext credentials. Keep them out of Git and avoid putting secrets in command arguments.

The example reads the files in the first group and writes only the two exports you requested.

```text
api.json + local.json + globals.json + users.csv
                    ↓
                postie run
                    ├── out/next.json      →  -e
                    └── out/cookies.json   →  --cookie-jar
```

## Run a saved configuration

In **Runner**, save your selection, custom order, environment, iterations, delay, stop behavior, and detail retention rules. Commit the collection and the corresponding `runs/*.run.yaml` file. The CLI preserves parent scripts and authorization. It excludes newly added requests and reports missing selected requests before sending. Only run collections and scripts you trust.

```sh
postie run --config "Nightly Regression" --data users.csv --record
postie run --config "Nightly Regression" --data users.csv --compare --record
```

- **Iteration data** comes from a CSV with a header or a JSON array of objects. Supply `--data` each time a configuration references a file. The saved filename is a reminder. Postie never opens a path taken from the configuration. Reattaching the same filename keeps the saved iteration count. A new file defaults to one iteration per row. Use `-n` to override the count.
- **History** stays off unless you pass `--record`. It saves metrics and collection fingerprints in the same local history the app uses. Recording requires the saved environment, data filename, iterations, delay, and stop behavior. Variables, cookies, and captures stay in memory unless you explicitly export them.
- **Comparison** uses the last recorded run before recording the current one. It shows changes in average time, p95, failures, and collection fields where fingerprints are available. A first run has no baseline.

Preview a saved configuration before running it. Here’s an example with a two-row data file.

```terminal
$ postie run --config "Nightly Regression" --data users.csv --dry-run
DRY RUN  ·  Nightly Regression  ·  Development
  1  POST    Create user  create-user
  2  GET     Read user    read-user
2 requests x 2 iterations. No requests sent.
```

## CI and reports

```sh
npx --offline postie validate
npx --offline postie run --config "Regression Tests" --max-p95 500 --max-average 250 \
  --report html,json,junit --report-dir artifacts
```

A timing threshold can fail a build even when every assertion passes. For example, a p95 of 620 ms exceeds the 500 ms limit above.

```terminal
FAILED  5 passed  ·  0 failed  ·  0 skipped  ·  2/2 assertions
1.67 s total  ·  avg 224 ms  ·  p95 620 ms  ·  5/5 planned
p95 620 ms exceeded 500 ms

Report  artifacts/postie.html
Report  artifacts/postie.json
Report  artifacts/postie.xml
```

| Output | Contents |
| --- | --- |
| `postie.html` | The app's interactive offline report with search, filters, comparisons, and retained request and response details |
| `postie.json` | Summary, request outcomes, test results, threshold failures, and optional comparison |
| `postie.xml` | JUnit test cases for request executions and failed run checks |

No report files are written by default. `--report` accepts one or more comma-separated formats and replaces matching files in `./postie-reports/` or the directory you specify. Use separate directories for concurrent jobs. `--json` writes machine-readable output to stdout instead of the terminal summary. Plain `send` prints the response body. Review reports, test messages, and terminal output for secrets before sharing.

| Exit code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Request error, HTTP status of 400 or higher, failed assertion, failed timing limit, or no results |
| 2 | Invalid arguments, invalid workspace, or setup or file error |
| 130 / 143 | Interrupted by SIGINT / SIGTERM during execution |

Performance thresholds use milliseconds and fail when no timings are available. `--timeout` now sets the **whole run** limit (30 minutes by default). For the previous per-request behavior, use `--timeout-request` (default 30000 ms). `--timeout-script` defaults to 5000 ms. Use `-x` to suppress exit code 1. Invalid input and cancellation still return nonzero codes.

## Newman compatibility

Native runs accept `--iteration-count`, `--iteration-data`, `--delay-request`, `-r` and `--reporters`. Set individual paths with `--reporter-json-export`, `--reporter-junit-export` or `--reporter-html-export` alongside the matching report format. Postie has its own JSON and JUnit formats, request limits and HTTP failure rules.

For the [exact Newman CLI](https://github.com/postmanlabs/newman#command-line-integration-with-newman), put `postie` before your existing command. This invokes the optional Newman dependency with its own flags, output, reporters, exit codes and file permissions. Use this mode for reporter plugins, remote collections, client certificates, custom CAs and file uploads. External reporters must be installed where Newman can resolve them.

```sh
postie newman run ./api.json -e ./local.json --reporters cli,json
postie newman saved store -e development --folder Products
postie newman run ./upload.json --working-dir ./fixtures --no-insecure-file-read
postie newman run --help
```

Choose the route that matches the format your pipeline expects.

```text
Saved YAML ── postie run ──────────── Postie summary and reports
           └─ postie newman saved ──┐
                                    ├─ Newman reporters
v2 JSON ───── postie newman run ────┘
```

`newman saved` converts saved YAML to temporary JSON, runs Newman and cleans up. Use `POSTIE_HOME` to choose its workspace. Newman runs outside Postie's restricted worker. Only use trusted collections, plugins and data. The [checkout scripts](guide.md#run-saved-collections-with-newman) still work.

To measure performance on your machine, run `npm run benchmark:cli` in the checkout. The benchmark uses a local HTTP server and temporary collections. It verifies execution counts and reports median process times for 1, 100 and 500 sequential requests.
