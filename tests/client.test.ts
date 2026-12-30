import type { Hit } from '../src/search/query.ts'
import type { Entry, RequestBody, Row, Info, Result } from '../src/model.ts'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Load the actual TypeScript modules using the same transforms as the browser.
const vite = await createServer({
  server: { middlewareMode: true, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const load = (name: string) => vite.ssrLoadModule('/src/' + name)
const model = await load('model.ts')
const client = await load('api.ts')

test('content type and cURL handle imported body modes, empty fields, and disabled headers', async () => {
  const { contentType, curlCommand } = await load('editor/contentType.ts')
  const request: { method: string; url: string; header: Row[]; body: RequestBody } = {
    method: 'POST',
    url: '{{host}}',
    header: [{ key: 'Ignore', value: 'x', disabled: true }],
    body: { mode: 'graphql' },
  }
  const entry: { request: typeof request; protocolProfileBehavior?: Entry['protocolProfileBehavior'] } =
    { request }
  assert.equal(contentType(entry).auto, 'application/json')
  request.body = { mode: 'raw', raw: 'data' }
  assert.equal(contentType(entry).auto, 'text/plain')
  request.body.options = { raw: { language: 'unknown' } }
  assert.equal(contentType(entry).auto, 'text/plain')
  entry.protocolProfileBehavior = { disabledSystemHeaders: { 'content-type': true } }
  assert.match(curlCommand(entry, {}), /--header 'Content-Type:'/)
  request.header.push({ key: 'Content-Type', value: 'custom' })
  assert.match(curlCommand(entry, { values: [{ key: 'host', value: null }] }), /--url ''/)
  request.body = {
    mode: 'formdata',
    formdata: [
      { type: 'file', key: 'upload' },
      { key: 'skip', disabled: true },
      { key: 'q', value: "it's" },
    ],
  }
  const curl = curlCommand(entry)
  assert.doesNotMatch(curl, /Ignore|upload|skip/)
  assert.ok(curl.includes("--form-string 'q=it'\\''s'"))
  request.body = { mode: 'urlencoded', urlencoded: [{ key: 'q', value: 'raw' }] }
  assert.match(curlCommand(entry), /--data-urlencode 'q=raw'/)
})
test('draft equality handles absent optional fields and legacy row encodings without mutation', async () => {
  const { sameEntry } = await load('workspace/drafts.ts')
  const entry = { values: 'legacy' }
  assert.ok(sameEntry(entry, entry))
  assert.ok(sameEntry(entry, { ...entry }))
  assert.ok(!sameEntry(entry, { values: [] }))
  assert.equal(model.displaySize(1024 * 1024), '1.00 MiB')
  assert.equal(
    model.urlWithParams('https://a/#place#anchor', [
      { key: '', value: '0' },
      { key: '', value: '' },
    ]),
    'https://a/?=0#place#anchor',
  )
})
test('response paths quote special keys, skip inherited fields and preserve pretty printed line numbers', async () => {
  const { fields, pathName, sourceName, describeConditions, serialize } =
    await load('capture/captureFields.ts')
  const body = Object.assign(Object.create({ hidden: 1 }), { 'key.name': [{}, null, 2] })
  assert.deepEqual(
    [...fields(body)].map((f) => [sourceName(f.source), f.line]),
    [
      ['JSON body', 1],
      ['["key.name"]', 2],
      ['["key.name"][0]', 3],
      ['["key.name"][2]', 5],
    ],
  )
  assert.equal(pathName(['items', 2, 'name'], 1), 'items[*].name')
  assert.equal(sourceName({ kind: 'header', header: 'Set-Cookie', index: 1 }), 'Set-Cookie [1]')
  assert.equal(sourceName({ kind: 'body' }), 'Response body')
  const match = {
    mode: 'any',
    conditions: [
      { path: [], op: 'exists' },
      { path: ['x'], op: 'missing' },
    ],
  }
  assert.equal(describeConditions({ kind: 'json', match }), 'Value exists or x is missing')
  assert.equal(serialize({ x: true }), '{"x":true}')
})
test('tab grouping disambiguates repeated folders, preserves order, and detaches the last tab', async () => {
  const { groupRequests, groupDefaults, visibleTabs, moveTab, palette } = await load('tabs/tabGroups.ts')
  const roots = ['a', 'b'].map((id) => ({
    id,
    name: id,
    item: [{ id: id + 'sub', name: 'Orders', item: [{ id: id + 'req', request: {} }] }],
  }))
  const state = { pinned: [], tabs: ['areq', 'breq'] }
  const groups = groupRequests(state, model.flatten(roots), 'folder', []).tabs
  assert.deepEqual(
    groups.map((g: { name: string }) => g.name),
    ['a / Orders', 'b / Orders'],
  )
  const isolated = groupRequests(
    state,
    model.flatten(roots).filter((i: Info) => i.node.request),
    'folder',
    [],
  )
  assert.equal(isolated.tabs[0].color, palette[0])
  assert.equal(groupDefaults([{ name: 'Group 2', color: 'Blue' }]).name, 'Group 3')
  assert.equal(
    groupDefaults(palette.map((color: string, i: number) => ({ name: 'Group ' + (i + 1), color })))
      .color,
    palette[0],
  )
  const first = { ...groups[0], collapsed: false }
  const items = [first, 'breq']
  const [head, tab, b] = visibleTabs(items)
  assert.equal(moveTab(items, head, tab, true, false), items)
  assert.equal(moveTab(items, tab, tab, false, false), items)
  assert.deepEqual(moveTab(items, tab, head, false, false), ['areq', 'breq'])
  assert.deepEqual(moveTab(items, b, tab, false, true)[0].tabs, ['breq', 'areq'])
})
test('tab drop edges stay outside groups and a held center joins the target group', async () => {
  const { tabDrop, groupDelay } = await load('tabs/tabDrag.ts')
  const group = { tabs: ['a', 'b'], collapsed: false }
  const slots = [{ id: 'x' }, { id: 'g', group, header: true }, { id: 'a', group }, { id: 'b', group }]
  const drag = {
    x: 0,
    from: 0,
    last: 0,
    row: { left: 0, right: 600 },
    scroll: 0,
    rects: slots.map((_, i) => ({ left: i * 100, right: i * 100 + 100, width: 100 })),
  }
  function drop(x: number, now = 0) {
    drag.x = x
    return tabDrop(drag, slots, 0, now, false)
  }
  assert.equal(drop(103).marker, 1)
  assert.equal(drop(396).after, true)
  assert.equal(drop(500).target, 3)
  assert.equal(drop(245).pending, true)
  assert.equal(drop(245, groupDelay).mode, 'join')
  drag.from = drag.last = 3
  assert.equal(drop(250).mode, 'within')
  drag.from = drag.last = 0
  group.collapsed = true
  assert.equal(drop(197).marker, 1)
})
test('tree moves reject self, ancestor, stale, and invalid root drops without mutating the tree', async () => {
  const { moveTreeItem } = await load('workspace/treeDrag.ts')
  const tree = [{ id: 'root', item: [{ id: 'folder', item: [{ id: 'child', request: {} }] }] }]
  const before = structuredClone(tree)
  for (const [source, target, position] of [
    ['root', 'folder', 'inside'],
    ['child', 'child', 'before'],
    ['unknown', 'child', 'after'],
    ['folder', 'unknown', 'inside'],
    ['root', undefined, 'root'],
    ['child', undefined, 'root'],
    ['child', 'root', 'before'],
    ['folder', 'root', 'inside'],
  ]) {
    assert.equal(moveTreeItem(tree, { source, target, position }), undefined)
  }
  assert.deepEqual(tree, before)
  assert.deepEqual(moveTreeItem(tree, { source: 'folder', position: 'root' }), [])
  assert.equal(tree[1].id, 'folder')
})
test('undo restores discarded members to existing and missing groups, clearing a dirty preview', async () => {
  const { restoredTabs } = await load('workspace/changeHistory.tsx')
  const ws = { collections: ['a', 'b', 'c', 'd'].map((id) => ({ id })), environments: [] }
  const group = (id: string, ...tabs: string[]) => ({ id, tabs, collapsed: false })
  const current = {
    ws,
    active: 'd',
    drafts: {},
    tabs: { tabs: [group('g', 'a'), 'd'], previewIds: ['d'], pinned: [] },
  }
  const previous = {
    ...current,
    drafts: { d: {} },
    tabs: { tabs: [group('g', 'b', 'a'), 'd'], pinned: [group('h', 'c')] },
  }
  const next = restoredTabs(current, previous, { discarded: ['b', 'c'] })
  assert.deepEqual(next.tabs.tabs[0].tabs, ['b', 'a'])
  assert.equal(next.tabs.previewIds, undefined)
  assert.deepEqual(next.tabs.pinned, previous.tabs.pinned)
  assert.deepEqual(restoredTabs(previous, previous, {}).tabs.pinned, previous.tabs.pinned)
})
test('the streaming client reports interrupted runs and truncated binary responses', async (t) => {
  const signal = new AbortController().signal
  const fetch = t.mock.method(globalThis, 'fetch', () =>
    Promise.resolve(new Response('{}', { status: 500, statusText: 'Failed' })),
  )
  await assert.rejects(client.api('load'), /Failed/)
  fetch.mock.mockImplementation(() => Promise.resolve(new Response('')))
  await assert.rejects(
    client.run({}, signal, () => {}),
    /ended unexpectedly/,
  )
  fetch.mock.mockImplementation(() => Promise.resolve(new Response('{"error":"halted"}\n')))
  await assert.rejects(
    client.run({}, signal, () => {}),
    /halted/,
  )
  const meta = JSON.stringify({ result: { bytes: 2 } })
  fetch.mock.mockImplementation(() =>
    Promise.resolve(
      new Response(meta + '1', { headers: { 'X-Postie-Metadata-Length': String(meta.length) } }),
    ),
  )
  await assert.rejects(
    client.run({ download: true }, signal, () => {}),
    /Incomplete/,
  )
})
test('browser download releases the temporary URL after the save dialog opens', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  const anchor = { href: '', download: '', click: t.mock.fn() }
  Object.defineProperty(globalThis, 'document', {
    value: { createElement: () => anchor },
    configurable: true,
  })
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'document')
  })
  client.download('one.txt', 'ok')
  assert.equal(anchor.download, 'one.txt')
  assert.equal(anchor.click.mock.callCount(), 1)
  t.mock.timers.tick(60000)
  assert.deepEqual(revoke.mock.calls[0].arguments, [anchor.href])
})

