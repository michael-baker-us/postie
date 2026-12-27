import type { LoadHook, ResolveHook } from 'node:module'
import { createInstrumenter } from 'istanbul-lib-instrument'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

export const root = fileURLToPath(new URL('../', import.meta.url))
export function instrument(file: string, code: string) {
  const tool = createInstrumenter({
    esModules: true,
    parserPlugins: file.endsWith('.tsx') ? ['typescript', 'jsx'] : ['typescript'],
    produceSourceMap: true,
    coverageGlobalScope: 'globalThis',
    coverageGlobalScopeFunc: false,
  })
  const output = tool.instrumentSync(code, file)
  return { code: output, map: tool.lastSourceMap(), coverage: tool.lastFileCoverage() }
}

// Node loader for the server, CLI and their integration tests. The capture
// helpers are embedded as source in Newman scripts, so collect those in the
// browser and their dedicated unit suite without changing exported scripts.
export const resolve: ResolveHook = async (specifier, context, nextResolve) => {
  const result = await nextResolve(specifier, context)
  if (specifier === './resolveCapture.ts' && context.parentURL?.endsWith('/collectionFormat.ts'))
    result.url += '?embedded'
  return result
}
export const load: LoadHook = async (url, context, nextLoad) => {
  if (url.startsWith('file:')) {
    const file = relative(root, fileURLToPath(url)).replaceAll('\\', '/')
    if (file.startsWith('server/') && file.endsWith('.ts') && !url.endsWith('?embedded')) {
      return {
        shortCircuit: true,
        format: 'module-typescript',
        source: instrument(file, readFileSync(new URL(url), 'utf8')).code,
      }
    }
  }
  return nextLoad(url, context)
}
