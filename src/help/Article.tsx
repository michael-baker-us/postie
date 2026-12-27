import { Check, Copy, Maximize2, SquareTerminal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { DocLink, renderMarkdown } from '../ui/Markdown'
import { topicById, type Topic } from './topics'

const images = import.meta.glob<string>(
  '../../docs/images/{runner-workspace,run-history,collection-changes,html-report,response-comparison,spec-viewer,help/*}.png',
  {
    eager: true,
    query: '?url&no-inline',
    import: 'default',
  },
)
export const asset = (file: string) => images['../../docs/' + file]

export function Terminal({ text }: { text: string }) {
  return (
    <pre className="helpTerminal">
      {text.split('\n').map((line, i) => {
        const ink = /^FAILED|exceeded|✗/.test(line)
          ? 'fail'
          : /✓|^PASSED/.test(line)
            ? 'ok'
            : /\$ |^POSTIE|^DRY RUN/.test(line)
              ? 'command'
              : /━/.test(line)
                ? 'bar'
                : ''
        return (
          <span key={i} className={ink}>
            {line + '\n'}
          </span>
        )
      })}
    </pre>
  )
}
function Sample({ text, language }: { text: string; language: string }) {
  const [status, set] = useState('Copy')
  const terminal = language === 'terminal'
  return (
    <div className="helpSample">
      <div>
        <SquareTerminal size={15} />
        {terminal ? 'Example output' : language === 'sh' ? 'Shell' : language || 'Example'}
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text)
              set('Copied')
            } catch {
              set('Select text to copy')
            }
            setTimeout(() => set('Copy'), 1800)
          }}
        >
          {status === 'Copied' ? <Check size={14} /> : <Copy size={14} />}
          {status}
        </button>
      </div>
      {terminal ? <Terminal text={text} /> : <pre>{text}</pre>}
    </div>
  )
}

export function Article({
  topic,
  open,
  zoom,
}: {
  topic: Topic
  open: (id: string) => void
  zoom: (image: { src: string; alt: string }) => void
}) {
  function link(href: string, children: ReactNode) {
    const id = href === 'cli.md' ? 'get-started' : href.split('#')[1]
    if (id && topicById.has(id))
      return (
        <button className="helpLink" onClick={() => open(id)}>
          {children}
        </button>
      )
    if (href.startsWith('../'))
      href = 'https://github.com/michael-baker-us/postie/blob/main/' + href.slice(3)
    return <DocLink url={href}>{children}</DocLink>
  }
  return (
    <div className="helpArticle specMarkdown">
      {renderMarkdown(topic.body, {
        link,
        code: (text, language) => <Sample text={text} language={language} />,
        image: (file, alt) => {
          const src = asset(file)
          return (
            <button
              className="helpPicture"
              aria-label={'Enlarge image · ' + alt}
              onClick={() => zoom({ src, alt })}
            >
              <img src={src} alt={alt} />
              <Maximize2 size={26} />
            </button>
          )
        },
      })}
    </div>
  )
}
