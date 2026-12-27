const groups = {
  'Editor layout': [
    [
      'layout',
      'Side by side',
      'Switch to side by side',
      'Use the layout button to put the response on the right',
    ],
    ['split', 'Divider', 'Resize the split view', 'Drag the divider and watch the percentages change'],
    [
      'ratio',
      'Split ratio',
      'Restore a custom split',
      'Click once for 50/50 and again for your last split',
    ],
    [
      'sidebar',
      'Sidebar',
      'Collapse the sidebar and rail',
      'Cycle through the sidebar, the rail and the full editor',
    ],
  ],
  'Response variables': [
    ['search', 'Search body', 'Search a response', 'Search the response body and jump to matching text'],
    ['fields', 'Fields', 'Find a response field', 'Search by field name to preview matching values'],
    [
      'capture',
      'Conditions',
      'Capture a value with conditions',
      'Refine the conditions until one item matches, then save its value',
    ],
    [
      'environment',
      'Saved value',
      'Check a saved variable',
      'Open the active environment to verify the saved value',
    ],
  ],
  'Chaining requests': [
    [
      'find',
      'Find request',
      'Find a saved request',
      'Type part of a request name and select a match to open it',
    ],
    [
      'autocomplete',
      'URL variable',
      'Reuse a variable in the URL',
      'Type {{ in the URL and choose a variable from the suggestions',
    ],
    [
      'tests',
      'Test results',
      'Review test results',
      'Send a request and open Test Results to see which checks passed',
    ],
    [
      'snippets',
      'Retry snippet',
      'Find a retry snippet',
      'Search post-response snippets by HTTP status code',
    ],
  ],
  'Request tools': [
    [
      'curl',
      'cURL',
      'Preview cURL values',
      'Switch between variable names and resolved environment values',
    ],
    [
      'body',
      'JSON body',
      'Generate a UUID in JSON',
      'Choose {{$uuid}} and send the request to see the generated value',
    ],
    [
      'headers',
      'Content-Type',
      'Check the automatic Content-Type',
      'Open Headers to see the content type set by the body format',
    ],
    [
      'actions',
      'Undo & redo',
      'Undo and redo a body edit',
      'Undo a change to the request body, then redo it',
    ],
  ],
  'Collections and tabs': [
    [
      'import',
      'Import',
      'Open the import dialog',
      'Drop a collection or environment file here, or paste its JSON',
    ],
    [
      'tree',
      'Tree views',
      'Change the collection view',
      'Cycle through collections, folders and your custom tree',
    ],
    [
      'keep',
      'Keep open',
      'Keep requests open as you browse',
      'Turn on Keep tabs open, then open another request',
    ],
    ['pin', 'Pin a tab', 'Pin a request tab', 'Right-click a request tab and choose Pin tab'],
    [
      'tabs',
      'Tab groups',
      'Group tabs by collection or folder',
      'Use the grouping button to switch from collections to folders',
    ],
  ],
  'Collection runner': [
    [
      'order',
      'Run order',
      'Reorder folders for one run',
      'Drag a folder to change the run order without editing the collection',
    ],
    [
      'save',
      'Save a run',
      'Save a run with local history',
      'Name the configuration and turn on Record history',
    ],
    [
      'download',
      'HTML report',
      'Enable the HTML report',
      'Select Download HTML report after run to keep an offline copy',
    ],
    [
      'results',
      'Run results',
      'Inspect a run result',
      'Run the collection and open a request to review its tests',
    ],
  ],
  'History & reports': [
    [
      'trends',
      'P95 chart',
      'Investigate a slow run',
      'Choose P95 and hover over the spike to see the timing and failures',
    ],
    [
      'changes',
      'Changes',
      'Review collection changes',
      'Open Changed to see which request fields changed between runs',
    ],
    [
      'reports',
      'Failed test',
      'Find a failed check in the report',
      'Select a failed check to inspect the response that triggered it',
    ],
    [
      'compare',
      'Compare',
      'Compare responses',
      'Compare two attempts to see which response fields changed',
    ],
  ],
  Workspace: [
    [
      'console',
      'Console',
      'Inspect the console',
      'Open the console to review recent requests and status codes',
    ],
    [
      'workspace',
      'Workspaces',
      'Find local workspace controls',
      'Open the workspace menu to switch workspaces or reload local files',
    ],
    [
      'shortcuts',
      'Shortcuts',
      'Find keyboard shortcuts',
      'Open the shortcut list from the bottom right of the editor',
    ],
    [
      'size',
      'App size',
      'Adjust the interface size',
      'Cycle through large, small and medium interface sizes',
    ],
    ['themes', 'Themes', 'Preview themes', 'Hover over a theme to preview it across the editor'],
  ],
}

