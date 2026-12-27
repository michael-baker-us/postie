import type { Locator } from '@playwright/test'

export async function visibleBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw Error('Expected a visible element to measure: ' + locator)
  return box
}
