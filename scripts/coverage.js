import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Unit tests exercise the default server settings. Playwright supplies its own
// workspace and port, independently of the developer's Postie configuration.
delete process.env.PORT
delete process.env.POSTIE_HOME
rmSync('coverage/raw', { recursive: true, force: true })
mkdirSync('coverage/raw', { recursive: true })
function run(args, env) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } })
  if (result.error) throw result.error
  if (result.status !== 0) process.exitCode = 1
}
const hook = new URL('./collect.js', import.meta.url).href
run(['--test', 'tests/*.test.js'], {
  POSTIE_COVERAGE: '1',
  NODE_OPTIONS: [process.env.NODE_OPTIONS, '--import=' + hook].filter(Boolean).join(' '),
})
const playwright = fileURLToPath(import.meta.resolve('@playwright/test/cli'))
run([playwright, 'test'], { POSTIE_COVERAGE: '1' })
run([playwright, 'test', '--config', 'demo/playwright.config.js'], { POSTIE_COVERAGE: '1' })
await import('./report.js')
rmSync('coverage/raw', { recursive: true, force: true })