test('runner files preserve CSV text and JSON types, including multiline values', async () => {
  const { parseRunData } = await load('runner/runData.ts')
  const csv = ' id ,name,note,optional\n007,"Smith, ""Jo""","first\nsecond",\n'
  assert.deepEqual(await parseRunData('rows.csv', csv), [
    { id: '007', name: 'Smith, "Jo"', note: 'first\nsecond', optional: '' },
  ])
  const rows = [{ id: 7, enabled: false, list: [null, ''], info: { name: 'Jo' } }]
  assert.deepEqual(await parseRunData('rows.JSON', '\uFEFF' + JSON.stringify(rows)), rows)
  for (const invalid of ['[]', '[null]', '[[]]', '[1]', '[{},false]'])
    await assert.rejects(parseRunData('rows.json', invalid), /array of objects/)
})

test('runner statistics keep only aggregates and compute P95 by nearest rank', async () => {
  const { summarize } = await load('runner/metrics.ts')
  const results: Array<
    Partial<Omit<Result, 'tests'>> & { tests: { passed: boolean; error?: string }[] }
  > = Array.from({ length: 20 }, (_, i) => ({
    id: 'product',
    ms: i + 1,
    iteration: i + 1,
    tests: [{ passed: true }],
    body: 'private',
    url: 'private',
    logs: ['private'],
  }))
  results[4].tests.push({ passed: false, error: 'private' })
  results.push({ id: 'skipped', skipped: true, ms: 3000, iteration: 20, tests: [] })
  const run = summarize(results, 1, 10.3, 'Complete')
  assert.equal(run.state, 'Failed')
  assert.deepEqual(run.total, {
    count: 20,
    failures: 1,
    average: 11,
    p95: 19,
    failureRate: 5,
    tests: 21,
    passed: 20,
  })
  assert.deepEqual(run.requests, { product: run.total })
  assert.doesNotMatch(JSON.stringify(run), /private/)
  assert.equal(summarize([], 2, 0, 'Stopped').total.average, null)
  const failed = summarize([{ id: 'x', error: 'problem', tests: [] }], 2, 0, 'Error')
  assert.equal(failed.total.failureRate, 100)
  assert.equal(failed.total.p95, null)
})

