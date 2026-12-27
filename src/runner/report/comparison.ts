// Compare only the masked content that made it into the report. Build a single
// dialog on demand so a long run doesn't embed every possible pair of attempts.
export const comparison = `
function element(tag, label) {
  const node = document.createElement(tag)
  if (label !== undefined) node.textContent = label
  return node
}

function differences(before, after) {
  const a = before.querySelector('pre')?.textContent
  const b = after.querySelector('pre')?.textContent
  if (!a || !b) return element('p', 'Both response bodies are needed to compare fields.')
  if (a === b) return element('p', 'The displayed response bodies are identical.')
  const table = element('table')
  const heading = table.insertRow()
  for (const name of ['Changed JSON field', 'Reference', 'Current']) heading.append(element('th', name))
  function visit(left, right, path, depth) {
    if (left === right || table.rows.length > 30) return
    const nested = left && right && typeof left === 'object' && typeof right === 'object'
    if (nested && depth < 30 && Array.isArray(left) === Array.isArray(right)) {
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        const part = Array.isArray(left) ? '[' + key + ']' : '[' + JSON.stringify(key) + ']'
        visit(Object.hasOwn(left,key) ? left[key] : undefined,
              Object.hasOwn(right,key) ? right[key] : undefined, path + part, depth + 1)
        if (table.rows.length > 30) break
      }
    } else {
      const row = table.insertRow()
      for (const value of [path, JSON.stringify(left), JSON.stringify(right)])
        row.insertCell().textContent = value ?? 'Missing'
    }
  }
  try {
    visit(JSON.parse(a), JSON.parse(b), '$', 0)
  } catch {
    return element('p', 'Response bodies differ. Compare the text below.')
  }
  if (table.rows.length === 1) return element('p', 'JSON values match.')
  const n = table.rows.length - 1
  table.createCaption().textContent = n === 30 ? 'Showing the first 30 changes' : n === 1 ? '1 field changed' : n + ' fields changed'
  return table
}

function describe(entry) {
  return '#' + entry.querySelector('.number').textContent + ' · Iteration ' + entry.dataset.iteration +
    ' · ' + entry.querySelector('.badge').textContent + ' · ' + entry.querySelector('.time').textContent
}
function compare(current, attempts) {
  const modal = element('dialog')
  modal.setAttribute('aria-label','Compare responses')
  const bar = element('div')
  const close = element('button', 'Close')
  close.onclick = () => modal.close()
  bar.append(element('h2', current.querySelector('.target strong').textContent), close)
  const pair = element('div')
  pair.className = 'exchange'
  const reference = element('select')
  reference.setAttribute('aria-label','Reference attempt')
  const others = attempts.filter(entry => entry !== current)
  for (const entry of others) reference.add(new Option(describe(entry)))
  const passed = entry => entry.dataset.state === 'Passed' && entry.querySelector('.response pre')
  const prior = attempts.slice(0,attempts.indexOf(current))
  const best = prior.findLast(passed) || others.find(passed) || prior.at(-1) || others[0]
  reference.selectedIndex = others.indexOf(best)
  const original = element('div')
  original.append(element('small','Reference'), reference)
  const selected = element('div')
  selected.append(element('small','Current'),element('b',describe(current)))
  pair.append(original,selected)
  const output = element('div')
  function update() {
    const bodies = element('div')
    bodies.className = 'exchange'
    const before = others[reference.selectedIndex].querySelector('.response').cloneNode(true)
    const after = current.querySelector('.response').cloneNode(true)
    bodies.append(before,after)
    bodies.querySelectorAll('.payload pre').forEach(highlight)
    output.replaceChildren(differences(before,after), bodies)
  }
  reference.onchange = update
  update()
  modal.append(bar,pair,output)
  document.body.append(modal)
  modal.onclose = () => modal.remove()
  modal.showModal()
}

const byRequest = new Map()
for (const entry of entries) {
  if (!entry.querySelector('.response')) continue
  const key = entry.dataset.request
  if (!byRequest.has(key)) byRequest.set(key,[])
  byRequest.get(key).push(entry)
}
for (const attempts of byRequest.values()) {
  if (attempts.length < 2) continue
  for (const entry of attempts) {
    const button = element('button','Compare responses')
    button.onclick = () => compare(entry,attempts)
    entry.querySelector('.endpoint').append(button)
  }
}
`
