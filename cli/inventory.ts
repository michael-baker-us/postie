import type { ReportContext } from '../src/runner/report/html.ts'
import type { Options } from './options.ts'
import type { inventory } from './workspace.ts'
import { style, clean } from './style.ts'

export function list(rows: ReturnType<typeof inventory>, options: Options) {
  const { paint, dim } = style(options)
  let last = ''
  for (const r of rows) {
    const section = ['request', 'folder'].includes(r.type) ? 'collection' : r.type
    if (last !== section)
      console.log(
        paint(
          1,
          '\n' +
            { collection: 'Collections', environment: 'Environments', config: 'Saved configurations' }[
              section
            ],
        ),
      )
    const indent = r.path ? '  '.repeat(r.path.split(' / ').length) : ''
    console.log(indent + paint(r.type === 'request' ? 36 : 1, clean(r.name)) + '  ' + dim(clean(r.id)))
    last = section
  }
  if (!rows.length) console.log('No saved entries in this workspace.')
}

export function plan(
  { name, collection, environment, iterations, paths }: ReportContext,
  options: Options,
) {
  const requests = paths.map(({ node, parents }) => ({
    id: node.id,
    method: node.request!.method,
    name: node.name,
    path: parents.map((p) => p.name).join(' / '),
  }))
  if (options.json)
    return console.log(JSON.stringify({ name, collection, environment, iterations, requests }))
  const { paint, dim, sep } = style(options)
  console.log(paint(1, 'DRY RUN') + sep + clean(name || collection) + sep + clean(environment))
  for (const [i, r] of requests.entries())
    console.log(
      String(i + 1).padStart(3) +
        '  ' +
        paint(36, clean(r.method).padEnd(7)) +
        ' ' +
        clean([r.path, r.name].filter(Boolean).join(' / ')) +
        '  ' +
        dim(clean(r.id)),
    )
  console.log(requests.length + ' requests x ' + iterations + ' iterations. No requests sent.')
}
