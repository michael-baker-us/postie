import { readFileSync, readdirSync } from 'node:fs'
import coverage from 'istanbul-lib-coverage'
import report from 'istanbul-lib-report'
import reports from 'istanbul-reports'
import { instrument } from './instrument.ts'

// Seed every source file, so a module that no test imports stays at zero.
const map = coverage.createCoverageMap({})
for (const dir of ['server', 'src']) {
  for (const entry of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (!/\.[jt]sx?$/.test(entry) || entry.endsWith('.d.ts')) continue
    const file = dir + '/' + entry.replaceAll('\\', '/')
    map.addFileCoverage(instrument(file, readFileSync(file, 'utf8')).coverage)
  }
}
for (const file of readdirSync('coverage/raw')) {
  if (file.endsWith('.json')) map.merge(JSON.parse(readFileSync('coverage/raw/' + file, 'utf8')))
}
const context = report.createContext({ dir: 'coverage', coverageMap: map })
for (const format of ['text', 'json', 'json-summary', 'html'] as const)
  reports.create(format).execute(context)

for (const file of map.files()) {
  const summary = map.fileCoverageFor(file).toSummary()
  const metrics: ('lines' | 'functions' | 'statements' | 'branches')[] = ['lines', 'functions']
  if (file.startsWith('server/') || process.argv.includes('--strict'))
    metrics.push('statements', 'branches')
  for (const metric of metrics) {
    const { total, covered } = summary[metric]
    if (covered < total) {
      console.error(`${file} has ${total - covered} uncovered ${metric} (100% required)`)
      process.exitCode = 1
    }
  }
}