test('saved run layouts reuse live requests, handle missing folders and append new endpoints', async () => {
  const { layoutOf, restoreLayout } = await load('runner/profiles.ts')
  const first = { id: 'a', name: 'renamed', request: { url: 'current' } }
  const added = { id: 'more', item: [{ id: 'new' }] }
  const original = { id: 'root', item: [added, first, { id: 'group', item: [{ id: 'b' }] }] }
  assert.equal(restoreLayout(original, layoutOf(original.item)), undefined)
  const restored = restoreLayout(original, [
    { folder: 'gone', items: ['gone', 'b'] },
    { folder: 'group', items: ['a'] },
  ])
  assert.deepEqual(layoutOf(restored.item), [
    'b',
    { folder: 'group', items: ['a'] },
    { folder: 'more', items: ['new'] },
  ])
  assert.equal(restored.item[1].item[0], first)
  assert.equal(original.item[1], first)
})

test('run comparisons use stable IDs, preserve draft contents and ignore incidental position shifts', async () => {
  const { changes, resolveVersions } = await load('runner/changes.ts')
  const item = (id: string, parent = 'root') => ({ id, parent, kind: 'Request', name: id, fields: {} })
  const a = { ...item('a'), method: 'GET', fields: { Body: 'abc', Headers: 'def' } }
  const tree = [{ ...item('root', ''), kind: 'Collection' }, a, item('b'), item('c'), item('removed')]
  const next = [tree[0], item('added'), a, tree[3], tree[2]]
  assert.deepEqual(
    changes(tree, next).map((c: import('../src/runner/changes.ts').Change) => [c.item.id, c.fields]),
    [
      ['added', ['Added']],
      ['c', ['Reordered']],
      ['b', ['Reordered']],
      ['removed', ['Removed']],
    ],
  )
  const updated = {
    ...a,
    parent: 'b',
    name: 'Updated',
    method: 'POST',
    fields: { Body: 'xyz', URL: 'new' },
  }
  const [change, folder] = changes(tree, [
    tree[0],
    { ...tree[2], kind: 'Folder' },
    updated,
    ...tree.slice(3),
  ])
  assert.deepEqual(change.fields, ['Type'])
  assert.deepEqual(folder.fields, ['Renamed', 'Moved', 'Method', 'Body', 'Headers', 'URL'])
  assert.match(folder.before, /GET  root \/ a/)
  assert.match(folder.after, /POST  root \/ b \/ Updated/)
  const runs = resolveVersions([
    { version: 'a', tree },
    { version: 'b', tree: next },
    { version: 'a' },
    {},
  ])
  assert.equal(runs[2].tree, tree)
  assert.equal(runs[3].tree, undefined)
  const root = { id: 'root', item: [a, { id: 'empty', item: [] }] }
  assert.deepEqual(model.selected(root, null, { a: updated }).item, [updated, root.item[1]])
  assert.deepEqual(model.selected(root, new Set(['a']), { a: updated }).item, [updated])
})

