import react from '@vitejs/plugin-react'
export default {
  plugins: [react()],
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
