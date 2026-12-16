// Runs the steps 1 to 9 of step 3 of the test guide of the change 1641-problems-filters on the server `--problem-filters`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'

/**
 * The limits: each wait is 5 seconds (expected about 1 second), and the test is 60 seconds.
 */
const WAIT = 5_000
const TEST_MS = 60_000
test.setTimeout(TEST_MS)
const expect = baseExpect.configure({ timeout: WAIT })

/**
 * The messages of the six rows of `tests/fixtures/problem-filters/problems.json`, by the number of the row.
 */
const MESSAGE = {
  1: 'the text is not valid JSON',
  2: 'Count failed in tick: no coin left',
  3: 'Two component types have the label Color',
  4: 'the value is not used',
  5: 'The entity has no component.',
  6: 'The last correct model stays.',
} as const
type Row = keyof typeof MESSAGE

const problemsTab = (page: Page) => page.getByRole('tab', { name: /^Problems/ })
const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const grid = (page: Page) => panel(page).locator('table')
const rows = (page: Page) => grid(page).locator('tbody tr')
const rowOf = (page: Page, row: Row) => rows(page).filter({ hasText: MESSAGE[row] })
const toggle = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const filter = (page: Page) => panel(page).getByRole('searchbox', { name: 'Filter problems' })
const header = (page: Page, name: string) => panel(page).getByRole('columnheader', { name })
const sorter = (page: Page, name: string) => header(page, name).getByRole('button')
const clear = (page: Page) => panel(page).getByRole('button', { name: 'Clear filters' })
const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const entityItem = (page: Page, name: RegExp) => entities(page).getByRole('button', { name })
const shown = (page: Page, text: string) => panel(page).getByText(text, { exact: true })
const shownLine = (page: Page) => panel(page).getByText(/ of \d+ shown\.$/)

/**
 * The table shows exactly these rows, in any order.
 */
const expectRows = async (page: Page, wanted: readonly Row[]) => {
  await expect(rows(page)).toHaveCount(wanted.length)
  for (const row of wanted) {
    await expect(rowOf(page, row)).toHaveCount(1)
  }
}

/**
 * Presses Tab until the element has the focus. The limit is the number of the focus stops of the page.
 */
