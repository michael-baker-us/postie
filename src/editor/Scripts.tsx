import { useRef } from 'react'
import { BookmarkPlus, Pencil, SquareTerminal, Trash2 } from 'lucide-react'
import { footerShortcuts } from '../app/footerShortcuts'
import { describeConditions, sourceName } from '../capture/captureFields'
import type { Capture } from '../model'
import { SnippetPicker } from './snippets/SnippetPicker'
import { Code } from './Code'
import type { EditProps, RequestView } from './editorTypes'

type ScriptKind = RequestView['script']

export function Scripts({
  entry,
  change,
  capture,
  consoleOpen,
  toggleConsole,
  kind,
  setKind,
}: EditProps & {
  capture?: (rule?: Capture) => void
  consoleOpen: boolean
  toggleConsole: () => void
  kind: ScriptKind
  setKind: (kind: ScriptKind) => void
}) {
  const append = useRef<(script: string) => void>(null)
  const events = entry.event || []
  const get = (key: string) =>
    events
      .filter((e) => e.listen === key)
      .map((e) => (Array.isArray(e.script.exec) ? e.script.exec.join('\n') : e.script.exec))
      .join('\n')
  const update = (s: string) =>
    change({
      ...entry,
      event: [
        ...events.filter((e) => e.listen !== kind),
        ...(s ? [{ listen: kind, script: { type: 'text/javascript', exec: s.split('\n') } }] : []),
      ],
    })
  return (
    <div className="scripts">
      <div>
        {(['prerequest', 'test'] as const).map((k) => (
          <button className={kind === k ? 'chosen' : ''} onClick={() => setKind(k)} key={k}>
            {k === 'test' ? 'Post-response' : 'Pre-request'}
            {(get(k) || (k === 'test' && !!entry.captures?.length)) && <i />}
          </button>
        ))}
        <SnippetPicker key={kind} kind={kind} add={(script) => append.current!(script)} />
        <button
          className="scriptConsole"
          data-tip={consoleOpen ? 'Hide console' : 'Show console'}
          aria-label="Console"
          aria-expanded={consoleOpen}
          aria-keyshortcuts={footerShortcuts.console.aria}
          onClick={toggleConsole}
        >
          <SquareTerminal size={16} />
          <span>Console</span>
        </button>
      </div>
      <div className="scriptContent">
        {kind === 'test' && entry.request && (
          <div className="captureRules">
            <div>
              <strong>Response variables</strong>
              <button
                className="blue"
                disabled={!capture}
                data-tip={capture ? 'Choose a response field' : 'Send the request first'}
                onClick={() => capture?.()}
              >
                <BookmarkPlus size={15} /> Capture value
              </button>
            </div>
            {entry.captures?.map(({ key, scope, source }, i) => (
              <div key={i}>
                <code>
                  {sourceName(source)} → {'{{' + key + '}}'}
                  {describeConditions(source) && <small>When {describeConditions(source)}</small>}
                </code>
                <small>{scope === 'environment' ? 'Environment' : 'Collection'}</small>
                <button
                  data-tip=""
                  aria-label={
                    capture ? 'Edit capture for ' + key : 'Send the request to edit this capture'
                  }
                  disabled={!capture}
                  onClick={() => capture?.(entry.captures?.[i])}
                >
                  <Pencil size={14} />
                </button>
                <button
                  data-tip=""
                  aria-label={'Remove capture for ' + key}
                  onClick={() =>
                    change({ ...entry, captures: entry.captures?.filter((_, index) => index !== i) })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        <Code key={kind} language="javascript" appendRef={append} value={get(kind)} change={update} />
      </div>
    </div>
  )
}
