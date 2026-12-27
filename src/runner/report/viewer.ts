// Fixed offline controls. Run data stays in escaped document text.
export const viewer = `
const one = selector => document.querySelector(selector)
const entries = [...document.querySelectorAll('.entry')]
const groups = document.querySelectorAll('.iteration')
const filters = document.querySelectorAll('button[data-filter]')
let statusFilter = 'All'
const search = one('#query')
const iteration = one('#iteration')
function filter() {
  const term = search.value.trim().toLowerCase()
  let visible = 0
  for (const entry of entries) {
    entry.hidden = (statusFilter !== 'All' && statusFilter !== entry.dataset.state)
      || (iteration.value !== '' && entry.dataset.iteration !== iteration.value)
      || (term !== '' && !entry.textContent.toLowerCase().includes(term))
    if (!entry.hidden) visible++
  }
  for (const group of groups) group.hidden = !group.querySelector('.entry:not([hidden])')
  one('#count').textContent = visible + ' of ' + entries.length + ' results'
  one('#empty').hidden = visible !== 0 || !entries.length
  resetExpand()
}
function resetExpand() {
  one('#expand').textContent = entries.some(entry => !entry.hidden && !entry.open) ? 'Expand all' : 'Collapse all'
}
for (const button of filters) button.onclick = () => {
  statusFilter = button.dataset.filter
  for (const other of filters) other.setAttribute('aria-pressed', other === button)
  filter()
}
search.oninput = iteration.onchange = filter
one('#expand').onclick = () => {
  const open = one('#expand').textContent === 'Expand all'
  for (const entry of entries) if (!entry.hidden) entry.open = open
}
let scheduled
document.addEventListener('toggle', () => {
  cancelAnimationFrame(scheduled)
  scheduled = requestAnimationFrame(resetExpand)
}, true)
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
