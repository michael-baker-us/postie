import { useState } from 'react'
import type { Execution, Result } from '../model'
import { summarize, type RunState, type Summary } from './metrics'

export type Execute = (
  input: Execution,
  report: (r: Result) => void,
  controller: AbortController,
) => Promise<void>

export function useCollectionRun(
  execute: Execute,
  running: (value: boolean) => void,
  record?: (summary: Summary) => Promise<unknown>,
) {
  const [results, setResults] = useState<Result[]>([])
  const [status, setStatus] = useState('')
  const [controller, setController] = useState<AbortController>()
  const [started, setStarted] = useState(0)
  const [duration, setDuration] = useState(0)
  const [recordMessage, setRecordMessage] = useState('')

  async function run(input: Execution) {
    const control = new AbortController()
    setController(control)
    running(true)
    setStatus('Running…')
    setResults([])
    setRecordMessage('')
    const startedAt = Date.now()
    const received: Result[] = []
    let state: RunState = 'Complete'
    const begin = performance.now()
    setStarted(begin)
    setDuration(0)
    try {
      await execute(
        input,
        (r) => {
          received.push(r)
          setResults([...received])
        },
        control,
      )
    } catch (e) {
      state = control.signal.aborted ? 'Stopped' : 'Error'
      setStatus(control.signal.aborted ? 'Stopped' : String(e))
    }
    const duration = performance.now() - begin
    setDuration(duration)
    if (record) {
      try {
        await record(summarize(received, startedAt, duration, state))
        setRecordMessage('Recorded')
      } catch (error) {
        setRecordMessage('History not saved. ' + String(error))
      }
    }
    if (state === 'Complete') setStatus('Run complete')
    setController(undefined)
    running(false)
  }

  function configure() {
    setResults([])
    setStatus('')
  }
  return { run, status, results, started, duration, controller, recordMessage, configure }
}
