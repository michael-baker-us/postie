export const sensitive =
  /authorization|cookie|token|credential|password|passwd|secret|api[-_]?key|signature|session[-_]?id|^key$/i
export const hidden = '[redacted]'

export function mask(value: string) {
  return value
    .replace(/(https?:\/\/)[^/\s@]+@/gi, '$1[redacted]@')
    .replace(/\b(Bearer|Basic)\s+[^\s"',;]+/gi, '$1 [redacted]')
    .replace(/(^|[?&#;\s])([^?&#;=\s]+)=([^&#;\s]*)/g, (match, prefix, key) =>
      sensitive.test(key) ? prefix + key + '=' + hidden : match,
    )
}
