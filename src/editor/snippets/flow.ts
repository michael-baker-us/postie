// Keep each inserted script standalone so saved requests also run in Newman.
function repeat(condition: string, reason: string, delay: string) {
  return `// Use one repeat rule per request. Only retry safe reads.
{
  const limit = 3; // additional attempts
  const key = "repeat:" + pm.info.requestId + ":" + pm.info.iteration;
  const attempt = Number(pm.variables.get(key) || 0);
  const repeat = ["GET", "HEAD"].includes(pm.request.method) &&
    (${condition});
  if (repeat) {
    const after = pm.response.headers.get("Retry-After");
    const wait = !after ? ${delay}
      : /^\\d+$/.test(after) ? Number(after) * 1000
      : Math.max(0, Date.parse(after) - Date.now());
    if (attempt < limit && wait >= 0 && wait <= 3000) {
      pm.variables.set(key, attempt + 1);
      console.log("Retry", attempt + 1, "after", wait, "ms");
      pm.execution.setNextRequest(pm.info.requestId);
      setTimeout(() => {}, wait);
    } else {
      pm.test("${reason}", () => {
        pm.expect.fail(attempt >= limit ? "Retry limit reached" : "Retry-After exceeds the wait budget");
      });
      pm.execution.setNextRequest(null);
    }
  } else {
    pm.variables.unset(key);
  }
}`
}

export const flow = {
  'Retry transient HTTP errors': repeat(
    '[408, 429, 500, 502, 503, 504].includes(pm.response.code)',
    'Transient HTTP error resolved',
    '250 * 2 ** attempt',
  ),
  'Poll while HTTP status is 202': repeat(
    'pm.response.code === 202',
    'Request finished processing',
    '500',
  ),
  'Poll until a JSON condition matches': repeat(
    'pm.request.method === "GET" && pm.response.code === 200 && pm.response.json().status !== "ready"',
    'JSON status became ready',
    '500',
  ),
  'Stop iteration on HTTP error': `if (pm.response.code >= 400) pm.execution.setNextRequest(null);`,
  'Branch to another request': `// Set nextRequest to the name or ID of a later request selected in the runner.
{
  const key = "branched:" + pm.info.requestId + ":" + pm.info.iteration;
  const next = pm.variables.get("nextRequest");
  if (pm.response.code === 201 && next && !pm.variables.has(key)) {
    pm.variables.set(key, true);
    pm.execution.setNextRequest(next);
  }
}`,
  'Follow paginated JSON results': `// Use ?cursor={{cursor}} with an initially empty cursor variable.
{
  const key = "pages:" + pm.info.requestId + ":" + pm.info.iteration;
  const page = Number(pm.variables.get(key) || 1);
  const next = pm.request.method === "GET" && pm.response.code === 200
    ? pm.response.json().nextCursor : null;
  if (next != null && next !== "" && page < 10 && String(next) !== pm.variables.get("cursor")) {
    pm.variables.set("cursor", String(next));
    pm.variables.set(key, page + 1);
    pm.execution.setNextRequest(pm.info.requestId);
  } else {
    pm.test("Reached last page", () => pm.expect(next == null || next === "").to.be.true);
    pm.variables.unset(key);
    pm.variables.unset("cursor");
  }
}`,
}
