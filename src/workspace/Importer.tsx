import { Upload } from 'lucide-react'
import { useState } from 'react'

export function Importer({ importFiles }: { importFiles: (files: unknown[]) => Promise<void> }) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  async function submit(files?: FileList) {
    try {
      const values = files
        ? await Promise.all(Array.from(files).map(async (f) => JSON.parse(await f.text())))
        : [JSON.parse(raw)]
      await importFiles(values)
    } catch (e) {
      setError(String(e))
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
          multiple
          accept=".json"
          onChange={(e) => {
            if (e.target.files?.length) submit(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      <p>
        Import v2.0 or v2.1 collections and environments from JSON files. Review imported URLs and
        scripts before sending requests.
      </p>
      <textarea placeholder="Or paste JSON here" value={raw} onChange={(e) => setRaw(e.target.value)} />
      {error && <div className="error">{error}</div>}
      <button className="solid" disabled={!raw} onClick={() => submit()}>
        Import JSON
      </button>
    </div>
  )
}
