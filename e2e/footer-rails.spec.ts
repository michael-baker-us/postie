import type { Page } from '@playwright/test'
import { expect, test } from './test'
import { newConfiguration } from './runner'

const rail = (page: Page, name: string) => page.locator('nav').getByRole('button', { name, exact: true })
const control = (page: Page, name: string) => page.locator(`footer [data-footer="${name}"]`)
const shortcut = (page: Page, digit: number) => page.keyboard.press('ControlOrMeta+Alt+Digit' + digit)
const divider = (page: Page) => page.getByRole('separator', { name: 'Resize request and response' })

for (const section of ['Collections', 'Environments', 'Runner', 'Specs', 'History']) {
  test('footer controls while browsing ' + section + ' with its own tab strip', async ({ page }) => {
    await page.goto('/')
    const url = page.getByLabel('Request URL')
    const original = await url.inputValue()
    if (section !== 'Collections') await rail(page, section).click()
    const button = (name: string) => control(page, name)
    const collections = section === 'Collections'
    for (const name of ['view', 'preview']) await expect(button(name)).toHaveCount(Number(collections))
    await shortcut(page, 2)
    await shortcut(page, 3)
    if (collections) {
      await expect(button('view')).toHaveAccessibleName('Show all folders')
      await expect(button('preview')).toHaveAttribute('aria-pressed', 'true')
    }
    if (collections) {
      await button('grouping').click()
      await expect(page.locator('.tabGroup')).toHaveAccessibleName('Storefront API tab group, 3 tabs')
      await shortcut(page, 4)
      await expect(page.locator('.tabGroup')).toHaveCount(2)
      await shortcut(page, 4)

      await button('orientation').click()
      await expect(divider(page)).toHaveAttribute('aria-orientation', 'vertical')
      await divider(page).press('ArrowRight')
      const manual = (await divider(page).getAttribute('aria-valuenow'))!
      await button('ratio').click()
      await expect(divider(page)).toHaveAttribute('aria-valuenow', '50')
      await shortcut(page, 7)
      await expect(divider(page)).toHaveAttribute('aria-valuenow', manual)
      await shortcut(page, 6)
      await expect(divider(page)).toHaveAttribute('aria-orientation', 'horizontal')
    } else {
      for (const name of ['grouping', 'orientation', 'ratio']) await expect(button(name)).toHaveCount(0)
      for (const digit of [4, 6, 7]) await shortcut(page, digit)
      await expect(url).toHaveCount(0)
    }
    await button('console').click()
    await expect(page.locator('.console')).toBeVisible()
    await shortcut(page, 5)
    await expect(page.locator('.console')).toBeHidden()
    await button('workspace').click()
    await expect(page.getByRole('dialog', { name: 'Local workspace' })).toBeVisible()
    await page.keyboard.press('Escape')
    await shortcut(page, 9)
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
    await page.keyboard.press('Escape')
    await button('size').click()
    await expect(page.locator('.app')).toHaveAttribute('data-size', 'Large')

    await button('sidebar').click()
    await expect(page.locator('aside')).toBeHidden()
    await expect(button('preview')).toHaveCount(0)
    await expect(button('view')).toHaveCount(0)
    await shortcut(page, 1)
    await expect(page.locator('nav')).toBeHidden()
    await shortcut(page, 1)
    await expect(rail(page, section)).toHaveAttribute('aria-current', 'true')
    if (!collections) await rail(page, 'Collections').click()
    await expect(url).toHaveValue(original)
    await expect(button('grouping')).toHaveAccessibleName('Group tabs by collection')
    await expect(button('view')).toHaveAccessibleName(
      collections ? 'Show all folders' : 'Show collections only',
    )
    await expect(button('preview')).toHaveAttribute('aria-pressed', String(collections))
  })
}

test('split controls follow the editor across tools, non-request tabs and the empty state', async ({
  page,
}) => {
  await page.goto('/')
  const layout = page.getByRole('group', { name: 'Request and response layout' })
  const request = page.locator('.filetab').filter({ hasText: 'Get all products' })
  async function noSplit() {
    await expect(layout).toHaveCount(0)
    await expect(divider(page)).toHaveCount(0)
    await shortcut(page, 6)
    await shortcut(page, 7)
  }
  await control(page, 'orientation').click()
  await divider(page).press('ArrowRight')
  const ratio = (await divider(page).getAttribute('aria-valuenow'))!
  await newConfiguration(page)
  await noSplit()
  await rail(page, 'Specs').click()
  await expect(page.getByRole('region', { name: 'Collection Runner' })).toBeHidden()
  await noSplit()
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  await noSplit()
  await page.reload()
  await expect(page.getByRole('region', { name: 'API specifications' })).toBeVisible()
  await noSplit()
  await rail(page, 'Environments').click()
  await page.locator('aside .tree').getByText('Development').click()
  await noSplit()
  await rail(page, 'Collections').click()
  for (const name of ['Storefront API', 'Products']) {
    await page.getByRole('button', { name: 'Actions for ' + name, exact: true }).click()
    await page.locator('.treeMenu').getByText('Open', { exact: true }).click()
    await noSplit()
  }
  await request.click()
  await expect(divider(page)).toHaveAttribute('aria-orientation', 'vertical')
  await expect(divider(page)).toHaveAttribute('aria-valuenow', ratio)
  await expect(layout).toBeVisible()
  await request.click({ button: 'right' })
  await page.getByRole('button', { name: 'Close all tabs', exact: true }).click()
  await expect(rail(page, 'Collections')).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('main .empty h2')).toHaveText('Postie')
  await noSplit()
})

test('the Keep tabs open tour step reveals Collections from another rail section', async ({ page }) => {
  await page.goto('/')
  await rail(page, 'History').click()
  await page.getByRole('button', { name: 'Guided tour' }).click()
  const tour = page.getByRole('dialog', { name: 'Postie tour' })
  await tour.getByRole('button', { name: 'All steps' }).click()
  await tour.getByRole('button', { name: /Keep tabs open/ }).click()
  await tour.getByRole('button', { name: 'Show collections' }).click()
  await expect(rail(page, 'Collections')).toHaveAttribute('aria-current', 'true')
  await expect(control(page, 'preview')).toBeVisible()
  await expect(tour).toContainText('Off ·')
})
