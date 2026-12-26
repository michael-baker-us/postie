import { CookieJar } from '@postman/tough-cookie'
import { globals } from './variables.js'
import runtime from 'postman-runtime'
import sdk from 'postman-collection'
import { toCollectionV2 } from './collectionFormat.js'

function responseFilename(response) {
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
  },
  emit,
  signal,
) {
  const suite = new sdk.Collection(toCollectionV2(collection))
  const scope = new sdk.VariableScope({ values: environment?.values || [] })
  const cookieJar = cookies ? CookieJar.deserializeSync(cookies) : new CookieJar()
  const limitMiB = download ? 512 : 10
  const options = {
    // Order the original SDK items so each retains its parent scripts and auth.
    entrypoint: runOrder && { lookupStrategy: 'followOrder', execute: runOrder },
    environment: scope,
    globals: new sdk.VariableScope({ values: globals(origin) }),
    iterationCount: Math.max(1, Math.min(1000, Math.floor(iterations) || 1)),
    data,
    delay: { item: Math.min(60000, Math.max(0, Number(delay) || 0)) },
    timeout: {
      request: Math.min(300000, Math.max(1, Number(timeout) || 30000)),
      script: 5000,
      global: 1800000,
    },
    stopOnFailure: !!stop,
    requester: {
      cookieJar,
      followRedirects: redirects !== false,
      strictSSL: true,
      maxResponseSize: limitMiB * 1024 * 1024,
      implicitTraceHeader: false,
    },
  }
  return new Promise((resolve, reject) => {
    new runtime.Runner().run(suite, options, (error, run) => {
      if (error) return reject(error)
      let current, file
      const abort = () => run.abort()
      const fail = (err) => {
        if (err && current) current.error = err.message || String(err)
      }
      const script = (error, cursor, results) => {
        fail(error)
        for (const event of results || []) fail(event.error)
      }
      if (signal?.aborted) return reject(Error('Cancelled'))
      signal?.addEventListener('abort', abort, { once: true })
      run.start({
        beforeItem(error, cursor, item) {
          file = undefined
          current = {
            id: item.id,
            name: item.name,
            method: item.request.method,
            iteration: cursor.iteration + 1,
            tests: [],
            logs: [],
            headers: [],
          }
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
          current?.logs.push(
            [level, ...args].map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '),
          )
        },
        exception(cursor, err) {
          fail(err)
        },
        prerequest: script,
        test: script,
        request(err, cursor, res, req) {
          fail(err)
          if (req) current.url = req.url.toString()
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
              body: download ? '' : res.text(),
              headers: res.headers.toJSON(),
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
          emit({ ...current, skipped: !!result?.isSkipped }, file)
        },
        done(error) {
          signal?.removeEventListener('abort', abort)
          if (error) return reject(error)
          resolve({
            cookies: cookieJar.serializeSync(),
            values: scope.values.toJSON(),
            variables: run.state.collectionVariables.values.toJSON(),
          })
        },
      })
    })
  })
}
