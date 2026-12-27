import type { RunOptions, WorkerMessage } from '../shared/contracts.ts'
import { dynamicVariables } from './variables.ts'
import http from 'node:http'
import { pipeline } from 'node:stream'
import { isDeepStrictEqual } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { workspaces } from './workspaces.ts'
import { importFile } from './collectionFormat.ts'
import { exportFile } from './export.ts'
import { demo, firstRequest, development } from './demo.ts'
import { root, port, origin, home } from './config.ts'

export function run(options: RunOptions, res: http.ServerResponse, startWorker = fork) {
  // Isolate script execution and make cancellation terminate ongoing requests as well.
  const child = startWorker(new URL('worker.ts', import.meta.url), [], {
    env: {},
    stdio: ['ignore', options.download ? 'pipe' : 'inherit', 'inherit', 'ipc'],
    execArgv: [
      '--experimental-strip-types',
      '--disable-warning=ExperimentalWarning',
      '--permission',
      '--allow-worker',
      '--allow-fs-read=' + path.join(root, 'node_modules'),
      '--allow-fs-read=' + path.join(root, 'server'),
      '--allow-fs-read=' + path.join(root, 'package.json'),
    ],
  })
  res.setHeader('Content-Type', 'application/x-ndjson')
  let transferring = false
  const write = (value: unknown) => res.write(JSON.stringify(value) + '\n')
  const finish = (error?: string) => {
    if (res.writableEnded || res.destroyed) return
    if (transferring) return res.destroy()
    if (error) write({ error })
    res.end()
  }
  const timeout = setTimeout(() => finish('Run timed out'), 1800000)
  res.on('close', () => {
    clearTimeout(timeout)
    child.kill()
  })
  child.on('message', (payload) => {
    const message = payload as WorkerMessage
    if (res.writableEnded || res.destroyed) return
    if (options.download && message.done && message.result?.filename) {
      // A JSON prefix carries the same test, cookie and variable updates as Send.
      // The remaining bytes are the unmodified response body.
      const metadata = Buffer.from(JSON.stringify(message))
      transferring = true
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': metadata.length + message.result.bytes,
        'X-Postie-Metadata-Length': metadata.length,
      })
      res.write(metadata)
      pipeline(child.stdout!, res, (error) => {
        if (error) res.destroy()
      })
      return
    }
    write(message)
    if (message.done || message.error) finish()
  })
  child.on('error', (e) => finish(e.message))
  child.on('exit', () => {
    if (!transferring) finish('The request process stopped unexpectedly.')
  })
  child.send({ ...options, origin })
}

