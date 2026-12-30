import guide from '../../docs/guide.md?raw'
import cli from '../../docs/cli.md?raw'
import { help } from '../../cli/help'
import {
  BookOpen,
  PanelsTopLeft,
  Send,
  Braces,
  Workflow,
  Play,
  Settings2,
  SquareTerminal,
  FolderGit2,
} from 'lucide-react'

const groups = [
  [
    'Getting started',
    BookOpen,
    'explore-postie run-locally first-request bring-your-own-api local-workspaces',
  ],
  [
    'Workspace',
    PanelsTopLeft,
    'request-and-response-layout collections-and-sidebar workspace-search preview-tabs groups-and-pins undo-and-redo history-and-console',
  ],
  [
    'Requests',
    Send,
    'parameters-and-headers authorization body-formats-and-headers environments-and-variables variable-autocomplete copy-a-curl-snippet',
  ],
  [
    'Responses',
    Braces,
    'inspect-a-response search-a-response download-a-response save-a-response-value find-a-matching-item',
  ],
  [
    'Scripts & specs',
    Workflow,
    'pre-request-and-post-response-scripts script-snippets retries-and-polling openapi-specs',
  ],
  [
    'Collection Runner',
    Play,
    'collection-runner saved-configurations runner-data-files run-order run-summary html-reports run-history compare-runs',
  ],
  [
    'Layout & settings',
    Settings2,
    'settings-and-shortcuts footer-controls editor-preferences split-views-and-console color-themes fonts',
  ],
  [
    'Command line',
    SquareTerminal,
    'get-started choose-what-to-run read-a-run run-local-json-files run-a-saved-configuration ci-and-reports cli-reference newman-compatibility run-saved-collections-with-newman export-standalone-files',
  ],
  ['Local files', FolderGit2, 'files-and-git scope-and-trust'],
] as const
export function slug(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '')
}
const content = new Map<string, { title: string; body: string }>()
for (const doc of [guide, cli]) {
  for (const section of doc.split(/^#{2,4} /m).slice(1)) {
    const end = section.indexOf('\n')
    const title = section.slice(0, end).trim()
    content.set(slug(title), { title, body: section.slice(end).trim() })
  }
}
content.set('cli-reference', {
  title: 'CLI command reference',
  body: ['', 'run', 'send', 'list', 'validate', 'start', 'newman']
    .map((command) => '~~~text\n' + help(command) + '\n~~~')
    .join('\n\n'),
})
const aliases: Record<string, string> = {
  'get-started': 'Install the Postie CLI',
  'choose-what-to-run': 'List, validate, send and run',
  'read-a-run': 'Read terminal results',
  'bring-your-own-api': 'Import cURL, collections and environments',
  'openapi-specs': 'OpenAPI specs and Swagger',
  'ci-and-reports': 'CI, thresholds and reports',
  'run-history': 'Run history and trends',
  'run-saved-collections-with-newman': 'Newman from a checkout',
}
export const sections = groups.map(([label, Icon, ids]) => ({
  label,
  Icon,
  items: ids.split(' ').map((id) => {
    const article = content.get(id)!
    const title = aliases[id] ?? article.title
    const plain = article.body
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[`*|~]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    return { id, title, label, body: article.body, plain, Icon }
  }),
}))
export const topics = sections.flatMap((s) => s.items)
export type Topic = (typeof topics)[number]
export const topicById = new Map(topics.map((t) => [t.id, t]))
export function searchTopics(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/)
  return topics
    .map((topic) => {
      const title = topic.title.toLowerCase()
      const tag =
        topic.label === 'Command line' ? 'cli terminal command line' : topic.label.toLowerCase()
      const text = topic.plain.toLowerCase()
      const score = words.map((w) =>
        title.includes(w) ? 12 : tag.includes(w) ? 4 : text.includes(w) ? 1 : 0,
      )
      const start = Math.max(0, text.indexOf(words[0]) - 38)
      return {
        topic,
        score: score.includes(0) ? 0 : score.reduce<number>((a, b) => a + b, 0),
        snippet: (start ? '…' : '') + topic.plain.slice(start, start + 138) + '…',
      }
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
}
