import type { Body, Request, Response, Events } from 'postman-runtime'
import type { Result, DetailRule, Row } from '../src/model.ts'
import type { RunDone, WorkerInput } from '../shared/contracts.ts'
import { CookieJar } from '@postman/tough-cookie'
import { globals } from './variables.ts'
import runtime from 'postman-runtime'
import sdk from 'postman-collection'
import { toCollectionV2 } from './collectionFormat.ts'

const summaryLimit = 300 * 1024

function detailFilter(rule?: DetailRule): (result: Result) => boolean {
  if (Array.isArray(rule)) {
    const ids = new Set(rule)
    return (result) => ids.has(result.id)
  }
  if (rule === 'failed')
    return (result) =>
      (result.code ?? 0) >= 400 ||
      !!result.error ||
      result.tests.some((test) => !test.passed && !test.skipped)
  return () => rule === 'all'
}

function requestBody(body?: Body): string {
  if (!body || body.disabled || body.isEmpty()) return ''
  if (body.mode === 'formdata')
    return JSON.stringify(
      body
        .formdata!.all()
        .filter((field) => !field.disabled)
        .map(({ key, value, type }) => ({ key, value: type === 'file' ? '[file]' : value })),
    )
  if (body.mode === 'graphql') return JSON.stringify(body.graphql)
  if (body.mode === 'file') return '[file]'
  return body.toString()
}

function responseFilename(response: Response) {
  const disposition = response.headers.get('content-disposition') || ''
  let name = response.contentInfo().fileName
  const encoded = disposition.match(/(?:^|;)\s*filename\*\s*=\s*utf-8'[^']*'([^;]+)/i)
  if (encoded) {
    try {
      name = decodeURIComponent(encoded[1].trim())
    } catch {
      // Keep the SDK fallback for a malformed filename*.
    }
  }
  const base = name
    ?.split(/[\\/]/)
    .pop()
    ?.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_')
    .trim()
  return base && !/^\.+$/.test(base) ? base : 'response.bin'
}

export function execute(
  {
    collection,
    runOrder,
    runDetails,
    environment,
    origin,
    iterations,
    delay,
    stop,
    timeout,
    redirects,
    data,
    cookies,
    download,
    cli,
  }: WorkerInput,
  emit: (result: Result, file?: Buffer) => void,
  signal?: AbortSignal,
) {
  const suite = new sdk.Collection(toCollectionV2(collection))
  const keepRequest = detailFilter(runDetails?.request)
  const keepResponse = detailFilter(runDetails?.response)
  const scope = new sdk.VariableScope({ values: environment?.values || [] })
  const cookieJar = cookies ? CookieJar.deserializeSync(cookies) : new CookieJar()
  const limitMiB = download ? 512 : 10
  const globalScope = new sdk.VariableScope({ values: globals(origin) })
  for (const { key, value } of cli?.globals ?? []) globalScope.set(key, value, 'any')
  const options = {
    // Order the original SDK items so each retains its parent scripts and auth.
    entrypoint: runOrder && { lookupStrategy: 'followOrder', execute: runOrder },
    environment: scope,
    globals: globalScope,
    iterationCount: Math.max(1, Math.min(1000, Math.floor(iterations ?? 1) || 1)),
    data,
    delay: { item: Math.min(60000, Math.max(0, Number(delay) || 0)) },
    timeout: {
      request: Math.min(300000, Math.max(1, Number(timeout) || 30000)),
      script: cli?.scriptTimeout ?? 5000,
      global: cli?.timeout ?? 1800000,
    },
    stopOnFailure: !!stop,
    abortOnError: cli?.abortOnError,
    requester: {
      cookieJar,
      followRedirects: redirects !== false,
      strictSSL: true,
      maxResponseSize: limitMiB * 1024 * 1024,
      implicitTraceHeader: false,
    },
  }
  return new Promise<RunDone>((resolve, reject) => {
    new runtime.Runner().run(suite, options, (error, run) => {
      if (error) return reject(error)
      let current: Result,
        file: Buffer | undefined,
        sent: Request | null | undefined,
        received: Response | null | undefined
      const abort = () => run.abort()
      const fail = (err: unknown) => {
        if (err && current) current.error = (err as Error).message || String(err)
      }
      const script: Events['test'] = (error, cursor, results) => {
        fail(error)
        for (const event of results || []) fail(event.error)
      }
      if (signal?.aborted) return reject(Error('Cancelled'))
      signal?.addEventListener('abort', abort, { once: true })
      run.start({
        beforeItem(error, cursor, item) {
          file = undefined
          sent = received = undefined
          // The SDK populates the URL and timing fields in later callbacks.
          current = {
            id: item.id,
            name: item.name,
            method: item.request.method,
            iteration: cursor.iteration + 1,
            tests: [] as Result['tests'],
            logs: [] as string[],
            headers: [] as Row[],
            body: '',
          } as Result
          fail(error)
        },
        assertion(cursor, assertions) {
          for (const a of assertions)
            current.tests.push({
              name: a.name,
              passed: !!a.passed,
              skipped: !!a.skipped,
              error: a.error?.message,
            })
        },
        console(cursor, level, ...args) {
          if (cli && !cli.logs) return
          current?.logs.push(
            [level, ...args].map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '),
          )
        },
        exception(cursor, err) {
          fail(err)
        },
        prerequest: script,
        test: script,
        request(err, cursor, res, req, item) {
          // Script subrequests also fire this event. They aren't the item being inspected.
          if (item && item.id !== current.id) return
          fail(err)
          sent = req
          received = res
          if (req) {
            current.url = req.url.toString()
            current.method = req.method
          }
          if (res) {
            if (download && !err) {
              file = res.stream ?? Buffer.alloc(0)
              current.filename = responseFilename(res)
            }
            Object.assign(current, {
              code: res.code,
              status: res.status,
              ms: res.responseTime,
              bytes: res.stream?.length || 0,
            })
          }
        },
        item(error, cursor, item, visualizer, result) {
          fail(error)
          if (current.error === 'Maximum response size reached') {
            current.error =
              'Response exceeds ' +
              limitMiB +
              ' MiB.' +
              (download ? '' : ' Use Send and Download from the Send menu for larger responses.')
          }
          // Wait for post-response tests before deciding which details to send to the UI.
          if (runDetails && sent && keepRequest(current)) {
            const body = requestBody(sent.body)
            current.requestDetails = {
              headers: sent.headers.toJSON().filter((row) => !row.disabled),
              body: Buffer.byteLength(body) < summaryLimit ? body : null,
            }
          }
          if (received) {
            if (runDetails && !keepResponse(current)) current.responseHidden = true
            else {
              current.headers = received.headers.toJSON()
              if (runDetails && current.bytes >= summaryLimit) current.bodyOmitted = true
              else if (!download) current.body = received.text!()
            }
          }
          emit({ ...current, skipped: !!result?.isSkipped }, file)
          sent = received = undefined
        },
        done(error) {
          signal?.removeEventListener('abort', abort)
          if (error) return reject(error)
          resolve({
            ...(cli?.exportGlobals && {
              globals: (globalScope.values as unknown as { toJSON(): Row[] }).toJSON(),
            }),
            cookies: cookieJar.serializeSync(),
            values: (scope.values as unknown as { toJSON(): Row[] }).toJSON(),
            variables: run.state.collectionVariables.values.toJSON(),
          })
        },
      })
    })
  })
}
