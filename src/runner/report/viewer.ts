import { comparison } from './comparison'

// Fixed offline controls. Run data stays in escaped document text.
export const viewer = String.raw`
const one = selector => document.querySelector(selector)
const entries = [...document.querySelectorAll('.entry')]
const groups = document.querySelectorAll('.iteration')
const filters = document.querySelectorAll('button[data-filter]')
const search = one('#query')
const iteration = one('#iteration')
const reset = one('#reset')
const expand = one('#expand')
let statusFilter = 'All'
function filter() {
  const term = search.value.trim().toLowerCase()
  let visible = 0
  for (const entry of entries) {
    const state = entry.dataset.state
    const matches = statusFilter === 'All' || statusFilter === state ||
      (statusFilter === 'issues' && (state === 'Failed' || state === 'Errors'))
    entry.hidden = !matches || (iteration.value !== '' && entry.dataset.iteration !== iteration.value)
      || (term !== '' && !entry.textContent.toLowerCase().includes(term))
    if (!entry.hidden) visible++
  }
  for (const group of groups) group.hidden = !group.querySelector('.entry:not([hidden])')
  one('#count').textContent = visible + ' of ' + entries.length + ' results'
  one('#empty').hidden = visible !== 0 || !entries.length
  reset.hidden = !term && !iteration.value && statusFilter === 'All'
  expand.hidden = !visible
  for (const button of filters) {
    const state = button.dataset.filter
    button.setAttribute('aria-pressed', state === statusFilter ||
      (statusFilter === 'issues' && (state === 'Failed' || state === 'Errors')))
  }
  resetExpand()
}
function resetExpand() {
  expand.textContent = entries.some(entry => !entry.hidden && !entry.open) ? 'Expand all' : 'Collapse all'
}
for (const button of filters) button.onclick = () => {
  statusFilter = button.dataset.filter
  filter()
}
search.oninput = iteration.onchange = filter
function show(state) {
  search.value = iteration.value = ''
  statusFilter = state
  filter()
}
reset.onclick = () => show('All')
expand.onclick = () => {
  const open = expand.textContent === 'Expand all'
  for (const entry of entries) if (!entry.hidden) entry.open = open
}
// Highlight small JSON documents on first inspection, keeping large bodies as text.
function highlight(pre) {
  const raw = pre.textContent
  if (pre.children.length || raw.length > 24000 || !/^[{[]/.test(raw)) return
  try { JSON.parse(raw) } catch { return }
  const output = document.createDocumentFragment()
  let start = 0
  for (const match of raw.matchAll(/"(?:[^"\\]|\\.)*"|-?[\d.eE+-]+|true|false|null/g)) {
    const end = match.index + match[0].length
    const token = document.createElement('span')
    token.className = raw[end] === ':' ? 'json-key' : match[0][0] === '"' ? 'json-string' : 'json-value'
    token.textContent = match[0]
    output.append(raw.slice(start, match.index),token)
    start = end
  }
  output.append(raw.slice(start))
  pre.replaceChildren(output)
}
let scheduled
document.addEventListener('toggle', ({target}) => {
  if (target.matches('.entry[open]')) {
    target.querySelectorAll('.payload pre').forEach(highlight)
    const term = search.value.trim().toLowerCase()
    if (term) for (const detail of target.querySelectorAll('details')) {
      if (detail.textContent.toLowerCase().includes(term)) detail.open = true
    }
  }
  cancelAnimationFrame(scheduled)
  scheduled = requestAnimationFrame(resetExpand)
}, true)

function inspect(entry) {
  entry.open = true
  const summary = entry.querySelector('summary')
  summary.focus({preventScroll:true})
  summary.scrollIntoView({block:'start'})
}
const review = one('#issues')
if (review) review.onclick = () => {
  show('issues')
  for (const entry of entries) if (!entry.hidden) entry.open = true
  inspect(entries.find(entry => !entry.hidden))
}
for (const button of document.querySelectorAll('[data-jump]')) button.onclick = () => {
  const entry = entries[button.dataset.jump]
  if (entry.hidden) show('All')
  inspect(entry)
}

document.addEventListener('click', async event => {
  const button = event.target.closest('.copy')
  if (!button) return
  const value = button.parentElement.querySelector('code,pre')
  const label = button.textContent
  button.disabled = true
  try {
    await navigator.clipboard.writeText(value.textContent)
    button.textContent = 'Copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(value)
    const selection = getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    button.textContent = 'Selected'
    if (document.execCommand('copy')) {
      button.textContent = 'Copied'
      selection.removeAllRanges()
    }
  } finally {
    setTimeout(() => { button.textContent = label; button.disabled = false }, 1600)
  }
})
${comparison}
one('#print').onclick = () => window.print()
let closed
window.onbeforeprint = () => {
  closed = [...document.querySelectorAll('details:not([open])')]
  for (const item of closed) item.open = true
}
window.onafterprint = () => {
  for (const item of closed) item.open = false
}
filter()
`