test('trend scales preserve zero, missing measurements, fractional rates and even medians', async () => {
  const { historyRows, series, format } = await load('runner/trends.ts')
  const rows = historyRows(
    [40, 0, null, 90, 100].map((average, i) => ({
      start: i,
      requests: {},
      total: { average, failureRate: 0.3 },
      duration: 100 + i,
    })),
    '',
  )
  const line = series(rows, 'average')
  assert.equal(line.low, 0)
  assert.equal(line.high, 100)
  assert.equal(line.median, 65)
  assert.equal(line.line, 'M100 60L75 100M25 10L0 0')
  assert.equal(line.area.split('Z').length, 3)
  const rate = series(rows, 'failureRate')
  assert.equal(rate.max, 0.4)
  assert.equal(format(rate.max / 4, 'failureRate'), '0.1%')
  const single = series(rows.slice(0, 1), 'average')
  assert.equal(single.x(0), 50)
  assert.equal(single.median, 40)
  assert.equal(series(rows, 'p95').median, null)
  assert.equal(series([{ failureRate: 99 }], 'failureRate').max, 100)
})

test('workspace search ranks titles, combines fields, treats URLs and punctuation literally, and filters by source', async () => {
  const { workspaceDocuments } = await load('search/documents.ts')
  const { search } = await load('search/query.ts')
  const request: { method: string; url: string; header: Row[]; body: RequestBody } = {
    method: 'POST',
    url: 'https://test.local/v1/items?q=a.b',
    header: [{ key: 'Accept', value: 'application/json' }],
    body: { mode: 'formdata', formdata: [{ key: 'title', value: 'Summer sale' }] },
  }
  const ws = {
    workspaceName: 'Store team',
    collections: [
      {
        id: 'root',
        name: 'Store',
        item: [
          { id: 'prefix', name: 'Update stock', request },
          { id: 'exact', name: 'Update', request },
        ],
      },
    ],
    environments: [],
  }
  const library = workspaceDocuments(ws, {
    tabs: { pinned: [{ name: 'Fulfilment', tabs: ['exact'] }], tabs: ['prefix'] },
  })
  const find = (query: string, sources: string[] = []) =>
    search([library], query, sources).groups.flatMap(([, hits]: [string, Hit[]]) => hits)
  assert.deepEqual(
    find('Update', ['Requests']).map((hit: { title: string }) => hit.title),
    ['Update', 'Update stock'],
  )
  assert.equal(find('workspace:"Store team" in:tab is:pinned fulfilment')[0].title, 'Update')
  assert.equal(find('is:grouped method:get').length, 0)
  assert.equal(find('https://test.local/v1/items?q=a.b', ['Requests']).length, 2)
  assert.equal(find('https://test.local/v1/items?q=axb').length, 0)
  assert.equal(find('in:requests "Summer sale" store accept')[0].destination.tab, 'Body')
  assert.equal(find('store "sale Summer"').length, 0)
  assert.equal(find('in:requests in:tabs update', ['Collections']).length, 0)
})

