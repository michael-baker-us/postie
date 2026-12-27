import type { Options } from './options.ts'
import { stripVTControlCharacters } from 'node:util'
import { mask } from '../src/redaction.ts'

export const clean = (s: string) =>
  stripVTControlCharacters(mask(s)).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')
export function style(options: Options) {
  const ascii = options['disable-unicode']
  const colored =
    options.color === 'on' ||
    (options.color !== 'off' &&
      process.stdout.isTTY &&
      !process.env.NO_COLOR &&
      process.env.TERM !== 'dumb')
  const width = Math.min(110, process.stdout.columns || 90)
  const paint = (code: number, s: string) => (colored ? '\x1b[' + code + 'm' + s + '\x1b[0m' : s)
  const dim = (s: string) => paint(2, s)
  const clip = (s: string, n: number) => (s.length > n ? s.slice(0, Math.max(n - 3, 1)) + '...' : s)
  const mark = (state: string) =>
    state === 'Passed'
      ? paint(32, ascii ? 'PASS' : '✓')
      : state === 'Skipped'
        ? paint(33, ascii ? 'SKIP' : '–')
        : paint(31, ascii ? 'FAIL' : '✗')
  const bar = (fraction: number, size = 12) => {
    const blocks = Math.min(size, Math.round(fraction * size))
    return (ascii ? '#' : '━').repeat(blocks) + dim((ascii ? '-' : '─').repeat(size - blocks))
  }
  return {
    paint,
    dim,
    mark,
    clip,
    bar,
    width,
    sep: ascii ? '  |  ' : '  ·  ',
    rule: dim((ascii ? '-' : '─').repeat(width - 1)),
  }
}
