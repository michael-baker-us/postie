import { Fragment, type ReactNode } from 'react'
import { marked, type Token } from 'marked'
import { ExternalLink } from 'lucide-react'
export function DocLink({ url, children }: { url: unknown; children: ReactNode }) {
  const href = typeof url === 'string' ? url.trim() : ''
  if (!/^(https?:\/\/|mailto:)/i.test(href)) return <>{children}</>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={11} />
    </a>
  )
}

// Keep HTML inert. Only the bundled Help guides supply an image renderer.
type Renderers = {
  code?: (text: string, language: string) => ReactNode
  image?: (href: string, alt: string) => ReactNode
  link?: (href: string, children: ReactNode) => ReactNode
}
export function renderMarkdown(source: string, render: Renderers = {}) {
  return tokens(marked.lexer(source), render)
}
function tokens(list: Token[], render: Renderers, depth = 0): ReactNode {
  if (depth > 20) return null
  const nested = (items: Token[] = []) => tokens(items, render, depth + 1)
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
        return (
          <Fragment key={i}>
            {render.code?.(token.text, token.lang ?? '') ?? <pre>{token.text}</pre>}
          </Fragment>
        )
      case 'codespan':
        return <code key={i}>{token.text}</code>
      case 'image':
        return <Fragment key={i}>{render.image?.(token.href, token.text) ?? token.text}</Fragment>
      case 'link':
        if (render.link)
          return <Fragment key={i}>{render.link(token.href, nested(token.tokens))}</Fragment>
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
