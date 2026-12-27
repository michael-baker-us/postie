declare global {
  interface Window {
    slow: number[]
  }
  interface Performance {
    memory: { usedJSHeapSize: number }
  }
}
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

export async function browserChecks(
  origin: string,
  count: number,
  measure: <T>(key: string, fn: () => Promise<T>) => Promise<T>,
  run: boolean,
) {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue()
      errors.push('Unexpected external request')
      return route.abort()
    })
    await page.addInitScript(() => {
      window.slow = []
      new PerformanceObserver((list) => {
        for (const task of list.getEntries()) window.slow.push(task.duration)
      }).observe({ type: 'longtask' })
    })
    const paint = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
    const step = (key: string, fn: () => Promise<unknown>) =>
      measure(key, async () => {
        await fn()
        await paint()
      })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const target = 'Lookup ' + String(count - 1).padStart(6, '0')
    const last = '[data-tree-id="case-' + (count - 1) + '"]'
    const row = page.locator('.tree' + last)
    async function verifyScroll(container: string, n: number) {
      if (count > 400) assert.ok(n <= Math.ceil(count / 100) + 110, 'Too many rendered rows: ' + n)
      const list = page.locator(container)
      if (await list.evaluate((el) => el.scrollHeight <= el.clientHeight)) return
      for (const ratio of [0.5, 1, 0, 1]) {
        await list.evaluate((el, r) => {
          el.scrollTop = (el.scrollHeight - el.clientHeight) * r
        }, ratio)
        await paint()
        await page.waitForFunction(
          ({ container, ratio, last }) => {
            const host = document.querySelector(container)!
            const box = host.getBoundingClientRect()
            const y = ratio === 1 ? box.bottom - 12 : box.top + 12
            const hit = document.elementFromPoint(box.left + 40, y)?.closest('[data-tree-id]')
            return hit && host.contains(hit) && (ratio !== 1 || hit.matches(last))
          },
          { container, ratio, last },
        )
      }
    }
    await step('workspaceReady', async () => {
      await page.goto(origin)
      await page.locator('[data-tree-id="fixture"]').waitFor()
    })
    const header = page.locator('header .search input')
    await step('search', async () => {
      await header.click()
      await header.fill(target)
      await page.locator('#popup-search [role="option"]').filter({ hasText: target }).first().waitFor()
    })
    await header.press('Escape')
    const filter = page.locator('aside .filter input')
    await step('filterOne', async () => {
      await filter.fill(target)
      await row.waitFor()
    })
    await step('open', async () => {
      await row.click()
      await page.locator('.filetab.current').filter({ hasText: target }).waitFor()
    })
    await step('filterAll', async () => {
      await filter.fill('Lookup')
      await page.locator('.tree[data-tree-id="case-0"]').waitFor()
    })
    const treeRows = await page.locator('.tree').count()
    await verifyScroll('.treeview', treeRows)
    await step('clear', () => filter.fill(''))
    const url = page.getByLabel('Request URL')
    const original = await url.inputValue()
    const changed = original + '&draft=1'
    await step('edit', () => url.fill(changed))
    await step('undo', () => button('Undo').click())
    assert.equal(await url.inputValue(), original)
    await step('redo', () => button('Redo').click())
    assert.equal(await url.inputValue(), changed)
    await button('Undo').click()
    assert.equal(await url.inputValue(), original)
    await button('Runner').click()
    await button('New configuration').click()
    const collection = page.getByRole('combobox', { name: 'Collection', exact: true })
    await collection.click()
    await step('runnerSetup', async () => {
      await page.getByRole('option', { name: 'Benchmark', exact: true }).click()
      await page
        .locator('.runOrderHead .runCount')
        .getByText(count + ' / ' + count, { exact: true })
        .waitFor()
    })
    const all = page.getByLabel('Select all requests')
    await step('runnerToggle', async () => {
      await all.uncheck()
      await all.check()
      assert.equal(await page.locator('.runOrderHead .runCount').textContent(), count + ' / ' + count)
    })
    const snapshot = () =>
      page.evaluate(() => ({
        nodes: document.getElementsByTagName('*').length,
        longTasks: window.slow.length,
        worstTask: Math.max(0, ...window.slow),
        heapMiB: Math.round(performance.memory.usedJSHeapSize / 1048576),
      }))
    type Snapshot = Awaited<ReturnType<typeof snapshot>>
    const stats: Snapshot & { runnerRows: number; results?: Snapshot & { rows: number } } = {
      runnerRows: await page.locator('.runRow').count(),
      ...(await snapshot()),
    }
    await verifyScroll('.sequence .scroll', stats.runnerRows)
    const checkbox = page.locator('.runRow' + last + ' label input').first()
    await checkbox.uncheck()
    assert.equal(await page.locator('.runOrderHead .runCount').textContent(), count - 1 + ' / ' + count)
    await checkbox.check()
    if (run) {
      await page.evaluate(() => {
        window.slow = []
      })
      await step('browserRun', async () => {
        await button('Run Benchmark').click()
        const status = page.locator('.runStatus [role="status"]').filter({ hasNotText: 'Running' })
        await status.waitFor({ timeout: 1800000 })
        assert.equal(await status.textContent(), 'Run complete')
      })
      const passed = page.locator('.runFilters button').filter({ hasText: 'Passed' })
      assert.equal(await passed.locator('span').textContent(), String(count))
      const items = page.locator('.runItem')
      stats.results = { rows: await items.count(), ...(await snapshot()) }
      assert.equal(stats.results.rows, Math.min(100, count))
      if (count > 100) await button('Last page').click()
      assert.equal(await items.last().locator('strong').textContent(), target)
    }
    assert.deepEqual(errors, [])
    return { treeRows, ...stats }
  } finally {
    await browser.close()
  }
}
