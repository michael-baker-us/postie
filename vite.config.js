import react from '@vitejs/plugin-react'

// Scale Postie's design dimensions with the root font size. Pointer positions,
// editor measurements and one-pixel borders stay in viewport pixels.
const appUnits = {
  postcssPlugin: 'postie-app-units',
  Once(root) {
    if (!root.source.input.file?.replaceAll('\\', '/').endsWith('/src/style.css')) return
    const relative = (value) =>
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

export default {
  plugins: [react()],
  css: { postcss: { plugins: [appUnits] } },
  server: {
    ws: false,
    hmr: false,
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/workspace/**', '**/*.environment.json'],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/(@codemirror\/lang-|@lezer\/)(html|xml|css)\//.test(id)) return 'markup'
          if (id.includes('/@codemirror/') || id.includes('/@lezer/')) return 'editor'
        },
      },
    },
  },
}
