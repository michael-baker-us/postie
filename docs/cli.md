# Postie CLI

Use the same YAML collections, saved configurations, scripts, and reports as the Postie app. The CLI runs your requests directly. Only the built-in sample API needs a running Postie server.

## Get started

From a checkout with Node.js 22.13 or newer, run `npm ci` and `npm run build`. Use the local executable with `npx --offline postie`.

```sh
npx --offline postie list
npx --offline postie validate
npx --offline postie --help
```

To install a standalone command, run `npm pack` in the checkout and install the resulting archive with `npm install --global ./postie-0.1.0.tgz`. Use the filename printed by npm. For a project-local install, use `npm install --save-dev ./postie-0.1.0.tgz` and run `npx postie` in that project. The archive includes the app, CLI, and request worker. Your local workspace stays out of the package.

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

`postie start` serves the app on loopback and initializes the workspace like `npm start`. Set `PORT` to change the default 3210. For any command, `--workspace <directory>` takes precedence over `POSTIE_HOME`. Otherwise Postie uses the current directory if it contains `collections/`, or `./workspace`. To target another saved workspace, pass its directory, for example `--workspace workspace/workspaces/payments`.

`postie validate` checks saved YAML, entry IDs and names, request methods and URLs, environment lists, and saved configuration references without running scripts or sending requests. It does not check whether a URL resolves or credentials work. With a Git checkout, supply any untracked environments the configuration references.

## Run a saved configuration

In **Runner**, save your selection, custom order, environment, iterations, delay, stop behavior, and detail retention rules. Commit the collection and the corresponding `runs/*.run.yaml` file. The CLI preserves parent scripts and authorization. It excludes newly added requests and reports missing selected requests before sending. Only run collections and scripts you trust.

```sh
postie run --config "Nightly Regression" --data users.csv --record
postie run --config "Nightly Regression" --data users.csv --compare --record
```

- **Iteration data** comes from a CSV with a header or a JSON array of objects. Supply `--data` each time a configuration references a file. The saved filename is a reminder. Postie never opens a path taken from the configuration. Reattaching the same filename keeps the saved iteration count. A new file defaults to one iteration per row. Use `-n` to override the count.
- **History** stays off unless you pass `--record`. It saves metrics and collection fingerprints in the same local history the app uses. Recording requires the saved environment, data filename, iterations, delay, and stop behavior. Changes to variables, cookies, and request captures last only for the current CLI invocation.
- **Comparison** uses the last recorded run before recording the current one. It shows changes in average time, p95, failures, and collection fields where fingerprints are available. A first run has no baseline.

## CI and reports

```sh
npx --offline postie validate
npx --offline postie run --config "Regression Tests" --max-p95 500 --max-average 250 \
  --report html,json,junit --report-dir artifacts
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

Timing limits use milliseconds and fail when no response timings are available. Use `postie --help` for all options. [Newman and standalone exports](guide.md#run-saved-collections-with-newman) remain available from the checkout.
