import { BookmarkPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { describeConditions, sourceName } from '../capture/captureFields'
import type { Capture } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { Code } from './Code'
import type { EditProps, RequestView } from './editorTypes'

const snippets = {
  prerequest: {
    'Set timestamp': 'pm.environment.set("timestamp", Date.now());',
    'Generate UUID': 'pm.environment.set("uuid", pm.variables.replaceIn("{{$guid}}"));',
    'Add request ID header':
      'pm.request.headers.upsert({ key: "X-Request-ID", value: pm.variables.replaceIn("{{$guid}}") });',
  },
  test: {
    'Check status 200': 'pm.test("Status code is 200", () => {\n  pm.response.to.have.status(200);\n});',
    'Check response time':
      'pm.test("Responds in under 500 ms", () => {\n  pm.expect(pm.response.responseTime).to.be.below(500);\n});',
    'Check JSON body': 'pm.test("Response is JSON", () => {\n  pm.response.to.be.json;\n});',
  },
}
type ScriptKind = RequestView['script']

export function Scripts({
  entry,
  change,
  capture,
  kind,
  setKind,
}: EditProps & {
  capture?: (rule?: Capture) => void
  kind: ScriptKind
  setKind: (kind: ScriptKind) => void
}) {
  const choices: Record<string, string> = snippets[kind]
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
        <Dropdown
          value=""
          label="Add snippet"
          options={Object.keys(choices)}
          change={(name) => {
            if (choices[name]) update([get(kind), choices[name]].filter(Boolean).join('\n'))
          }}
        >
          <Plus /> Add snippet
        </Dropdown>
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
        <Code key={kind} language="javascript" value={get(kind)} change={update} />
      </div>
    </div>
  )
}
