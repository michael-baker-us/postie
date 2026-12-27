import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'

// Scale Postie's design dimensions with the root font size. Pointer positions,
// editor measurements and one-pixel borders stay in viewport pixels.
const appUnits: import('postcss').Plugin = {
  postcssPlugin: 'postie-app-units',
  Once(root) {
    if (!root.source?.input.file?.replaceAll('\\', '/').endsWith('/src/style.css')) return
    const relative = (value: string) =>
      value.replace(/(\d+(?:\.\d+)?)px\b/g, (length, pixels) =>
        Number(pixels) <= 1 ? length : Number(pixels) / 16 + 'rem',
      )
    root.walkDecls((declaration) => {
      declaration.value = relative(declaration.value)
    })
    root.walkAtRules('container', (rule) => {
      rule.params = relative(rule.params)
    })
  },
}

export default defineConfig({
  plugins: [
    !!process.env.POSTIE_COVERAGE && {
      name: 'postie-coverage',
      enforce: 'pre',
      async transform(code, id) {
        const path = id.replaceAll('\\', '/').replace(process.cwd().replaceAll('\\', '/') + '/', '')
        if (!/^src\/.*\.tsx?$/.test(path) && path !== 'server/resolveCapture.ts') return
        const { instrument } = await import('./scripts/instrument.ts')
        const result = instrument(path, code)
        return { code: result.code, map: JSON.stringify(result.map) }
      },
    },
    // Vite collects JavaScript notices. The fonts enter the build through CSS.
    {
      name: 'postie-licenses',
      apply: 'build',
      generateBundle() {
        const files = {
          'LICENSE.txt': 'LICENSE',
          'Swagger-Petstore-LICENSE.txt': 'docs/licenses/swagger-petstore.txt',
          'Inter-OFL.txt': 'node_modules/@fontsource-variable/inter/LICENSE',
          'JetBrains-Mono-OFL.txt': 'node_modules/@fontsource-variable/jetbrains-mono/LICENSE',
          'IBM-Plex-Sans-OFL.txt': 'node_modules/@fontsource-variable/ibm-plex-sans/LICENSE',
          'Source-Sans-3-OFL.txt': 'node_modules/@fontsource-variable/source-sans-3/LICENSE',
          'Fira-Code-OFL.txt': 'node_modules/@fontsource-variable/fira-code/LICENSE',
          'Source-Code-Pro-OFL.txt': 'node_modules/@fontsource-variable/source-code-pro/LICENSE',
          'Geist-OFL.txt': 'node_modules/@fontsource-variable/geist/LICENSE',
          'Roboto-OFL.txt': 'node_modules/@fontsource-variable/roboto/LICENSE',
          'Cascadia-Code-OFL.txt': 'node_modules/@fontsource-variable/cascadia-code/LICENSE',
          'Geist-Mono-OFL.txt': 'node_modules/@fontsource-variable/geist-mono/LICENSE',
          'IBM-Plex-Mono-OFL.txt': 'node_modules/@fontsource/ibm-plex-mono/LICENSE',
          'Roboto-Mono-OFL.txt': 'node_modules/@fontsource-variable/roboto-mono/LICENSE',
        }
        for (const [name, file] of Object.entries(files)) {
          this.emitFile({
            type: 'asset',
            fileName: 'assets/' + name,
            source: readFileSync(new URL(file, import.meta.url)),
          })
        }
      },
    },
    react(),
  ],
  css: { postcss: { plugins: [appUnits] } },
  server: {
    ws: false,
    hmr: false,
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/workspace/**',
        '**/*.environment.{json,yaml,yml}',
      ],
    },
  },
  build: {
    license: { fileName: 'assets/THIRD_PARTY_LICENSES.md' },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/(@codemirror\/lang-|@lezer\/)(html|xml|css)\//.test(id)) return 'markup'
          if (id.includes('/@codemirror/merge/')) return 'merge'
          if (id.includes('/@codemirror/') || id.includes('/@lezer/')) return 'editor'
        },
      },
    },
  },
})