const tabTo = async (page: Page, target: Locator) => {
  const focused = () => target.evaluate((element) => element === document.activeElement)
  for (let press = 0; press < 30 && !(await focused()); press += 1) {
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}

test('steps 1 to 9: the filters and the sort of the tab Problems', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await problemsTab(page).click()
  await expect(rows(page)).toHaveCount(6)

  // Step 1: the buttons with the counts, each pressed, and the tab with the counts.
  await expect(toggle(page, 'Errors 2')).toHaveAttribute('aria-pressed', 'true')
  await expect(toggle(page, 'Warnings 3')).toHaveAttribute('aria-pressed', 'true')
  await expect(toggle(page, 'Messages 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(shownLine(page)).toHaveCount(0)
  await expect(problemsTab(page)).toContainText('2 ERRORS', { useInnerText: true })
  await expect(problemsTab(page)).toContainText('3 WARNINGS', { useInnerText: true })

  // Step 2: only the errors. The counts stay.
  await toggle(page, 'Warnings 3').click()
  await toggle(page, 'Messages 1').click()
  await expectRows(page, [1, 2])
  await expect(rows(page).filter({ hasText: 'Error' })).toHaveCount(2)
  await expect(shown(page, '2 of 6 shown.')).toBeVisible()
  await expect(problemsTab(page)).toContainText('2 ERRORS', { useInnerText: true })
  await expect(problemsTab(page)).toContainText('3 WARNINGS', { useInnerText: true })
  await expect(toggle(page, 'Warnings 3')).toHaveAttribute('aria-pressed', 'false')

  // Step 3: Clear filters, from a view in which each filter and the sort differ from the start view.
  await sorter(page, 'File').click()
  await expect(header(page, 'File')).toHaveAttribute('aria-sort', 'ascending')
  await filter(page).fill('coin')
  await expectRows(page, [2])
  await entityItem(page, /e_5f0c2b9a/).click()
  await toggle(page, 'Selected entity only').click()
  await expect(toggle(page, 'Selected entity only')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(page).getByText('No problem matches the filters.')).toBeVisible()
  await clear(page).click()
  await expect(rows(page)).toHaveCount(6)
  for (const name of ['Errors 2', 'Warnings 3', 'Messages 1']) {
    await expect(toggle(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(filter(page)).toHaveValue('')
  await expect(toggle(page, 'Selected entity only')).toHaveAttribute('aria-pressed', 'false')
  await expect(header(page, 'File')).toHaveAttribute('aria-sort', 'ascending')
  await expect(shownLine(page)).toHaveCount(0)
  await expect(filter(page)).toBeFocused()
  await sorter(page, 'Severity').click()
  await expect(header(page, 'Severity')).toHaveAttribute('aria-sort', 'ascending')

  // Step 4: a text, in the message, the file, and the label of the thing.
  await filter(page).fill('COIN')
  await expectRows(page, [2, 3, 4])

  // Step 5: the selected entity, then another entity.
  await filter(page).fill('')
  await expect(rows(page)).toHaveCount(6)
  await entityItem(page, /Counter, Color/).click()
  await toggle(page, 'Selected entity only').click()
  await expect(toggle(page, 'Selected entity only')).toHaveAttribute('aria-pressed', 'true')
  await expectRows(page, [2, 3, 4])
  await entityItem(page, /e_5f0c2b9a/).click()
  await expectRows(page, [5])

  // Step 6: no row matches.
  await filter(page).fill('zzz')
  await expect(panel(page).getByText('No problem matches the filters.')).toBeVisible()
  await expect(clear(page)).toBeVisible()
  await expect(panel(page).getByText('No problems.')).toHaveCount(0)
  await expect(grid(page)).toHaveCount(0)
  await clear(page).click()
  await expect(rows(page)).toHaveCount(6)
  await expect(toggle(page, 'Selected entity only')).toHaveAttribute('aria-pressed', 'false')

  // Step 7: the sort by the column File.
  await sorter(page, 'File').click()
  await expect(header(page, 'File')).toHaveAttribute('aria-sort', 'ascending')
  await expect(rows(page).first()).toContainText('CoinDrop.ts')
  await sorter(page, 'File').click()
  await expect(header(page, 'File')).toHaveAttribute('aria-sort', 'descending')
  await expect(rows(page).first()).toContainText('state.json')
  await expect(rows(page).last()).toContainText(MESSAGE[6])

  // Step 8: the keyboard only.
  await problemsTab(page).focus()
  await tabTo(page, toggle(page, 'Errors 2'))
  await page.keyboard.press('Space')
  await expect(toggle(page, 'Errors 2')).toHaveAttribute('aria-pressed', 'false')
  await expect(rows(page).filter({ hasText: 'Error' })).toHaveCount(0)
  await expect(rows(page)).toHaveCount(4)
  await tabTo(page, filter(page))
  await page.keyboard.type('json')
  await expectRows(page, [3, 5])
  await tabTo(page, sorter(page, 'Message'))
  await page.keyboard.press('Enter')
  await expect(header(page, 'Message')).toHaveAttribute('aria-sort', 'ascending')
  await expect(rows(page).first()).toContainText(MESSAGE[5])

  // Step 9: the filters stay with the tabs, and a reload gives the start values.
  await toggle(page, 'Messages 1').click()
  await expectRows(page, [3, 5])
  await toggle(page, 'Selected entity only').click()
  await expectRows(page, [5])
  await page.getByRole('tab', { name: /^Wishes/ }).click()
  await problemsTab(page).click()
  await expect(toggle(page, 'Errors 2')).toHaveAttribute('aria-pressed', 'false')
  await expect(toggle(page, 'Messages 1')).toHaveAttribute('aria-pressed', 'false')
  await expect(toggle(page, 'Selected entity only')).toHaveAttribute('aria-pressed', 'true')
  await expectRows(page, [5])
  await expect(filter(page)).toHaveValue('json')
  await expect(header(page, 'Message')).toHaveAttribute('aria-sort', 'ascending')
  await page.reload()
  await problemsTab(page).click()
  await expect(rows(page)).toHaveCount(6)
  for (const name of ['Errors 2', 'Warnings 3', 'Messages 1']) {
    await expect(toggle(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(toggle(page, 'Selected entity only')).toHaveAttribute('aria-pressed', 'false')
  await expect(filter(page)).toHaveValue('')
  await expect(header(page, 'Severity')).toHaveAttribute('aria-sort', 'ascending')
  expect(errors).toEqual([])
})
