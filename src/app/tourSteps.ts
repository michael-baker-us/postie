import { isDemo } from '../api'

export const steps = [
  {
    target: 'header .search',
    title: 'Find a request',
    text: 'Search by name or URL, or browse the collections on the left. Try the highlighted controls as you go.',
  },
  {
    target: '.sendbar .address',
    title: 'Build the request',
    text: 'Pick a method and edit the URL. Type {{ to insert a variable. Changes to the query string also appear in Params.',
  },
  {
    target: '.sendbar .send',
    title: 'Send a request',
    text: isDemo
      ? 'Click Send to try the sample API in this tab. Change a query parameter and send again to see the response update.'
      : 'Send contacts the selected API. Use the arrow beside it to download a large response directly to a file.',
  },
  {
    target: '.response .captureButton',
    title: 'Reuse a response value',
    text: 'Choose a response field and save it as a variable. For arrays, add conditions to match an item even if its position changes.',
  },
  {
    target: '.environment',
    title: 'Check your variables',
    text: 'Switch environments or click the eye to inspect the current values. Use the same variable names in URLs and request bodies.',
  },
  {
    target: '[data-tour-tab="Body"]',
    title: 'Choose a body format',
    text: 'Try raw JSON or form data. Postie adds the matching Content-Type header unless you supply one yourself.',
  },
  {
    target: '[data-tour-tab="Scripts"]',
    title: 'Add a test',
    text: isDemo
      ? 'Open Scripts to explore pre-request and post-response snippets. Only the built-in checks run in this demo.'
      : 'Open Scripts and select Add snippet for examples of pre-request setup, response checks and retries.',
  },
  {
    target: '[aria-label="Generate code"]',
    title: 'Copy as cURL',
    text: 'Generate a command with variable names or include the active values. Review resolved values for secrets before sharing.',
  },
  {
    target: 'header .runner',
    title: 'Run a collection',
    text: 'Open Runner, choose a collection and drag requests into run order. Save a configuration to track timings or download an HTML report.',
  },
  {
    target: '[data-footer="console"]',
    title: 'Inspect request history',
    text: 'Open the console to check recent URLs, status codes and timings. Drag its top edge to resize it.',
  },
  {
    target: '.sidebarControls',
    title: 'Organize open requests',
    text: 'Use the grouping button to group tabs by collection or folder. Right-click a tab to pin it or make a custom group.',
  },
  {
    target: '.layoutButtons',
    title: 'Make room for the response',
    text: 'Switch between stacked and side-by-side views. Drag the divider, then toggle between an even split and your last custom size.',
  },
  {
    target: 'header .themeButtons',
    title: 'Choose your theme',
    text: 'Use the arrow to preview themes, or switch between light and dark. You can reopen this guide anytime from Tour.',
  },
]
