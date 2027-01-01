import { resolve } from 'node:path'
import { chmodSync, copyFileSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { buildRuntime } from './build-runtime.ts'
import { distributionNotice } from './licenses.ts'

await buildRuntime()
copyFileSync('LICENSE', 'build/LICENSE.txt')
// npm pack excludes the root package-lock.json. Keep a copy for standalone installs.
copyFileSync('package-lock.json', 'build/package-lock.json')
writeFileSync('build/THIRD_PARTY_NOTICES.txt', distributionNotice())

// npm installs inside node_modules cannot rely on Node's TypeScript support.
// Keep npm dependencies external to the app bundle and embed the same offline report assets as Vite.
const { metafile } = await build({
  splitting: true,
  metafile: true,
  chunkNames: 'postie-chunk-[hash]',
  entryPoints: { postie: 'cli/index.ts', worker: 'server/worker.ts' },
  outdir: 'build',
  platform: 'node',
  target: 'node22',
  format: 'esm',
  bundle: true,
  packages: 'external',
  loader: { '.css': 'text', '.svg': 'text' },
  plugins: [
    {
      name: 'postie-assets',
      setup(build) {
        build.onResolve({ filter: /\/LICENSE\?raw$/ }, () => ({
          path: resolve('LICENSE'),
          namespace: 'license',
        }))
        build.onLoad({ filter: /.*/, namespace: 'license' }, () => ({
          contents: readFileSync('LICENSE'),
          loader: 'text',
        }))
        build.onResolve({ filter: /^postman-runtime$/ }, () => ({
          path: './runtime.cjs',
          external: true,
        }))
        build.onResolve({ filter: /^\/postie\.svg\?raw$/ }, () => ({
          path: resolve('public/postie.svg'),
        }))
      },
    },
  ],
})
chmodSync('build/postie.js', 0o755)
for (const name of readdirSync('build')) {
  if (/^postie-chunk-[A-Z0-9]+\.js$/.test(name) && !metafile.outputs['build/' + name])
    unlinkSync('build/' + name)
}
