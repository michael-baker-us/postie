import { Upload } from 'lucide-react'
import { useState } from 'react'
import { isCurl, parseCurl } from '../editor/curl'
import type { Entry } from '../model'

type Props = {
  spec: boolean
  addSpec: (source: string) => Promise<void>
  importFiles: (files: unknown[]) => Promise<void>
  openRequest: (entry: Entry) => void
}
export function Importer({ spec, addSpec, importFiles, openRequest }: Props) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const curl = !spec && isCurl(raw)
  const text = raw.trim()
  let label = 'Import'
  if (curl) label = 'Import cURL'
  else if (!spec && text.startsWith('{')) label = 'Import JSON'
  else if (spec || text) label = 'Import spec'

  async function submit(files?: FileList) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const texts = files ? await Promise.all(Array.from(files, (f) => f.text())) : [raw]
      if (!texts.length) return
      const source = texts[0]
      if (!spec && texts.some(isCurl)) {
        if (texts.length !== 1) throw Error('Import one cURL command at a time.')
        openRequest(parseCurl(source))
        return
      }
      const values = spec ? [] : texts.map((t) => (t.trimStart().startsWith('{') ? JSON.parse(t) : null))
      if (spec || values.some((value) => !value || value.openapi || value.swagger)) {
        if (texts.length !== 1) throw Error('Import one OpenAPI spec at a time.')
        await addSpec(source)
      } else await importFiles(values)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="form importer">
      <label
        className="drop"
        tabIndex={0}
        role="button"
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.click()
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          submit(e.dataTransfer.files)
        }}
      >
        <Upload size={24} />
        Drop files here or click to browse
        <input
          type="file"
          multiple={!spec}
          accept={spec ? '.json,.yaml,.yml' : '.json,.yaml,.yml,.curl,.txt'}
          onChange={(e) => {
            if (e.target.files?.length) submit(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      <p>
        {spec
          ? 'OpenAPI 3.0–3.2 and Swagger 2.0 specs can be JSON or YAML. Use a single file with local references. Postie never fetches linked files.'
          : 'Import a cURL command, a Postman v2.0 or v2.1 collection or environment (JSON), or an OpenAPI or Swagger spec (JSON or YAML).'}
      </p>
      <textarea
        autoFocus
        spellCheck={false}
        aria-label={spec ? 'OpenAPI source' : 'Import source'}
        placeholder={
          spec ? 'Or paste OpenAPI JSON or YAML here' : 'Or paste a cURL command, JSON or YAML here'
        }
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value)
          setError('')
        }}
      />
      {!spec && !error && (
        <p>
          {curl
            ? 'Opens an unsaved request. Nothing is sent.'
            : 'Review URLs and scripts before sending requests.'}
        </p>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <button className="solid" disabled={!text || busy} onClick={() => submit()}>
        {label}
      </button>
    </div>
  )
}