const icon = document.createElement('link')
icon.rel = 'icon'
icon.href = location.protocol === 'file:' ? '../../public/postie.svg' : '/postie.svg'
document.head.append(icon)

const main = document.querySelector<HTMLElement>('main')!
const stage = document.querySelector<HTMLElement>('#stage')!
const slides = document.querySelector<HTMLElement>('#slides')!
const browse = document.querySelector<HTMLElement>('#browse')!
const motion = document.querySelector<HTMLElement>('#motion')!
const replay = document.querySelector<HTMLElement>('#replay')!
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let animated = !reducedMotion.matches
let current = 0

const demos: { group: string; key: string; name: string; description: string }[] = []
const thumbnails: HTMLButtonElement[] = []
for (const [group, entries] of Object.entries(groups)) {
  const section = document.createElement('section')
  const heading = document.createElement('h2')
  heading.textContent = group
  section.append(heading)
  section.style.setProperty('--columns', String(entries.length))
  slides.append(section)
  for (const [key, label, name, description] of entries) {
    const index = demos.length
    demos.push({ group, key, name, description })
    const button = document.createElement('button')
    const image = new Image()
    image.src = 'media/' + key + '.png'
    image.alt = ''
    button.append(image, label)
    button.setAttribute('aria-label', name)
    button.onclick = () => select(index)
    section.append(button)
    thumbnails.push(button)
  }
}

function play(direction = 0) {
  const { key, description } = demos[current]
  const image = new Image()
  image.alt = description
  image.draggable = false
  image.src = 'media/' + key + (animated ? '.gif?play=' + Date.now() : '.png')
  const previous = stage.lastElementChild
  stage.replaceChildren(image)
  if (previous && direction && !reducedMotion.matches) {
    previous.setAttribute('aria-hidden', 'true')
    stage.prepend(previous)
    const timing = { duration: 280, easing: 'ease-in-out' }
    const offset = (n: number) => ({ transform: 'translateX(' + n * 5 + '%)', opacity: n ? 0 : 1 })
    previous.animate([offset(0), offset(-direction)], timing).onfinish = () => previous.remove()
    image.animate([offset(direction), offset(0)], timing)
  }
  replay.hidden = !animated
  motion.textContent = animated ? 'Show still' : 'Play demo'
}

function expand(open: boolean, adjacent = false) {
  main.classList.toggle('expanded', open)
  browse.setAttribute('aria-expanded', String(open))
  browse.querySelector('span')!.textContent = open ? 'Back to demo' : 'All demos'
  const active = thumbnails[current]
  if (open) {
    active.scrollIntoView({ block: 'nearest' })
  } else {
    slides.scrollTo({
      left: active.offsetLeft - slides.offsetLeft - (slides.clientWidth - active.offsetWidth) / 2,
      behavior: adjacent && !reducedMotion.matches ? 'smooth' : 'instant',
    })
  }
}

function select(index: number) {
  const direction = Math.sign(index - current)
  const wasExpanded = main.classList.contains('expanded')
  const focused = slides.contains(document.activeElement)
  const previous = current
  thumbnails[current].removeAttribute('aria-current')
  current = (index + demos.length) % demos.length
  thumbnails[current].setAttribute('aria-current', 'true')
  const { group, key, name } = demos[current]
  document.querySelector<HTMLElement>('#position')!.textContent =
    group + ' · ' + (current + 1) + ' / ' + demos.length
  document.querySelector<HTMLElement>('h1')!.textContent = name
  document.title = name + ' · Postie'
  history.replaceState(null, '', '#' + key)
  play(wasExpanded ? 0 : direction)
  expand(false, !wasExpanded && Math.abs(current - previous) === 1)
  if (focused) thumbnails[current].focus({ preventScroll: true })
  if (wasExpanded) main.scrollIntoView({ block: 'start' })
}

document.querySelector<HTMLElement>('#previous')!.onclick = () => select(current - 1)
document.querySelector<HTMLElement>('#next')!.onclick = () => select(current + 1)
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

let startX: number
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
      demos.findIndex(({ key }) => location.hash === '#' + key),
    ),
  )
}
window.addEventListener('hashchange', openFromHash)
openFromHash()