test('search omits credentials and redacts marked variables echoed in free text', async () => {
  const { workspaceDocuments } = await load('search/documents.ts')
  const { search } = await load('search/query.ts')
  const request = {
    method: 'POST',
    url: 'https://user:privateHttp@test.local/path?api_key=privateQuery',
    header: [
      { key: 'Authorization', value: 'privateHeader' },
      { key: 'Cookie', value: 'privateCookie' },
    ],
    auth: { type: 'bearer', bearer: [{ key: 'token', value: 'privateAuth' }] },
    body: { mode: 'raw', raw: '{"password":"privateBody","color":"blue"}' },
  }
  const ws = {
    workspaceName: 'Local',
    collections: [{ id: 'r', name: 'Request', request }],
    environments: [
      {
        id: 'env',
        name: 'Test',
        values: [
          { key: 'access', type: 'secret', value: 'privateMarked' },
          { key: 'pin', secret: true, value: 'privatePin' },
          { key: 'region', value: 'Baltimore' },
        ],
      },
    ],
  }
  const library = workspaceDocuments(ws, {
    history: [
      {
        method: 'POST',
        url: 'https://test.local/privateMarked',
        logs: ['success privatePin, Bearer privateBearer'],
        snapshot: ws.collections[0],
        name: 'Request',
      },
    ],
  })
  const find = (text: string) => search([library], text, [])
  assert.equal(find('private').total, 0)
  assert.equal(find('access').total, 1)
  assert.equal(find('Baltimore').total, 1)
  assert.match(find('blue').groups[0][1][0].detail, /\[redacted\]/)
  assert.doesNotMatch(find('success').groups[0][1][0].detail, /private/)
})

