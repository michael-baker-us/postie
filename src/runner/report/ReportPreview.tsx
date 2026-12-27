import { ArrowLeft, Download } from 'lucide-react'
import { useState } from 'react'
import { download } from '../../api'
import type { Result } from '../../model'
import type { Summary } from '../metrics'
import type { ReportContext } from './html'

type ReportFile = { name: string; html: string }

function save(file: ReportFile) {
  download(file.name, new Blob([file.html], { type: 'text/html;charset=utf-8' }))
}

export function useReport(context: ReportContext) {
  const [file, setFile] = useState<ReportFile>()
  const [preview, show] = useState(false)
  const [error, setError] = useState('')

  async function generate(summary: Summary, results: Result[], message: string) {
    try {
      const { createReport } = await import('./html')
      const output = createReport(context, summary, results, message)
      setFile(output)
      save(output)
    } catch (e) {
      setError('HTML report could not be downloaded. ' + String(e))
    }
  }

  function reset() {
    setFile(undefined)
    setError('')
  }
  return { generate, file, preview, show, error, reset }
}

export function ReportPreview({ file, back }: { file: ReportFile; back: () => void }) {
  return (
    <div className="reportPreview">
      <div className="profileBar">
        <button onClick={back}>
          <ArrowLeft size={15} /> Back to results
        </button>
        <span className="spacer" />
        <button className="solid" onClick={() => save(file)}>
          <Download size={15} /> Download HTML
        </button>
      </div>
      <iframe title="HTML run report" sandbox="allow-scripts allow-modals" srcDoc={file.html} />
    </div>
  )
}
