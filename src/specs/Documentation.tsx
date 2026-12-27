import { Check, Copy, ExternalLink, X } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { marked, type Token } from 'marked'
import { text, type Node } from './openapi'

export function DocLink({ url, children }: { url: unknown; children: ReactNode }) {
  const href = text(url)
  if (!/^(https?:\/\/|mailto:)/i.test(href)) return <>{children}</>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={11} />
    </a>
  )
}

export function MoreDocs({ docs }: { docs?: Node }) {
  if (!text(docs?.url)) return null
  return <DocLink url={docs?.url}>{text(docs?.description) || 'External documentation'}</DocLink>
}

// Render only documentation elements. Imported HTML stays inert and images never load.
function tokens(list: Token[], depth = 0): ReactNode {
  if (depth > 20) return null
  const nested = (items: Token[] = []) => tokens(items, depth + 1)
  return list.map((token, i) => {
    switch (token.type) {
      case 'space':
        return null
      case 'br':
        return <br key={i} />
      case 'hr':
        return <hr key={i} />
      case 'heading':
        return <h4 key={i}>{nested(token.tokens)}</h4>
      case 'paragraph':
        return <p key={i}>{nested(token.tokens)}</p>
      case 'blockquote':
        return <blockquote key={i}>{nested(token.tokens)}</blockquote>
      case 'strong':
        return <strong key={i}>{nested(token.tokens)}</strong>
      case 'em':
        return <em key={i}>{nested(token.tokens)}</em>
      case 'del':
        return <del key={i}>{nested(token.tokens)}</del>
      case 'code':
        return <pre key={i}>{token.text}</pre>
      case 'codespan':
        return <code key={i}>{token.text}</code>
      case 'link':
        return (
          <DocLink key={i} url={token.href}>
            {nested(token.tokens)}
          </DocLink>
        )
      case 'list': {
        const List = token.ordered ? 'ol' : 'ul'
        return (
          <List key={i}>
            {token.items.map((item: { tokens: Token[] }, j: number) => (
              <li key={j}>{nested(item.tokens)}</li>
            ))}
          </List>
        )
      }
      case 'table': {
        const rows: { tokens: Token[] }[][] = [token.header, ...token.rows]
        return (
          <table key={i}>
            <tbody>
              {rows.map((row, j) => {
                const Cell = j ? 'td' : 'th'
                return (
                  <tr key={j}>
                    {row.map((cell, k) => (
                      <Cell key={k}>{nested(cell.tokens)}</Cell>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )
      }
      default:
        return (
          <Fragment key={i}>
            {'tokens' in token && token.tokens
              ? nested(token.tokens)
              : 'text' in token
                ? token.text
                : token.raw}
          </Fragment>
        )
    }
  })
}

export function Description({ value }: { value: unknown }) {
  const source = text(value)
  if (!source) return null
  let content: ReactNode = source
  if (source.length < 100000) {
    try {
      content = tokens(marked.lexer(source))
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