test('missing response status and URL still leave errors searchable', async () => {
  const { workspaceDocuments } = await load('search/documents.ts')
  const { search } = await load('search/query.ts')
  const entry = {
    id: 'r',
    name: 'Unsent request',
    description: { content: 'Important checkout flow' },
    request: { method: 'GET', url: '{{host}}', header: [] },
  }
  const error = {
    id: 'r',
    name: entry.name,
    method: 'GET',
    error: 'before script failed',
    tests: [],
    logs: [],
    headers: [],
  }
  const library = workspaceDocuments(
    { workspaceName: 'Local', collections: [entry], environments: [] },
    { history: [{ ...error, snapshot: entry }], results: { r: error } },
  )
  const results = search([library], 'status:error "before script failed"', [])
  assert.equal(results.total, 3)
  assert.equal(results.bySource.get('Responses')[0].destination.tab, 'Test Results')
  assert.equal(search([library], 'checkout', []).total, 1)
})

test('collection diffs mask credentials, format scripts and never display fingerprints or partial text', async () => {
  const { comparisonText } = await load('runner/comparisonText.ts')
  const item = {
    id: 'list',
    name: 'List',
    kind: 'Request',
    method: 'POST',
    parent: '',
    fields: { Body: 'private-fingerprint' },
  }
  const before = { version: 'v1', tree: [item] }
  const after = { version: 'v2', tree: [{ ...item, fields: { Body: 'updated-fingerprint' } }] }
  const source = (qty: number) => ({
    entry: {
      ...item,
      fields: undefined,
      variable: [{ key: 'name', value: 'private-variable' }],
      request: {
        auth: { type: 'basic', basic: 'private-auth' },
        header: [
          { key: 'X-API-Key', value: 'private-header' },
          { key: 'Accept', value: 'application/json' },
        ],
        url: 'https://example.org?token=private-url',
        body: { mode: 'raw', raw: JSON.stringify({ qty, password: 'private-password' }) },
      },
      event: [{ listen: 'test', script: { exec: ['// first', '// second'] } }],
    },
  })
  const sources = { v1: source(1), v2: source(2) }
  const diff = (versions: object) => comparisonText(before, after, 'list', ['Body'], versions)
  const text = diff(sources)
  assert.equal(text.source, true)
  assert.doesNotMatch(text.before + text.after, /private-|fingerprint/)
  assert.match(text.before, /"qty": 1/)
  assert.match(text.after, /"qty": 2/)
  assert.match(text.after, /application\/json/)
  assert.match(text.after, /first\n\s+\/\/ second/)
  for (const fallback of [diff({ v2: sources.v2 }), diff({ v1: source(1), v2: source(1) })]) {
    assert.equal(fallback.source, false)
    assert.match(fallback.after, /Body: \[updated value\]/)
    assert.doesNotMatch(fallback.before + fallback.after, /private-|fingerprint|qty/)
  }
  const added = comparisonText({ tree: [] }, after, 'list', ['Added'], sources)
  assert.equal(added.before, '')
  assert.equal(added.after, text.after)
})

test('cURL accepts quoted headers, escaped data, repeated keys and explicit methods', async () => {
  const { parseCurl } = await load('editor/curl.ts')
  const source = String.raw`curl --location -sS --compressed --request=patch \
    --url="https://api.example.com/products?q=one&q=two#top" \
    -H'Content-Type: application/problem+json; charset=UTF-8' --header "X-Test: a:b" \
    -H 'X-Test: two' --user 'user:p:a' -b 'a=b; c=d' -A 'Postie Test' \
    --data-raw "{\"path\":\"a\\\\b\"}"`
  const entry = parseCurl(source.replaceAll('\n', '\r\n'))
  assert.equal(entry.name, 'products')
  assert.equal(entry.request.method, 'PATCH')
  assert.deepEqual(entry.params, [
    { key: 'q', value: 'one' },
    { key: 'q', value: 'two' },
  ])
  assert.deepEqual(entry.request.header, [
    { key: 'Content-Type', value: 'application/problem+json; charset=UTF-8' },
    { key: 'X-Test', value: 'a:b' },
    { key: 'X-Test', value: 'two' },
    { key: 'Cookie', value: 'a=b; c=d' },
    { key: 'User-Agent', value: 'Postie Test' },
  ])
  assert.equal(entry.request.auth.basic[1].value, 'p:a')
  assert.equal(entry.request.body.options.raw.language, 'json')
  assert.equal(entry.request.body.raw, JSON.stringify({ path: 'a\\b' }))
})

