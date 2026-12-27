import { Check, Copy, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { DocLink, renderMarkdown } from '../ui/Markdown'
import { text, type Node } from './openapi'

export { DocLink }

export function MoreDocs({ docs }: { docs?: Node }) {
  if (!text(docs?.url)) return null
  return <DocLink url={docs?.url}>{text(docs?.description) || 'External documentation'}</DocLink>
}

export function Description({ value }: { value: unknown }) {
  const source = text(value)
  if (!source) return null
  let content: ReactNode = source
  if (source.length < 100000) {
    try {
      content = renderMarkdown(source)
    } catch {
      /* Keep unusual Markdown readable as text. */
    }
  }
  return <div className="specMarkdown">{content}</div>
}

export function CopyButton({ value, label, icon }: { value: string; label: string; icon?: ReactNode }) {
  const [state, set] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      set('Copied')
    } catch {
      set('Copy failed')
    }
    window.setTimeout(() => set(''), 1600)
  }
  return (
    <button data-tip={state || label} aria-label={state || label} onClick={copy}>
      {state === 'Copied' ? <Check size={15} /> : state ? <X size={15} /> : icon || <Copy size={15} />}
    </button>
  )
}
