import type { Result, Row } from '../../model'
import { displaySize, methods } from '../../model'
import { outcome } from '../metrics'

// All runtime text, including test names and error messages, is untrusted.
// Never insert a response as markup, even when its content type is HTML.
const sensitive =
  /authorization|cookie|token|password|passwd|secret|api[-_]?key|signature|session[-_]?id|^key$/i
const hidden = '[redacted]'

function mask(value: string) {
  return value
    .replace(/(https?:\/\/)[^/\s@]+@/gi, '$1[redacted]@')
    .replace(/\b(Bearer|Basic)\s+[^\s"',;]+/gi, '$1 [redacted]')
    .replace(/(^|[?&#;\s])([^?&#;=\s]+)=([^&#;\s]*)/g, (match, prefix, key) =>
      sensitive.test(key) ? prefix + key + '=' + hidden : match,
    )
}

export function text(value: string) {
  return mask(String(value ?? ''))
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function body(raw: string | null) {
  if (raw === null) return '<p>Body omitted · 300 KB or larger</p>'
  if (!raw) return '<p>Empty body</p>'
  let value = raw
  try {
    value = JSON.stringify(
      JSON.parse(raw),
      function (key, v) {
        // The runner serializes form fields as {key, value} pairs.
        if (key === 'value' && typeof this.key === 'string' && sensitive.test(this.key)) return hidden
        return sensitive.test(key) ? hidden : v
      },
      2,
    )
  } catch {
    // Keep plain text, XML, CSV and malformed JSON readable.
  }
  return (
    '<div class="payload"><button class="copy link">Copy body</button><pre>' +
    text(value) +
    '</pre></div>'
  )
}

function headers(rows: Row[]) {
  if (!rows.length) return '<p>No headers</p>'
  const lines = rows.map(
    ({ key, value, secret }) =>
      `<dt>${text(key)}</dt><dd>${secret || sensitive.test(key) ? hidden : text(value)}</dd>`,
  )
  return `<details class="headers"><summary>Headers (${rows.length})</summary><dl>${lines.join('')}</dl></details>`
}

function exchange(r: Result) {
  if (r.skipped) return '<p>Request skipped</p>'
  const request = r.requestDetails
  const sent = request
    ? headers(request.headers) + body(request.body)
    : r.url
      ? '<p>Request details not retained</p>'
      : '<p>No request sent</p>'
  const response = !r.code
    ? '<p>No response received</p>'
    : r.responseHidden
      ? '<p>Response details not retained</p>'
      : headers(r.headers) + body(r.bodyOmitted ? null : r.body)
  return `<div class="exchange">
    <section><h3>Request</h3>${sent}</section>
    <section class="response"><h3>Response · ${Number(r.code) || '–'} ${text(r.status || '')} ${r.bytes == null ? '' : ' · ' + displaySize(r.bytes)}</h3>${response}</section>
  </div>`
}

export function method(r: Result) {
  const verb = methods.includes(r.method) ? r.method : ''
  return `<b class="method ${verb}">${text(r.method)}</b>`
}

export function entry(
  r: Result,
  number: number,
  path: string,
  max: number,
  request: number,
  attempt: number,
) {
  const state = outcome(r)
  const passed = r.tests.filter((test) => test.passed && !test.skipped).length
  const tests = r.tests.map((test) => {
    const status = test.skipped ? 'Skipped' : test.passed ? 'Passed' : 'Failed'
    return `<li><b class="${status}">${status}</b> ${text(test.name)}
      ${test.error ? '<pre class="failure">' + text(test.error) + '</pre>' : ''}</li>`
  })
  const timing =
    !r.skipped && Number.isFinite(r.ms)
      ? `<meter aria-hidden="true" min="0" max="${max}" value="${r.ms}"></meter>${r.ms} ms`
      : '–'
  return `<details class="entry" data-request="${request}" data-state="${state}" data-iteration="${Number(r.iteration)}">
    <summary>
      <span class="number">${number}</span>
      ${method(r)}
      <span class="target"><small>${text(path)}</small><strong>${text(r.name)}</strong>${attempt > 1 ? '<small>Attempt ' + attempt + '</small>' : ''}</span>
      <small class="testCount">${tests.length ? passed + '/' + tests.length : '–'}</small>
      <span class="badge ${state}">${state === 'Errors' ? 'Error' : state}</span>
      <span>${Number(r.code) || '–'}</span><span class="time">${timing}</span>
    </summary>
    <div class="detail">
      <div class="endpoint"><code>${text(r.url)}</code>${r.url ? '<button class="copy link">Copy URL</button>' : ''}</div>
      ${r.error ? '<pre class="failure">' + text(r.error) + '</pre>' : ''}
      ${tests.length ? '<ul>' + tests.join('') + '</ul>' : ''}
      ${exchange(r)}
      ${r.logs.length ? '<details class="logs"><summary>Console (' + r.logs.length + ')</summary><pre>' + text(r.logs.join('\n')) + '</pre></details>' : ''}
    </div>
  </details>`
}
