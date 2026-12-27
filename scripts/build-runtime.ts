import { build } from 'esbuild'
import { copyFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The upstream instruction queue schedules every continuation with a 0 ms
// timer. Node clamps each one to at least 1 ms, several times per request.
// Yield to the event loop with setImmediate for this queue only. Never change
// user timers, network timeouts, explicit delays or the installed dependency.
export async function buildRuntime() {
  const entry = fileURLToPath(import.meta.resolve('postman-runtime'))
  const root = dirname(entry)
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
  const source = 'setTimeout(callback.bind(...args), 0);'
  await build({
    entryPoints: [entry],
    outfile: 'build/runtime.cjs',
    format: 'cjs',
    platform: 'node',
    target: 'node22',
    packages: 'external',
    bundle: true,
    banner: {
      js: `/*! Postman Runtime ${version}, Copyright 2016 Postdot Technologies, Inc.
 * Apache-2.0, see runtime-LICENSE.txt. Bundled by Postie with immediate instruction scheduling.
 */
// Resolve the runtime's own dependencies even in a nested npm install.
require = require('node:module').createRequire(require.resolve('postman-runtime'));`,
    },
    plugins: [
      {
        name: 'postie-instruction-queue',
        setup(build) {
          build.onLoad({ filter: /[\\/]runner[\\/]instruction\.js$/ }, ({ path }) => {
            const contents = readFileSync(path, 'utf8')
            if (version !== '7.57.0' || contents.split(source).length !== 2)
              throw Error('Review Postman Runtime instruction scheduling before updating the CLI build.')
            return { contents: contents.replace(source, 'setImmediate(callback.bind(...args));') }
          })
        },
      },
    ],
  })
  copyFileSync(join(root, 'LICENSE.md'), 'build/runtime-LICENSE.txt')
}
