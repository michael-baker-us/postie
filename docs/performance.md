# Large collection tests

Use Node.js 22.13 or newer and Google Chrome. Run `npm ci` first. Each size gets its own temporary workspace and loopback server. The benchmark generates its own requests and removes the temporary directory on completion.

```sh
# Build and test 1,000, 5,000 and 10,000 requests
npm run test:performance

# Test a larger workspace
npm run test:performance -- 20000

# Execute every request with a post-response assertion
npm run test:performance -- 10000 --full

# Also run the whole collection from Chrome with default detail retention
npm run test:performance -- 1000 --browser-run
```

For machine-readable output after building, run `node --experimental-strip-types scripts/performance/index.ts 1000 5000 > results.jsonl`. Each line describes one size. Progress goes to stderr. Sizes can range from 1 to 20,000.

## What the suite checks

- Import a v2 collection with 100 requests per folder. Every fifth request posts JSON. Save one YAML file per request, restart the server, compare the reloaded collection to the import and check the export count.
- Change a header, reject a stale save, check four concurrent reads, then race two writers at the same revision. Exactly one edit must persist.
- Open the production app in Chrome, search, filter, open the last request, edit its URL, undo and redo the edit, scroll the sidebar and runner, and change selections. The suite bounds the number of rendered rows in large collections and checks that the last row remains usable.
- Run three concurrent batches of up to 100 requests each, then a sequential run of up to 1,000 requests. The `--full` flag removes that sample limit. Check response status, execution order, script assertions and the workspace revision after the run.

## Sample results

Single runs on an Apple M3 with 16 GB of RAM, Node.js 22.13.1 and headless Chrome 159 at 1440 × 900. Times are milliseconds. The cold load starts with a new Node process and can still benefit from the filesystem cache. UI timings include browser automation and two animation frames.

| Operation | 1,000 | 5,000 | 10,000 | 20,000 |
| --- | ---: | ---: | ---: | ---: |
| Import | 25 | 85 | 134 | 253 |
| Initial YAML save | 337 | 1,521 | 3,241 | 6,472 |
| Cold load | 188 | 663 | 1,246 | 2,453 |
| Warm load | 36 | 149 | 354 | 663 |
| Save one header edit | 62 | 262 | 537 | 1,148 |
| Export | 55 | 202 | 396 | 806 |
| Four concurrent reads, wall time | 112 | 564 | 1,218 | 2,631 |
| Header search | 117 | 150 | 198 | 267 |
| Sidebar filter matching every request | 34 | 34 | 51 | 50 |
| Runner setup | 60 | 79 | 93 | 113 |
| Deselect and reselect all | 101 | 100 | 117 | 133 |

At 10,000 requests, the same workload on `44d0a32` took 1,125 ms for a warm load, 2,339 ms for a header edit and 711 ms for runner setup. The document with the runner open went from 142,019 elements to 2,749. Cold loads still parse the YAML files. Warm loads still read them to detect edits made outside Postie.

The full 10,000-request scripted run took 99.2 seconds. All 10,000 assertions passed. The runtime reported a median response time of 1 ms and a 95th percentile of 2 ms. These two measurements cover the loopback responses only. Total duration includes execution and script overhead.

A separate run through the Chrome UI completed all 10,000 requests in 83.7 seconds with the default detail settings and no post-response scripts. The browser displayed 100 results at a time. The check verified the pass count and the final request on the last page.

Additional stress checks used 20 collections with nine nested folders and 100 identically named requests per collection. All 64 workspace reads with eight in flight returned the expected revision and request count. Five 4 MiB JSON payloads survived import, save and reload. The server returned all five responses successfully and omitted the oversized bodies from retained run details.

## Interpreting the results

Treat these as observations on one machine. The suite fails on correctness errors and excessive row counts. Timing varies with hardware, disk, competing work and payloads. Compare several runs under similar conditions before drawing conclusions about a regression.

The local server accepts API payloads up to 50 MiB, including the serialized workspace on save. Large bodies can reach that limit with far fewer requests. Folder headings remain in the document, and retained response data still occupies memory even when results are paged. For long runs, choose **Failures and errors** or **None** for request and response details when full payloads are unnecessary.
