export async function parseRunData(name: string, contents: string): Promise<object[]> {
  const text = contents.replace(/^\uFEFF/, '')
  if (/\.json$/i.test(name)) {
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw Error('Invalid JSON. Use an array of objects, one per iteration.')
    }
    if (
      !Array.isArray(data) ||
      !data.length ||
      !data.every((row) => row && typeof row === 'object' && !Array.isArray(row))
    )
      throw Error('Choose a JSON file with a nonempty array of objects.')
    return data
  }
  if (!/\.csv$/i.test(name)) throw Error('Choose a .csv or .json data file.')

  // Keep the parser out of the initial app bundle and preserve CSV values as text.
  const { parse } = await import('csv-parse/browser/esm/sync')
  let records
  try {
    records = parse(text, { skip_empty_lines: true })
  } catch (error) {
    const { lines } = error as { lines: number }
    throw Error(`Check CSV line ${lines} for unmatched quotes or a different number of fields.`)
  }
  const [header, ...rows] = records
  if (!rows.length) throw Error('CSV needs a header and at least one data row.')
  const keys = header.map((key) => key.trim())
  if (keys.includes('') || new Set(keys).size !== keys.length)
    throw Error('Give each CSV column a unique, nonempty name.')
  return rows.map((row) => Object.fromEntries(keys.map((key, i) => [key, row[i]])))
}
