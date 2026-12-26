import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { storage } from './storage.js'
import { exportFile } from './export.js'
import { globals } from './variables.js'

const origin = 'http://127.0.0.1:' + Number(process.env.PORT || 3210)
const home = path.resolve(
  process.env.POSTIE_HOME || fileURLToPath(new URL('../workspace', import.meta.url)),
)
const usage = `npm run newman -- --list
npm run newman -- <collection> [-e <environment or JSON path>] [Newman run options]
npm run export -- <collection> [-e <environment>]

Select saved entries by name or ID. Set POSTIE_HOME for another workspace.
Export writes to newman/ and replaces matching files. Environment files include plaintext secrets.`

function select(entries, selector, type) {
  const byID = entries.find((n) => n.id === selector)
  if (byID) return byID
  const matches = entries.filter((n) => n.name === selector)
  if (matches.length > 1)
    throw Error('Multiple ' + type + 's named ' + selector + '. Use an ID from --list.')
  if (!matches.length) throw Error('Unknown ' + type + ' "' + selector + '". See --list.')
  return matches[0]
}

function write(dir, node, portable) {
  const { filename, data } = exportFile(node, portable ? origin : undefined)
  const file = path.join(dir, filename)
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    fs.renameSync(temp, file)
  } finally {
    fs.rmSync(temp, { force: true })
  }
  return file
}

async function main(command, selector, ...flags) {
  if (!selector || ['--help', '-h'].includes(selector)) {
    console.log(usage)
    return selector ? 0 : 1
  }
  const { collections, environments } = storage(home, { readOnly: true }).load()
  if (selector === '--list') {
    for (const entry of [...collections, ...environments])
      console.log([entry.item ? 'collection' : 'environment', entry.id, entry.name].join('\t'))
    return 0
  }
  const collection = select(collections, selector, 'collection')
  let environment, environmentFile
  const args = []
  for (let i = 0; i < flags.length; i++) {
    const option = flags[i]
    if (option === '-e' || option === '--environment' || option.startsWith('--environment=')) {
      const value = option.startsWith('--environment=')
        ? option.slice('--environment='.length)
        : flags[++i]
      if (!value || value.startsWith('-') || environment || environmentFile)
        throw Error('Specify one environment after -e.')
      if (
        command === 'run' &&
        value.endsWith('.json') &&
        fs.statSync(value, { throwIfNoEntry: false })?.isFile()
      )
        environmentFile = path.resolve(value)
      else environment = select(environments, value, 'environment')
    } else args.push(option)
  }
  if (command === 'export') {
    if (args.length) throw Error(usage)
    const dir = 'newman'
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    if (!fs.lstatSync(dir).isDirectory()) throw Error('Invalid export directory')
    console.log(write(dir, collection, true))
    if (environment) {
      console.warn('Environment export includes plaintext values. Keep it out of Git.')
      console.log(write(dir, environment, true))
    }
    return 0
  }

  const dir = fs.mkdtempSync(path.join(tmpdir(), 'postie-newman-'))
  try {
    const cli = fileURLToPath(import.meta.resolve('newman/bin/newman.js'))
    const run = [cli, 'run', write(dir, collection, false)]
    if (environment) environmentFile = write(dir, environment, false)
    if (environmentFile) run.push('-e', environmentFile)
    for (const { key, value } of globals(origin)) run.push('--global-var', key + '=' + value)
    const child = spawn(process.execPath, [...run, ...args], { stdio: 'inherit' })
    // Let the child shut down before removing temporary credentials on cancellation.
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal))
    const [status, signal] = await once(child, 'close')
    return status ?? (signal === 'SIGINT' ? 130 : 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

try {
  process.exitCode = await main(...process.argv.slice(2))
} catch (error) {
  console.error('Postie:', error.message)
  process.exitCode = 1
}
