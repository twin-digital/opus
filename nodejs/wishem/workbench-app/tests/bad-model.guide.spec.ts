// Runs step 4 of the test guide of the change 1663-start-with-bad-model on the server `--bad-model`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

const root = join(import.meta.dirname, '..')
const fixture = join(root, 'tests', 'fixtures', 'problems', 'model', 'state.json')

/**
 * The limits: each wait is 10 seconds (expected 2 seconds), the load after the repair is 5 seconds (the limit of the
 * requirement), and the test is 90 seconds.
 */
const WAIT = 10_000
const LOAD = 5_000
test.setTimeout(90_000)
const expect = baseExpect.configure({ timeout: WAIT })

const MESSAGE = 'The model on the disk is not correct'
const REASON = 'Run is not available: the model of the product on the disk is not correct.'

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const model = (page: Page) => page.getByRole('combobox', { name: 'Model' })
const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) })
const table = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ }).getByRole('grid', { name: 'Problems' })
const cells = (row: Locator) => row.getByRole('gridcell')

test('step 4: a product model that is not correct is held, and a repair loads it with no reload', async ({ page }) => {
  const answer = await fetch(`${e2eUrl('bad-model')}/__bad-model-folders`, { signal: AbortSignal.timeout(WAIT) })
  const { product } = (await answer.json()) as { product: string }
  const edits = await mkdtemp(join(root, '.e2e-bad-model-edit-'))
  try {
    await page.goto(`${e2eUrl('bad-model')}/`)
    await page.evaluate(() => {
      ;(window as unknown as { __kept: boolean }).__kept = true
    })

    // 1. The select Model, the callout, the button, and no list.
    await expect(model(page)).toHaveText('Game')
    await expect(page.getByText(MESSAGE, { exact: true })).toBeVisible()
    const show = page.getByRole('button', { name: 'Show problems' })
    await expect(show).toBeVisible()
    await expect(entities(page)).toHaveCount(0)

    // 2. Run is disabled, and its description is the reason line.
    await expect(status(page)).toHaveText('Stopped')
    await expect(control(page, 'Run')).toHaveAttribute('aria-disabled', 'true')
    await expect(control(page, 'Run')).toHaveAccessibleDescription(REASON)

    // 3. Show problems selects the tab Problems and moves the focus to it.
    await show.click()
    await expect(tab(page, 'Problems')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(page, 'Problems')).toBeFocused()
    await expect(table(page).locator('tbody tr')).toHaveCount(2)
    const row = cells(table(page).locator('tbody tr').nth(0))
    await expect(row.nth(0)).toHaveText('Error')
    await expect(row.nth(2)).toHaveText('state.json')
    await expect(row.nth(3)).toHaveText('18:5')
    await expect(cells(table(page).locator('tbody tr').nth(1)).nth(0)).toHaveText('Message')
    await expect(tab(page, 'Problems')).toContainText('1 error')

    // 4. The workbench model shows its own entities, and Game shows the callout again.
    await model(page).click()
    await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click()
    await expect(page.getByText('These are the entities of the workbench itself.')).toBeVisible()
    await expect(entities(page)).toBeVisible()
    await expect(page.getByText(MESSAGE, { exact: true })).toHaveCount(0)
    await model(page).click()
    await page.getByRole('option', { name: 'Game', exact: true }).click()
    await expect(page.getByText(MESSAGE, { exact: true })).toBeVisible()

    // 5. A save of the fixture file loads the model in 5 seconds, with no reload.
    const temporary = join(edits, 'state.edit')
    await writeFile(temporary, await readFile(fixture, 'utf8'))
    await rename(temporary, join(product, 'state.json'))
    await expect(entities(page).getByRole('listitem')).toHaveCount(2, { timeout: LOAD })
    await expect(page.getByText(MESSAGE, { exact: true })).toHaveCount(0)
    await expect(table(page).locator('tbody tr')).toHaveCount(0, { timeout: LOAD })
    await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true', { timeout: LOAD })
    await expect(page.getByText(REASON)).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true)
    await control(page, 'Run').click()
    await expect(status(page)).toHaveText('Running')

    // 6. No text of the page holds the folder.
    expect(await page.locator('body').innerText()).not.toContain(product)
  } finally {
    await rm(edits, { recursive: true, force: true })
  }
})