async function readBytes(req: http.IncomingMessage) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    if ((size += chunk.length) > 50 * 1024 * 1024) throw Error('File exceeds 50 MB')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function demoBody(req: http.IncomingMessage) {
  const bytes = await readBytes(req)
  if (!bytes.length) return {}
  const contentType = req.headers['content-type'] || ''
  const mime = contentType.split(';')[0].trim().toLowerCase()
  if (mime === 'application/json' || mime.endsWith('+json')) return JSON.parse(bytes.toString())
  if (mime === 'application/x-www-form-urlencoded' || mime === 'multipart/form-data') {
    const form = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData()
    return Object.fromEntries(form)
  }
  return { contentType, data: bytes.toString() }
}

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
}
export async function createServer({
  directory = home,
  dist = path.join(root, 'dist'),
  dev = process.argv.includes('--dev'),
} = {}) {
  const spaces = workspaces(directory)
  const vite =
    dev &&
    (await (await import('vite')).createServer({ server: { middlewareMode: true }, appType: 'custom' }))
  const server = http.createServer(async (req, res) => {
    const json = (data: unknown, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    try {
      if (!['localhost:' + port, '127.0.0.1:' + port].includes(req.headers.host!))
        return json({ error: 'Invalid host' }, 403)
      const url = new URL(req.url!, origin)
      const route = url.pathname
      if (route.startsWith('/demo/')) {
        const [status, value] = demo(url, req.method!, await demoBody(req))
        return json(value, status)
      }
      if (route.startsWith('/api/')) {
        if (
          req.method !== 'POST' ||
          req.headers.origin !== 'http://' + req.headers.host ||
          req.headers['x-postie'] !== 'local' ||
          req.headers['sec-fetch-site'] !== 'same-origin'
        )
          return json({ error: 'Open Postie locally' }, 403)
        const input = JSON.parse((await readBytes(req)).toString() || '{}')
        if (route === '/api/workspaces') return json(spaces.list())
        if (route === '/api/rename-workspace') return json(spaces.rename(input.workspaceId, input.name))
        if (route === '/api/load' || route === '/api/create-workspace') {
          const id = route === '/api/load' ? input.workspaceId : spaces.create(input.name)
          const data = spaces.open(id, input.restore === true, input.search === true).load()
          const store = data.collections.find((n) => n.id === 'store')
          const product = store?.item?.find((n) => n.id === 'products')
          const sample = product?.item?.find((n) => n.id === 'list-products')
          const demoEnv = data.environments.find((n) => n.id === 'development')
          const example =
            isDeepStrictEqual(sample, firstRequest) &&
            isDeepStrictEqual(demoEnv, development) &&
            !store?.event &&
            !product?.event &&
            !store?.auth &&
            !product?.auth
          return json({ ...data, example, dynamicVariables, origin })
        }
        if (route === '/api/specs') return json(spaces.open(input.workspaceId, false, true).specs(input))
        if (route === '/api/runner')
          return json(
            await spaces
              .open(input.workspaceId, false, ['search', 'sources'].includes(input.action))
              .runner(input),
          )
        if (route === '/api/save') return json(spaces.open(input.workspaceId).save(input))
        if (route === '/api/export') {
          const data = spaces.open(input.workspaceId).load()
          if (input.revision !== data.revision)
            throw Error('Workspace changed on disk. Reload before exporting.')
          const entries = input.environment ? data.environments : data.collections
          const entry = entries.find((node) => node.id === input.id)
          if (!entry) throw Error('Save this item before exporting.')
          return json(exportFile(entry, origin))
        }
        if (route === '/api/import') {
          const used = new Set<string>(input.ids)
          return json(input.files.map((file: unknown) => importFile(file, used)))
        }
        if (route === '/api/run') return run(input, res)
        // Never execute a request or script from the workspace on page load.
        if (route === '/api/example')
          return run(
            { collection: { name: 'Storefront API', item: [firstRequest] }, environment: development },
            res,
          )
        return json({ error: 'Unknown action' }, 404)
      }
      if (route === '/tour') {
        res.writeHead(302, { Location: '/tour/' })
        return res.end()
      }
      const tour = route.startsWith('/tour/')
      if (vite && !tour) {
        if (route === '/') {
          const html = await vite.transformIndexHtml(
            '/',
            fs.readFileSync(path.join(root, 'index.html'), 'utf8'),
          )
          res.setHeader('Content-Type', 'text/html')
          return res.end(html)
        }
        return vite.middlewares(req, res, () => json({}, 404))
      }
      const file = route.slice(tour ? '/tour/'.length : 1) || 'index.html'
      const allowed = tour
        ? /^(index\.html|tour\.css|build\/tour\.js|media\/[a-z-]+\.(gif|png))$/
        : /^(index\.html|postie\.svg|assets\/[\w.-]+)$/
      const location = path.join(tour ? path.join(root, 'docs/tour') : dist, file)
      if (!allowed.test(file) || !fs.existsSync(location))
        return json({ error: tour ? 'Demo not found' : 'Run npm run build first' }, 404)
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
      fs.createReadStream(location).pipe(res)
    } catch (error) {
      json({ error: (error as Error).message }, 400)
    }
  })
  if (vite) server.once('close', () => vite.close())
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await createServer()
  server.listen(port, '127.0.0.1', () => console.log('Postie running at ' + origin))
}
