const examples = `Examples
  postie run "Storefront API" --folder Products -e Development
  postie run ./collection.json -e ./local.json --env-var region=eu
  postie run --config "Nightly" --data users.csv --compare --record
  postie run store -e Development --report html,json,junit --max-p95 500`

const topics = {
  list: 'postie list [--json] [--workspace <dir>]\n\nShow collections, folders, requests, environments and saved runs with IDs.',
  validate:
    'postie validate [--json] [--workspace <dir>]\n\nCheck local files and saved configuration references without sending requests.',
  start:
    'postie start [--workspace <dir>]\n\nServe the local app and sample API on loopback. PORT defaults to 3210.',
  newman:
    'postie newman run <file or URL> [Newman flags]\npostie newman saved <name or ID> [Newman flags]\n\nRun the optional Newman CLI, including its reporters, TLS, upload and file options.\nUse postie newman run --help for the full list. POSTIE_HOME selects the saved workspace.',
}
export function help(topic?: string) {
  if (topic && Object.hasOwn(topics, topic)) return topics[topic as keyof typeof topics]
  const shared = `Selection and variables
  -w, --workspace DIR       Workspace directory (or POSTIE_HOME)
  -e, --environment NAME    Saved name, ID or environment JSON file
  -g, --globals FILE        Globals JSON file
      --env-var KEY=VALUE   Override an environment variable, repeatable
      --global-var KEY=VAL  Override a global variable, repeatable
      --cookie-jar FILE     Start with a saved cookie jar

Execution
      --timeout MS          Whole run limit (default 1800000)
      --timeout-request MS  Request limit (default 30000)
      --timeout-script MS   Script limit (default 5000)
      --ignore-redirects    Keep the initial redirect response
      --max-p95 MS          Fail above this p95 response time
      --max-average MS      Fail above this mean response time
  -x, --suppress-exit-code  Return success for completed runs with failures

Output
  -r, --report FORMATS      html,json,junit,cli (comma-separated)
      --reporter-json-export FILE   Override JSON path (also html or junit)
      --report-dir DIR      Default ./postie-reports
      --export-environment FILE   Write final variables as JSON
      --export-globals FILE       Write final globals as JSON
      --export-cookie-jar FILE    Write final cookies as JSON
      --export-collection FILE    Write collection with final variable values
      --verbose             Show assertions, script logs and response sizes
      --summary             Hide individual successes
      --json                Machine-readable results on stdout
      --silent              No terminal output
      --color MODE          auto, on or off (respects NO_COLOR in auto)
      --disable-unicode     ASCII formatting

Exit codes   0 success   1 failed run   2 input or setup error   130 interrupt`
  if (topic === 'send') return 'postie send <request> [--collection NAME] [options]\n\n' + shared
  if (topic === 'run')
    return `postie run <collection name, ID or JSON file> [options]
postie run --config <name or ID> [options]

${examples}

Collection runs
      --dry-run             Preview ordered requests without sending anything
      --folder NAME         Folder name or ID, repeat for multiple folders
  -n, --iterations COUNT    Number of iterations (1–1000)
  -d, --data FILE           CSV or JSON array of iteration rows
      --delay MS            Delay between requests
      --stop, --bail        Stop on the first failure
      --compare             Compare against the last recorded configuration run
      --record              Record this configuration run in local history

${shared}

Newman aliases   --iteration-count, --iteration-data, --delay-request, --reporters
For exact Newman behavior, use postie newman run --help.`
  if (topic) throw Error('Unknown command "' + topic + '". See postie --help.')
  return `Postie  /  local HTTP client

  postie list                       Browse saved requests, environments and runs
  postie validate                   Check the workspace without sending requests
  postie send <request>             Send one request and print the response
  postie run <collection>           Run a collection, folder or local v2 JSON file
  postie run --config <name>        Run a saved configuration
  postie start                      Start the local app
  postie newman run <file or URL>   Use Newman directly with its own flags

${examples}

Select by name or ID. Use --workspace DIR or POSTIE_HOME to change workspaces.
Use postie <command> --help for options, or postie --version for the version.`
}
