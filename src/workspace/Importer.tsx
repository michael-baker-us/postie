import { Upload } from 'lucide-react'
import { useState } from 'react'

type Props = {
  spec: boolean
  addSpec: (source: string) => Promise<void>
  importFiles: (files: unknown[]) => Promise<void>
}
export function Importer({ spec, addSpec, importFiles }: Props) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(files?: FileList) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const texts = files ? await Promise.all(Array.from(files, (f) => f.text())) : [raw]
      if (!texts.length) return
      const source = texts[0]
      const values = spec ? [] : texts.map((t) => (t.trimStart().startsWith('{') ? JSON.parse(t) : null))
      if (spec || values.some((value) => !value || value.openapi || value.swagger)) {
        if (texts.length !== 1) throw Error('Import one OpenAPI spec at a time.')
        await addSpec(source)
      } else await importFiles(values)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="form">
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
          accept=".json,.yaml,.yml"
          onChange={(e) => {
            if (e.target.files?.length) submit(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      <p>
        {!spec && 'Import v2.0 or v2.1 collections and environments from JSON. '}
        OpenAPI 3.0–3.2 and Swagger 2.0 specs can be JSON or YAML.
        {spec
          ? ' Use a single file with local references. Postie never fetches linked files.'
          : ' Review URLs and scripts before sending requests.'}
      </p>
      <textarea
        placeholder={spec ? 'Or paste OpenAPI JSON or YAML here' : 'Or paste JSON here'}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
      />
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <button className="solid" disabled={!raw || busy} onClick={() => submit()}>
        {spec || (raw && !raw.trimStart().startsWith('{')) ? 'Import spec' : 'Import JSON'}
      </button>
    </div>
  )
}
