import { ChevronRight } from 'lucide-react'
import { isDemo } from '../api'
import { asset, Terminal } from './Article'
import { topicById } from './topics'
const featured = [
  ['first-request', 'Send your first request', 'editor'],
  ['save-a-response-value', 'Capture a response value', 'capture'],
  ['collection-runner', 'Run a collection', ''],
  ['read-a-run', 'Use the Postie CLI', ''],
]
export function Home({ open }: { open: (id: string) => void }) {
  const example =
    topicById.get('read-a-run')!.body.match(/```terminal\r?\n([\s\S]*?)```/)?.[1] ?? 'postie run'
  return (
    <>
      <span className="helpLabel">Postie guides</span>
      <h1>What would you like to do?</h1>
      <div className="helpCards">
        {featured.map(([id, title, file]) => {
          const topic = topicById.get(id)!
          return (
            <button key={id} onClick={() => open(id)}>
              <div aria-hidden="true" className={'helpCover ' + file}>
                {id === 'read-a-run' ? (
                  <Terminal text={example} />
                ) : (
                  <img
                    alt=""
                    src={asset(file ? 'images/help/' + file + '.png' : 'images/runner-workspace.png')}
                  />
                )}
              </div>
              <span>
                <topic.Icon size={16} />
                {title}
                <ChevronRight size={15} />
              </span>
            </button>
          )
        })}
      </div>
      <h2>Quick reference</h2>
      <div className="helpQuick">
        {[
          'variable-autocomplete',
          'footer-controls',
          'openapi-specs',
          'settings-and-shortcuts',
          'cli-reference',
          'files-and-git',
        ].map((id) => {
          const item = topicById.get(id)!
          return (
            <button key={id} onClick={() => open(id)}>
              <item.Icon size={16} />
              {item.title}
            </button>
          )
        })}
      </div>
      {isDemo && (
        <p className="helpNote">
          This demo uses sample requests.{' '}
          <button className="helpLink" onClick={() => open('run-locally')}>
            Run locally
          </button>{' '}
          to send real requests, save files and use the CLI.
        </p>
      )}
    </>
  )
}
