export function select<T extends { id: string; name: string }>(
  entries: T[],
  selector: string,
  type: string,
) {
  const byID = entries.find((n) => n.id === selector)
  if (byID) return byID
  const matches = entries.filter((n) => n.name === selector)
  if (matches.length > 1)
    throw Error('Multiple ' + type + 's named ' + selector + '. Use an ID from the list.')
  if (!matches.length)
    throw Error('Unknown ' + type + ' "' + selector + '". Check the list of saved entries.')
  return matches[0]
}
