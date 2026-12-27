function header(key: string, value: string) {
  return `pm.request.headers.upsert({ key: "${key}", value: ${value} });`
}

function payload(type: string, value: string) {
  return `// Set Body → raw to {{payload}} without quotes.
pm.variables.set("payload", ${value});
${header('Content-Type', JSON.stringify(type))}`
}

export const preRequest = {
  'Variables & data': {
    'Set timestamp': 'pm.environment.set("timestamp", Date.now());',
    'Generate UUID': 'pm.environment.set("uuid", pm.variables.replaceIn("{{$guid}}"));',
    'Set an ISO date range': `{
  const end = new Date();
  pm.variables.set("end", end.toISOString());
  pm.variables.set("start", new Date(end.getTime() - 86400000).toISOString());
}`,
    'Generate a test email':
      'pm.variables.set("email", pm.variables.replaceIn("{{$randomExampleEmail}}"));',
    'Read a runner data column': `// Use {{productId}} in the URL with a CSV or JSON data file.
if (pm.iterationData.has("id")) {
  pm.variables.set("productId", pm.iterationData.get("id"));
}`,
    'Set a default variable': `if (!pm.variables.has("page")) pm.variables.set("page", "1");`,
  },
  'Headers & query': {
    'Add request ID header': header('X-Request-ID', 'pm.variables.replaceIn("{{$guid}}")'),
    'Use a bearer token': `if (pm.variables.get("token")) {
  ${header('Authorization', '"Bearer " + pm.variables.get("token")')}
}`,
    'Accept multiple content types': header(
      'Accept',
      '"application/json, application/xml;q=0.9, text/csv;q=0.8"',
    ),
    'Set a query parameter': `pm.request.url.query.upsert({ key: "page", value: String(pm.variables.get("page") || 1) });`,
    'Send a saved ETag': `if (pm.variables.has("etag")) {
  ${header('If-None-Match', 'pm.variables.get("etag")')}
}`,
  },
  'Raw body · use {{payload}}': {
    'Build a JSON body': payload(
      'application/json',
      `JSON.stringify({
  name: pm.variables.get("name") ?? "Canvas Pouch",
  price: 24.99
})`,
    ),
    'Build a CSV body': payload(
      'text/csv',
      `[
  "id,name",
  '1,"' + String(pm.variables.get("name") ?? "Canvas Pouch").replace(/"/g, '""') + '"'
].join("\\r\\n")`,
    ),
    'Build an XML body': payload(
      'application/xml',
      `"<product><id>" + pm.variables.replaceIn("{{$guid}}") + "</id></product>"`,
    ),
    'Build a URL-encoded form': payload(
      'application/x-www-form-urlencoded',
      `"name=" + encodeURIComponent(pm.variables.get("name") ?? "Canvas Pouch")`,
    ),
    'Build a GraphQL query': payload(
      'application/json',
      `JSON.stringify({
  query: "query Product($id: ID!) { product(id: $id) { id name } }",
  variables: { id: pm.variables.get("productId") ?? "1" }
})`,
    ),
    'Build a plain text body': payload('text/plain', `"Message " + pm.variables.replaceIn("{{$guid}}")`),
  },
  'Run flow': {
    'Skip if a variable is missing': `// A numeric ID of zero is valid.
if ([undefined, null, ""].includes(pm.variables.get("productId"))) {
  pm.execution.skipRequest();
}`,
    'Skip disabled data rows': `if (String(pm.iterationData.get("enabled")).toLowerCase() === "false") {
  pm.execution.skipRequest();
}`,
    'Wait before sending': `// Keep the delay below Postie's five-second script timeout.
setTimeout(() => {}, 500);`,
  },
}