test('cURL imports Postie snippets without expanding variables or interpreting quoted text', async () => {
  const { parseCurl } = await load('editor/curl.ts')
  const { curlCommand } = await load('editor/contentType.ts')
  const raw = "O'Neil\n$HOME $(whoami) ; | &&"
  const request = { method: 'GET', url: '{{host}}', header: [], body: { mode: 'raw', raw } }
  const entry = parseCurl(
    curlCommand({
      request,
      protocolProfileBehavior: {
        disableBodyPruning: true,
        disabledSystemHeaders: { 'content-type': true },
      },
    }),
  )
  assert.equal(entry.request.url, '{{host}}')
  assert.equal(entry.request.body.raw, raw)
  assert.equal(entry.protocolProfileBehavior.disableBodyPruning, true)
  assert.equal(entry.protocolProfileBehavior.disabledSystemHeaders['content-type'], true)
  for (const mode of ['formdata', 'urlencoded']) {
    const fields = [{ key: 'name', value: "@O'Neil=a b", type: 'text' }]
    const body = { mode, [mode]: fields }
    const imported = parseCurl(curlCommand({ request: { ...request, method: 'POST', body } }))
    assert.deepEqual(imported.request.body, body)
  }
})

test('cURL infers methods and keeps GET data in the query', async () => {
  const { parseCurl } = await load('editor/curl.ts')
  const read = (flags: string) => parseCurl('curl https://api.example.com/ ' + flags).request
  assert.equal(read('-I').method, 'HEAD')
  assert.equal(read('-d a=b -dc=d').body.raw, 'a=b&c=d')
  assert.equal(read('-d a=b').header[0].value, 'application/x-www-form-urlencoded')
  assert.equal(read('--data-raw @literal').body.raw, '@literal')
  assert.equal(read('--json "{}"').header[0].value, 'application/json')
  assert.equal(read('--json "{}"').method, 'POST')
  assert.deepEqual(read('--json "{}" -H "accept: */*"').header, [{ key: 'accept', value: '*/*' }])
  assert.equal(read(String.raw`-d "a\nb"`).body.raw, 'a\\nb')
  assert.equal(parseCurl('curl https://user:pass@a.test/?token=private').name, 'a.test')
  assert.equal(
    read('-XPUT -H "Content-Type: application/xml" -d "<a/>"').body.options.raw.language,
    'xml',
  )
  assert.equal(read('-G -d q=test').url, 'https://api.example.com/?q=test')
  const search = parseCurl("curl -G 'https://a.test/?page=1#top' --data-urlencode 'q=a & b'")
  assert.equal(search.request.url, 'https://a.test/?page=1&q=a%20%26%20b#top')
  assert.equal(search.request.method, 'GET')
  assert.equal(search.request.body, undefined)
})

test('cURL rejects incomplete, ambiguous and file-based requests', async () => {
  const { isCurl, parseCurl } = await load('editor/curl.ts')
  assert.ok(!isCurl('curling'))
  assert.ok(isCurl('  curl.exe https://example.test'))
  assert.throws(() => parseCurl('https://a.test'), /cURL/)
  assert.throws(() => parseCurl('curl -X POST'), /URL/)
  for (const flags of [
    '\\',
    '"unclosed',
    '-X',
    '-X "POST GET"',
    '-H bad',
    '-H @file',
    '-b cookies.txt',
    '-F missing',
    '-F image=@file',
    '--data @file',
    '--form a=b -d x',
    '-d x --data-urlencode a=b',
    '--get -F a=b',
    '--config file',
    'https://b.test',
    '| sh',
    '$(whoami)',
  ])
    assert.throws(() => parseCurl('curl https://a.test ' + flags), /cURL/, flags)
})
