import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { browserLicenses, distributionNotice } from './licenses.ts'

const read = (path: string) => readFileSync(path, 'utf8')
const manifest = JSON.parse(read('package.json'))
const notice = distributionNotice()
const lock = JSON.parse(read('package-lock.json'))
for (const pkg of Object.values<{ resolved?: string }>(lock.packages)) {
  if (!pkg.resolved) continue
  const url = new URL(pkg.resolved)
  assert(
    url.origin === 'https://registry.npmjs.org' && !url.username && !url.password && !url.search,
    'Review non-public package sources before distributing the lockfile',
  )
}
function same(path: string, source: string) {
  assert(readFileSync(path).equals(readFileSync(source)), 'Unexpected contents in ' + path)
}

const licensed = Object.values(browserLicenses)
for (const name of Object.keys(manifest.dependencies)) {
  if (name.startsWith('@fontsource'))
    assert(licensed.includes('node_modules/' + name + '/LICENSE'), 'Missing font notice for ' + name)
}
for (const dir of ['dist', 'dist-demo']) {
  for (const [name, file] of Object.entries(browserLicenses)) same(dir + '/assets/' + name, file)
  assert(read(dir + '/assets/THIRD_PARTY_NOTICES.txt') === notice, 'Stale notices in ' + dir)
  const licenses = read(dir + '/assets/THIRD_PARTY_LICENSES.md')
  for (const pkg of ['lucide-react', 'react-dom', '@codemirror/view', 'csv-parse', 'marked', 'yaml']) {
    assert(licenses.includes('## ' + pkg + ' - '), 'Missing bundled license for ' + pkg + ' in ' + dir)
  }
  assert.deepEqual(readdirSync(dir).sort(), ['assets', 'index.html', 'postie.svg'])
}
same('build/LICENSE.txt', 'LICENSE')
same('build/runtime-LICENSE.txt', 'node_modules/postman-runtime/LICENSE.md')
assert(read('build/THIRD_PARTY_NOTICES.txt') === notice, 'Rebuild the CLI notices')
assert(read('build/runtime.cjs').includes('Bundled by Postie with immediate instruction scheduling.'))

// Inspect the real archive without launching another build or publishing anything.
const temp = mkdtempSync(join(tmpdir(), 'postie-package-'))
try {
  const [archive] = JSON.parse(
    execFileSync(
      process.execPath,
      [process.env.npm_execpath!, 'pack', '--ignore-scripts', '--json', '--pack-destination', temp],
      { encoding: 'utf8' },
    ),
  )
  const names = new Set<string>(archive.files.map((entry: { path: string }) => entry.path))
  for (const path of names) {
    assert(
      !/(^|\/)(workspace|\.local|environments|\.env[^/]*|\.npmrc|node_modules|test-results|coverage)(\/|$)|\.(pem|key|pfx|har|tgz|zip)$/i.test(
        path,
      ),
      'Private or generated input in archive: ' + path,
    )
  }
  for (const path of ['package.json', 'README.md', 'LICENSE', ...manifest.files]) {
    if (!path.includes('*') && path !== 'docs/licenses' && path !== 'dist')
      assert(names.has(path), 'Missing ' + path)
  }
  for (const dir of ['dist', 'docs/licenses']) {
    for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      const path = join(file.parentPath, file.name).replaceAll('\\', '/')
      if (file.isFile()) assert(names.has(path), 'Missing ' + path)
    }
  }
  for (const dir of ['docs/images', 'docs/images/help']) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.png')))
      assert(names.has(dir + '/' + file), 'Missing documentation image ' + file)
  }
  for (const file of readdirSync('build').filter((f) => f.startsWith('postie-chunk-')))
    assert(names.has('build/' + file), 'Missing CLI chunk ' + file)
  execFileSync('tar', ['-xzf', join(temp, archive.filename), '-C', temp])
  same(join(temp, 'package/build/package-lock.json'), 'package-lock.json')
  for (const file of [
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
    'build/runtime-LICENSE.txt',
    'build/THIRD_PARTY_NOTICES.txt',
    'docs/licenses/dependencies.txt',
    'docs/licenses/tooling.txt',
    'docs/licenses/sandbox.txt',
  ])
    same(join(temp, 'package', file), file)
  assert.equal(
    execFileSync(process.execPath, [join(temp, 'package/build/postie.js'), '--version'], {
      encoding: 'utf8',
    }).trim(),
    manifest.version,
  )
  console.log('Verified browser builds and ' + archive.filename + ' (' + names.size + ' files).')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
