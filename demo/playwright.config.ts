import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3388/postie/'
export default defineConfig({
  testDir: '.',
  outputDir: '../test-results/demo',
  use: { channel: 'chrome', baseURL },
  webServer: {
    command:
      'node node_modules/vite/bin/vite.js ' +
      (process.env.POSTIE_COVERAGE ? '--mode demo' : 'preview --outDir dist-demo') +
      ' --base /postie/ --host 127.0.0.1 --port 3388 --strictPort',
    cwd: '..',
    url: baseURL,
  },
})
