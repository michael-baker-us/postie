import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type Package = { version: string; license?: string; dev?: boolean; optional?: boolean }
const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trimEnd()
const packages: Record<string, Package> = JSON.parse(read('package-lock.json')).packages
const root = JSON.parse(read('package.json'))
const write = process.argv.includes('--write')
const direct = { ...root.dependencies, ...root.devDependencies, ...root.optionalDependencies }

function output(file: string, content: string) {
  if (write) writeFileSync(file, content.trimEnd() + '\n')
  else if (read(file) !== content.trimEnd())
    throw Error(file + ' is stale. Run npm run notices and review the diff.')
}

function extract(file: string, pattern: RegExp) {
  const match = read(file).match(pattern)
  if (!match) throw Error('Review the notice in ' + file)
  return match[0]
}

// Some publishers put the grant in a README or a source header. Keep those
// exceptions explicit so an upstream change cannot silently erase a notice.
function texts(dir: string, name: string, version: string): string[] {
  const file = (path: string) => join(dir, path)
  const apache = () => read('docs/licenses/swagger-petstore.txt')
  if (name === 'assert-plus' || name === 'des.js')
    return [
      extract(
        file('README.md'),
        /(?:The MIT License \(MIT\)|This software is licensed under the MIT License)[\s\S]+/,
      ),
    ]
  if (name === 'stream-length')
    return [extract(file('README.md'), /\[WTFPL\].+/), read('docs/licenses/WTFPL.txt')]
  if (name === 'node-oauth1')
    return [extract(file('index.js'), /\/\*\s*\* Copyright 2008 Netflix[\s\S]*?\*\//), apache()]
  if (name === 'brotli')
    return [
      'brotli.js by Devon Govett. The package declares MIT without a separate copyright line.',
      'MIT License\n\n' + extract('LICENSE', /Permission is hereby granted[\s\S]+/),
      extract(file('dec/decode.js'), /\/\* Copyright 2013 Google[\s\S]*?\*\//),
      apache(),
    ]

  // npm installs only the current platform's binaries. The corresponding
  // parent packages publish the common terms for all of their targets.
  const parent = name.startsWith('@esbuild/') ? 'esbuild' : name.startsWith('@rollup/') ? 'rollup' : ''
  if (parent) {
    const source = 'node_modules/' + parent
    if (packages[source].version !== version) throw Error('Review platform license for ' + name)
    const common = read(source + '/LICENSE.md')
    if (existsSync(file('LICENSE.md')) && read(file('LICENSE.md')) !== common)
      throw Error('Platform terms differ for ' + name)
    return [common]
  }
  if (name === 'fsevents') {
    const saved = read('docs/licenses/fsevents-' + version + '.txt')
    if (existsSync(file('LICENSE')) && saved !== read(file('LICENSE'))) throw Error('Review fsevents')
    return [saved]
  }

  const files = readdirSync(dir).filter((f) =>
    /^(?:mit-)?licen[cs]e\b|^notice\b|^third.?party.?notice|^copying\b/i.test(f),
  )
  if (name === 'playwright' || name === 'playwright-core') {
    for (const path of readdirSync(file('lib'), { recursive: true, encoding: 'utf8' }))
      if (path.endsWith('.LICENSE')) files.push('lib/' + path.replaceAll('\\', '/'))
  }
  if (name === 'ecc-jsbn') files.push('lib/LICENSE-jsbn')
  if (name === 'js-md4') files.push('doc/scripts/prettify/Apache-License-2.0.txt')
  const result = files.sort().map((f) => read(file(f)))
  if (!result.length || result.some((t) => !t)) throw Error('Missing notice for ' + name)
  if (name === 'postman-runtime' && existsSync(file('lib/authorizer/ntlm-message.js'))) {
    result.push(
      extract(
        file('lib/authorizer/ntlm-message.js'),
        /Copyright \(c\) 2013 Sam Decrock[^\n]+\n.*All rights reserved\./,
      ),
    )
  }
  if (name === 'postman-sandbox') {
    if (!read('docs/licenses/sandbox.txt').includes('postman-sandbox@' + version))
      throw Error('Review the embedded sandbox packages for ' + version)
    result.push(extract(file('lib/vendor/sugar.js'), /^\/\*[\s\S]*?\*\//))
    result.push(extract(file('lib/sandbox/index.js'), /^\/\*\*[\s\S]*?\*\//))
  }
  if (name === '@faker-js/faker') {
    result.push(extract(file('vendor/mersenne.js'), /\/\*\s+A C-program[\s\S]*?\*\//))
    result.push(extract(file('vendor/user-agent.js'), /^\/\*[\s\S]*?\*\//))
  }
  if (name === 'httpntlm') result.push(extract(file('README.md'), /Copyright \(c\) Sam Decrock[\s\S]*/))
  return result
}

const inventory = new Map<string, string[]>()
const documents = { dependencies: new Map<string, string[]>(), tooling: new Map<string, string[]>() }
for (const dir of Object.keys(packages).sort()) {
  if (!dir) continue
  const pkg = packages[dir]
  const name = dir.split('node_modules/').at(-1)!
  const id = name + '@' + pkg.version
  if (existsSync(join(dir, 'package.json'))) {
    const installed = JSON.parse(read(join(dir, 'package.json')))
    if (
      installed.name !== name ||
      installed.version !== pkg.version ||
      installed.license !== pkg.license
    )
      throw Error('Installed package differs from lockfile at ' + dir + '. Run npm ci.')
  }
  const license = pkg.license ?? (['httpntlm', 'stack-trace'].includes(name) ? 'MIT' : null)
  if (!license) throw Error('Review license for ' + id)
  const scope = pkg.dev ? 'Development' : pkg.optional ? 'Optional' : 'Runtime'
  const level = Object.hasOwn(direct, name) && dir === 'node_modules/' + name ? 'direct' : 'transitive'
  const group = scope + ' · ' + level + ' · ' + license
  if (!inventory.has(group)) inventory.set(group, [])
  inventory.get(group)!.push(id)
  const doc = pkg.dev ? documents.tooling : documents.dependencies
  for (const text of texts(dir, name, pkg.version)) {
    if (!doc.has(text)) doc.set(text, [])
    doc.get(text)!.push(id)
  }
}

for (const [section, doc] of Object.entries(documents)) {
  const notices = [...doc].map(([text, ids]) => ids.join(', ') + '\n\n' + text.replace(/[ \t]+$/gm, ''))
  output(
    'docs/licenses/' + section + '.txt',
    'Generated by npm run notices from package-lock.json and published package files.\n\n' +
      notices.join('\n\n' + '='.repeat(72) + '\n\n'),
  )
}
output('docs/licenses/lucide.txt', read('node_modules/lucide-react/LICENSE'))
const file = 'THIRD_PARTY_NOTICES.md'
const marker = '<!-- Generated by npm run notices -->'
const [intro, previous] = read(file).split(marker)
if (previous === undefined) throw Error('Missing inventory marker in ' + file)
const groups = [...inventory.keys()].sort().map(
  (group) =>
    '### ' +
    group +
    '\n\n' +
    inventory
      .get(group)!
      .sort()
      .map((id) => '- `' + id + '`')
      .join('\n'),
)
output(file, intro + marker + '\n\n' + groups.join('\n\n'))
console.log('Checked ' + (Object.keys(packages).length - 1) + ' locked packages.')
