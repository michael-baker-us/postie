import { Check, Copy, Layers } from 'lucide-react'
import { useState } from 'react'
import type { Entry } from '../model'
import { curlCommand } from './contentType'

export function CodeSnippet({
  entry,
  environment,
  origin,
}: {
  entry: Entry
  environment?: Entry
  origin: string
}) {
  const [includeValues, setIncludeValues] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const curl = curlCommand(entry, includeValues ? environment : undefined, origin)
  async function copy() {
    try {
      await navigator.clipboard.writeText(curl)
      setCopyState('copied')
    } catch {
      setCopyState('error')
    }
  }
  return (
    <div className="form snippet">
      <div className="snippetHeading">
        <strong>cURL</strong>
        <span className="spacer" />
        <Layers size={15} />
        <span>{environment?.name || 'No environment'}</span>
      </div>
      <pre>{curl}</pre>
      <label className="check snippetToggle">
        <span>
          Use environment values
          <small id="snippet-hint">
            {!environment
              ? 'Select an environment to use its values.'
              : includeValues
                ? 'Values, including secrets, are copied in plain text.'
                : 'Keep {{variable}} names in the command.'}
          </small>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Use environment values"
          aria-describedby="snippet-hint"
          checked={includeValues}
          disabled={!environment}
          onChange={(event) => {
            setIncludeValues(event.target.checked)
            setCopyState('idle')
          }}
        />
      </label>
      {copyState === 'error' && <p role="alert">Select the command above to copy it manually.</p>}
      <button className="solid" onClick={copy}>
        {copyState === 'copied' ? <Check /> : <Copy />}
        {copyState === 'copied' ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}
