import { Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { parseRunData } from './runData'
import type { useNumberField } from '../ui/NumberField'

export function useRunFile(iterations: ReturnType<typeof useNumberField>, savedName?: string) {
  const [required, setRequired] = useState(savedName)
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [fileError, setFileError] = useState('')
  const [data, setData] = useState<object[]>()
  async function loadFile(next?: File) {
    setFile(next)
    setData(undefined)
    setFileError('')
    if (!next) {
      setRequired('')
      return
    }
    try {
      const parsed = await parseRunData(next.name, await next.text())
      if (fileInput.current?.files?.[0] !== next) return
      setData(parsed)
      if (required !== next.name) iterations.edit(String(parsed.length))
      setRequired('')
    } catch (error) {
      if (fileInput.current?.files?.[0] === next)
        setFileError(error instanceof Error ? error.message : 'Unable to read the data file.')
    }
  }

  const fileField = (
    <div className="runnerFile">
      <div>
        <span>Data file (CSV or JSON)</span>
        {data && (
          <span className="rowCount" role="status">
            {data.length} {data.length === 1 ? 'row' : 'rows'}
          </span>
        )}
      </div>
      <input
        ref={fileInput}
        hidden
        type="file"
        accept=".csv,.json"
        aria-label="Data file (CSV or JSON)"
        onChange={(e) => loadFile(e.target.files?.[0])}
      />
      <div>
        <button
          type="button"
          className="fileButton"
          data-tip={file?.name}
          aria-label={file ? 'Replace data file' : 'Choose data file'}
          onClick={() => fileInput.current?.click()}
        >
          <Upload size={15} />
          <span>{file?.name || required || 'Choose file'}</span>
        </button>
        {(file || required) && (
          <button
            type="button"
            aria-label="Remove data file"
            data-tip=""
            onClick={() => {
              fileInput.current!.value = ''
              loadFile()
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {!file && required && (
        <small className="fieldError">Reattach {required} or remove the file to run without data.</small>
      )}
      {fileError && (
        <small className="fieldError" role="alert">
          {fileError}
        </small>
      )}
    </div>
  )
  return {
    fileField,
    data,
    fileName: file?.name || required || '',
    fileReady: !!data || (!file && !required),
  }
}
