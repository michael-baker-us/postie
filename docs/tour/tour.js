const demos = [
  [
    'split',
    'Split view',
    'Resize the split view',
    'Drag the divider to see the live percentages. Toggle between your custom split and 50/50.',
  ],
  [
    'search',
    'Search',
    'Search a response',
    'Hide the sidebar and find the keyboard in a JSON response.',
  ],
  [
    'snippets',
    'Snippets',
    'Search script snippets',
    'Switch between script phases and search for 429 to find the retry snippet.',
  ],
  [
    'capture',
    'Capture ID',
    'Capture a matching ID',
    'Filter by category and price, preview the match, then check the variable in Development.',
  ],
  [
    'autocomplete',
    'Variables',
    'Reuse a variable',
    'Insert {{productId}} in a URL, send the request and inspect the test results.',
  ],
  [
    'curl',
    'cURL',
    'Copy as cURL',
    'Switch between variable names and resolved values. Review secrets before sharing.',
  ],
  [
    'order',
    'Run order',
    'Reorder a run',
    'Drag Customers above Orders for this run while leaving the collection tree intact.',
  ],
  [
    'save',
    'Saved runs',
    'Save a run configuration',
    'Save the request order, enable local history and an HTML report, then inspect the results.',
  ],
  [
    'reports',
    'Reports',
    'Compare responses',
    'Open a failed shipping check in the offline report. Compare two HTTP 200 responses to find the change from $8 to $12.',
  ],
  [
    'trends',
    'Trends',
    'Investigate a slow run',
    'Select P95, inspect a failed run and open a collection change to see which fields changed.',
  ],
  [
    'themes',
    'Themes',
    'Preview themes',
    'Try GitHub Light, Dracula, Nord and Tokyo Night across the editor.',
  ],
  [
    'body',
    'JSON body',
    'Send a JSON body',
    'Autocomplete {{$uuid}}, send a product and inspect the automatic Content-Type header.',
  ],
  [
    'actions',
    'Undo & pin',
    'Undo, pin and import',
    'Undo and redo a body edit, pin the tab and open the import dialog.',
  ],
  [
    'tabs',
    'Tabs',
    'Organize requests',
    'Cycle through collection views, keep tabs open and group them by collection or folder.',
  ],
  [
    'console',
    'Console',
    'Inspect the console',
    'Review recent requests, then hide the sidebar and navigation rail.',
  ],
  [
    'workspace',
    'Workspace',
    'Adjust the workspace',
    'Find the workspace switcher, reload control, shortcuts and interface size options.',
  ],
]

const main = document.querySelector('main')
const stage = document.querySelector('#stage')
const slides = document.querySelector('#slides')
const browse = document.querySelector('#browse')
const motion = document.querySelector('#motion')
const replay = document.querySelector('#replay')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let animated = !reducedMotion.matches
let current = 0

const thumbnails = demos.map(([key, label, name], index) => {
  const button = document.createElement('button')
  const image = new Image()
  image.src = 'media/' + key + '.png'
  image.alt = ''
  button.append(image, label)
  button.setAttribute('aria-label', name)
  button.onclick = () => select(index)
  slides.append(button)
  return button
})

function play(direction = 0) {
  const [key, , , description] = demos[current]
  const image = new Image()
  image.alt = description
  image.draggable = false
  image.src = 'media/' + key + (animated ? '.gif?play=' + Date.now() : '.png')
  const previous = stage.lastElementChild
  stage.replaceChildren(image)
  if (previous && direction && !reducedMotion.matches) {
    previous.setAttribute('aria-hidden', 'true')
    stage.prepend(previous)
    const timing = { duration: 230, easing: 'ease-out' }
    const offset = (n) => ({ transform: 'translateX(' + n * 100 + '%)' })
    previous.animate([offset(0), offset(-direction)], timing).onfinish = () => previous.remove()
    image.animate([offset(direction), offset(0)], timing)
  }
  replay.hidden = !animated
  motion.textContent = animated ? 'Show still' : 'Play demo'
}

function expand(open) {
  main.classList.toggle('expanded', open)
  browse.setAttribute('aria-expanded', String(open))
  browse.querySelector('span').textContent = open ? 'Back to demo' : 'All demos'
  if (!open) {
    const active = thumbnails[current]
    slides.scrollTo({
      left: active.offsetLeft - slides.offsetLeft - (slides.clientWidth - active.offsetWidth) / 2,
      behavior: reducedMotion.matches ? 'instant' : 'smooth',
    })
  }
}

function select(index) {
  const direction = Math.sign(index - current)
  const wasExpanded = main.classList.contains('expanded')
  const focused = slides.contains(document.activeElement)
  thumbnails[current].removeAttribute('aria-current')
  current = (index + demos.length) % demos.length
  thumbnails[current].setAttribute('aria-current', 'true')
  const [key, , name] = demos[current]
  document.querySelector('#position').textContent =
    'Postie tour · ' + (current + 1) + ' / ' + demos.length
  document.querySelector('h1').textContent = name
  document.title = name + ' · Postie'
  history.replaceState(null, '', '#' + key)
  play(wasExpanded ? 0 : direction)
  expand(false)
  if (focused) thumbnails[current].focus({ preventScroll: true })
  if (wasExpanded) main.scrollIntoView({ block: 'start' })
}

document.querySelector('#previous').onclick = () => select(current - 1)
document.querySelector('#next').onclick = () => select(current + 1)
browse.onclick = () => expand(!main.classList.contains('expanded'))
replay.onclick = () => play()
motion.onclick = () => {
  animated = !animated
  play()
}

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape') expand(false)
  if (event.key === 'ArrowLeft') select(current - 1)
  if (event.key === 'ArrowRight') select(current + 1)
})

let startX
stage.onpointerdown = (event) => {
  if (!event.isPrimary || event.button !== 0) return
  startX = event.clientX
  stage.setPointerCapture(event.pointerId)
}
stage.onpointerup = (event) => {
  if (!stage.hasPointerCapture(event.pointerId)) return
  const distance = startX - event.clientX
  if (Math.abs(distance) > 40) select(current + Math.sign(distance))
}

function openFromHash() {
  select(
    Math.max(
      0,
      demos.findIndex(([key]) => location.hash === '#' + key),
    ),
  )
}
window.addEventListener('hashchange', openFromHash)
openFromHash()
