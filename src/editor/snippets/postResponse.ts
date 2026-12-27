import { flow } from './flow'

function test(name: string, code: string) {
  return `pm.test("${name}", () => {
  ${code.replaceAll('\n', '\n  ')}
});`
}

const type =
  'const type = (pm.response.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();'
const csv =
  'require("csv-parse/lib/sync")(pm.response.text(), { columns: true, skip_empty_lines: true })'

const xml = `let document;
require("xml2js").parseString(pm.response.text(), (error, result) => {
  pm.expect(error).to.be.null;
  document = result;
});
pm.expect(document).to.be.an("object").and.not.empty;`

export const postResponse = {
  'Status & timing': {
    'Check status 200': test('Status code is 200', 'pm.response.to.have.status(200);'),
    'Check any successful status': test(
      'Status is 2xx',
      'pm.expect(pm.response.code).to.be.within(200, 299);',
    ),
    'Check allowed status codes': test(
      'Created or accepted',
      'pm.expect(pm.response.code).to.be.oneOf([201, 202]);',
    ),
    'Check status from runner data': test(
      'Status matches expectedStatus',
      `pm.expect(pm.response.code).to.equal(Number(pm.iterationData.get("expectedStatus")));`,
    ),
    'Check response time': test(
      'Responds in under 500 ms',
      'pm.expect(pm.response.responseTime).to.be.below(500);',
    ),
    'Check empty response': test(
      'No content',
      'pm.response.to.have.status(204);\npm.expect(pm.response.text()).to.equal("");',
    ),
  },
  'Retries & run flow': flow,
  'Headers & cookies': {
    'Check content type': test(
      'JSON content type',
      `${type}
pm.expect(type).to.match(/^application\\/(?:[\\w.-]+\\+)?json$/);`,
    ),
    'Check multiple content types': test(
      'Supported response format',
      `${type}
pm.expect(type).to.be.oneOf(["application/json", "application/xml", "text/xml", "text/csv", "text/plain", "text/html"]);`,
    ),
    'Validate body by content type': test(
      'Body matches the declared format',
      `${type}
if (type === "application/json" || type.endsWith("+json")) {
  pm.response.json();
} else if (type.endsWith("/xml") || type.endsWith("+xml")) {
  ${xml.replaceAll('\n', '\n  ')}
} else if (type === "text/csv") {
  pm.expect(${csv}).not.to.be.empty;
} else if (type === "text/html" || type === "text/plain") {
  pm.expect(pm.response.text().trim()).not.to.be.empty;
} else {
  pm.expect.fail("Unexpected Content-Type: " + type);
}`,
    ),
    'Check a response header': test(
      'Request ID is present',
      'pm.expect(pm.response.headers.get("X-Request-ID")).to.be.a("string").and.not.empty;',
    ),
    'Check a session cookie': test(
      'Session cookie is present',
      'pm.expect(pm.cookies.has("session")).to.be.true;',
    ),
  },
  'JSON & GraphQL': {
    'Check JSON body': test('Response is JSON', 'pm.response.to.be.json;'),
    'Check a JSON field': test(
      'Product has a name',
      'pm.expect(pm.response.json().name).to.be.a("string").and.not.empty;',
    ),
    'Check a JSON array': test(
      'Every product has an ID',
      `const items = pm.response.json().data;
pm.expect(items).to.be.an("array").and.not.empty;
items.forEach(item => pm.expect(item.id).to.exist);`,
    ),
    'Check JSON schema': test(
      'Product schema',
      `pm.response.to.have.jsonSchema({
  type: "object",
  required: ["id", "name"],
  properties: {
    id: { type: ["integer", "string"] },
    name: { type: "string", minLength: 1 }
  }
});`,
    ),
    'Compare with a saved ID': test(
      'Returned the requested product',
      `const id = pm.variables.get("productId");
pm.expect(id).to.exist;
pm.expect(String(pm.response.json().id)).to.equal(String(id));`,
    ),
    'Check GraphQL errors': test(
      'GraphQL returned data without errors',
      `const result = pm.response.json();
pm.expect(result.errors ?? []).to.be.empty;
pm.expect(result.data).to.exist;`,
    ),
    'Check newline-delimited JSON': test(
      'Each line is a JSON object',
      `const lines = pm.response.text().trim().split(/\\r?\\n/);
lines.forEach(line => pm.expect(JSON.parse(line)).to.be.an("object"));`,
    ),
  },
  'XML, CSV, HTML & text': {
    'Check XML body': test('XML has a root element', xml),
    'Check CSV columns and rows': test(
      'CSV contains product rows',
      `const rows = ${csv};
pm.expect(rows).to.be.an("array").and.not.empty;
rows.forEach(row => pm.expect(row).to.include.keys("id", "name"));`,
    ),
    'Check HTML selector': test(
      'Page has a title',
      `const $ = require("cheerio").load(pm.response.text());
pm.expect($("title").text().trim()).not.to.be.empty;`,
    ),
    'Check plain text': test('Response contains OK', 'pm.expect(pm.response.text()).to.include("OK");'),
    'Check text with a regular expression': test(
      'Body contains a UUID',
      'pm.expect(pm.response.text()).to.match(/\\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\\b/i);',
    ),
  },
  'Pass values to the next request': {
    'Save a JSON ID': `if (pm.response.code >= 200 && pm.response.code < 300) {
  const id = pm.response.json().id;
  if (id != null) pm.collectionVariables.set("productId", String(id));
}`,
    'Save a matching item from an array': `if (pm.response.code === 200) {
  const item = pm.response.json().data.find(row =>
    row.category === "Electronics" && row.price < 100
  );
  if (item?.id != null) pm.collectionVariables.set("productId", String(item.id));
}`,
    'Save a token for this run': `// Use {{token}} in a later request. Keep credentials out of saved files.
if (pm.response.code === 200) {
  const token = pm.response.json().access_token;
  if (token) pm.variables.set("token", token);
}`,
    'Save a Location header': `if (pm.response.code === 201 && pm.response.headers.has("Location")) {
  pm.variables.set("location", pm.response.headers.get("Location"));
}`,
    'Save an ETag': `if (pm.response.code === 200 && pm.response.headers.has("ETag")) {
  pm.collectionVariables.set("etag", pm.response.headers.get("ETag"));
}`,
    'Save the first CSV ID': `if (pm.response.code === 200) {
  const rows = ${csv};
  if (rows[0]?.id) pm.collectionVariables.set("productId", rows[0].id);
}`,
  },
}
