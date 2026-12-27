import { ChevronDown, Link2, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import type { Action } from '../model'
import { CopyButton, Description, MoreDocs } from './Documentation'
import { OperationDetails } from './OperationDetails'
import { Security } from './Security'
import { array, text, type Node, type Operation } from './openapi'

type Props = {
  doc: Node
  server: string
  action: Action
  hasCollections: boolean
  link: (id: string) => string
}

function Endpoint({
  op,
  open,
  toggle,
  link,
  ...props
}: Props & { op: Operation; open: boolean; toggle: () => void }) {
  const [auth, setAuth] = useState(false)
  return (
    <div className="specRow" data-verb={op.method} data-deprecated={op.deprecated || undefined}>
      <div className="specSummary">
        <button className="specOperation" aria-expanded={open} onClick={toggle}>
          <b>{op.method}</b>
          <code>{op.path}</code>
          <span>{op.summary !== op.id ? op.summary : ''}</span>
          {op.deprecated && <em>Deprecated</em>}
          <ChevronDown size={17} />
        </button>
        <div className="specOpTools">
          <CopyButton label="Copy operation link" value={link(op.id)} icon={<Link2 size={16} />} />
          {!!op.security.length && (
            <button
              data-tip=""
              aria-label={'Authorization for ' + op.id}
              aria-expanded={auth}
              onClick={() => setAuth(!auth)}
            >
              <LockKeyhole size={15} />
            </button>
          )}
        </div>
      </div>
      {auth && <Security doc={props.doc} requirements={op.security} />}
      {open && <OperationDetails op={op} {...props} />}
    </div>
  )
}

export function Endpoints({
  filtered,
  expanded,
  toggle,
  ...props
}: Props & {
  filtered: Operation[]
  expanded: string[]
  toggle: (ids: string[]) => void
}) {
  const [collapsed, fold] = useState<string[]>([])
  const tags = new Map<string, Node>(array(props.doc.tags).map((tag) => [text(tag?.name), tag]))
  const groups = new Map<string, Operation[]>([...tags.keys()].map((name) => [name, []]))
  for (const op of filtered)
    for (const name of new Set(op.tags)) {
      if (!groups.has(name)) groups.set(name, [])
      groups.get(name)!.push(op)
    }
  return Array.from(groups, ([name, ops]) => {
    if (!ops.length) return null
    const tag = tags.get(name)
    const show = !collapsed.includes(name)
    return (
      <div className="specGroup" key={name}>
        <div className="specGroupTitle">
          <button
            aria-expanded={show}
            onClick={() => fold(show ? [...collapsed, name] : collapsed.filter((n) => n !== name))}
          >
            {name} <span>{ops.length}</span>
            <ChevronDown size={18} />
          </button>
          <Description value={tag?.description} />
          <div className="spacer" />
          <MoreDocs docs={tag?.externalDocs} />
        </div>
        {show &&
          ops.map((op) => {
            const id = JSON.stringify([name, op.id])
            const open = expanded.includes(id)
            return (
              <Endpoint
                key={id}
                op={op}
                {...props}
                open={open}
                toggle={() => toggle(open ? expanded.filter((item) => item !== id) : [...expanded, id])}
              />
            )
          })}
      </div>
    )
  })
}
