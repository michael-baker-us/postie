import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { marked } from 'marked'

const files = ['.', 'docs', '.github', '.github/ISSUE_TEMPLATE'].flatMap((dir) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(dir, name)),
)
const headings = new Map<string, Set<string>>()
const links: [string, string][] = []
for (const file of files) {
  const source = readFileSync(file, 'utf8')
  const ids = new Set<string>()
  marked.walkTokens(marked.lexer(source), (token) => {
    if (token.type === 'heading')
      ids.add(
        token.text
          .toLowerCase()
          .replace(/[^\p{L}\p{N} _-]/gu, '')
          .replaceAll(' ', '-'),
      )
    if (token.type === 'link' || token.type === 'image') links.push([file, token.href])
  })
  headings.set(file, ids)
  for (const match of source.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) links.push([file, match[1]])
}
let count = 0
for (const [source, href] of links) {
  const [path, fragment] = decodeURI(href).split('#')
  const repo = 'https://github.com/michael-baker-us/postie/blob/main/'
  if (!path.startsWith(repo) && /^https?:/.test(path)) continue
  const target = path.startsWith(repo)
    ? path.slice(repo.length)
    : path
      ? join(dirname(source), path)
      : source
  if (!existsSync(target) || (fragment && !headings.get(normalize(target))?.has(fragment))) {
    console.error(source + ' has a broken link to ' + href)
    process.exitCode = 1
  }
  count++
}
console.log('Checked ' + count + ' local links and images across ' + files.length + ' Markdown files.')
