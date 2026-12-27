import { resolve } from 'node:path'
import { chmodSync } from 'node:fs'
import { build } from 'esbuild'

// npm installs inside node_modules cannot rely on Node's TypeScript support.
// Keep runtime packages external and embed the same offline report assets as Vite.
await build({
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
      name: 'postie-logo',
      setup(build) {
        build.onResolve({ filter: /^\/postie\.svg\?raw$/ }, () => ({
          path: resolve('public/postie.svg'),
        }))
      },
    },
  ],
})
chmodSync('build/postie.js', 0o755)
