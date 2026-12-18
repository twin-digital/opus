import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { countOf, COUNT_PATH, ORIGINAL_COUNT, parts, reset, WAIT } from './reload-support.js'
import { writeOnce } from './write-script.js'

/**
 * Steps 1 to 5 of step 3 of the test guide of the change 1637-script-load-problems, on the server `--run`.
 * Each save waits 5 seconds for the panel (expected 2 seconds). Each test has 60 seconds or more.
 */
const PANEL = 5_000
const expect = baseExpect.configure({ timeout: PANEL })
test.use({ actionTimeout: 3_000, navigationTimeout: 4_000 })

const FAILED_START = 'The scripts cannot be loaded again: Count.ts: the code file cannot be loaded:'
const SCRIPTS_FOLDER = join(import.meta.dirname, '..', '.e2e-run-scripts')

const tab = (page: Page, name: 'Wishes' | 'Problems') => page.getByRole('tab', { name: new RegExp(`^${name}`) })
const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const rows = (page: Page) => panel(page).getByRole('grid', { name: 'Problems' }).locator('tbody tr')
const cells = (row: Locator) => row.getByRole('gridcell')

const open = async (page: Page, name: 'Wishes' | 'Problems') => {
  await tab(page, name).click({ timeout: WAIT.timeout })
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
}

/**
 * No text of the panel holds the folder of the scripts as an absolute path.
 */
const expectNoFolder = async (page: Page) => {
  const dock = page.getByRole('tablist', { name: 'Dock' }).locator('..')
  const text = (await dock.innerText()) + (await dock.innerHTML())
  expect(text).not.toContain(SCRIPTS_FOLDER)
  expect(text).not.toContain(join(import.meta.dirname, '..'))
}

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

// goto 4, 2 saves of 5, rows 5, run 3, status 3, tabs 3 + 3, title 3 + 3, entity 3 + 3, count 3, beforeEach 11, afterEach 11: 72 seconds.
test('steps 1 to 3: a syntax error shows a row before Run, Run fails, and a correct file and Run clear the panel', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const original = await readFile(ORIGINAL_COUNT, 'utf8')
  try {
    await page.goto('/')
    const { stage, status, line, control } = parts(page)

    // Step 1: the product does not run.
    await writeOnce(COUNT_PATH, `${original}}\n`)
    await expect(tab(page, 'Problems')).toContainText('1 error')
    await open(page, 'Problems')
    await expect(rows(page)).toHaveCount(1)
    const [severity, message, file, lineCell, thing] = await cells(rows(page).nth(0)).allTextContents()
    expect(severity).toBe('Error')
    expect(message).toContain('TS1128')
    expect(lineCell).toMatch(/^\d+:\d+$/)
    expect(file).toBe('Count.ts')
    expect(thing).toBe('Script Count · Counter')
    await expectNoFolder(page)

    // Step 2: Run fails, and the dock works.
    await control('Run').click()
    await expect(status).toHaveText('Failed', WAIT)
    await expect(line).toContainText('Count.ts', WAIT)
    await open(page, 'Wishes')
    await open(page, 'Problems')
    await expect(rows(page)).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeVisible()
    // The app bar takes a click: the title opens its field, and Enter with the same text closes it.
    await page.getByRole('banner').getByRole('heading').click({ timeout: WAIT.timeout })
    await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('textbox', { name: 'Title' })).toBeHidden()
    // The product panel takes a click: the first entity is the current one.
    const entity = page.getByRole('navigation', { name: 'Entities' }).locator('[data-entity-row]').first()
    await entity.click({ timeout: WAIT.timeout })
    await expect(entity).toHaveAttribute('aria-current', 'true')

    // Step 3: a correct file removes the row of the file, with no reload; Run removes the row of the run state.
    await page.evaluate(() => {
      ;(window as unknown as { MARK: string }).MARK = 'kept'
    })
    await writeOnce(COUNT_PATH, original)
    await expect(rows(page)).toHaveCount(1, WAIT)
    await expect(cells(rows(page).nth(0)).nth(2)).toHaveText('', WAIT)
    expect(await page.evaluate(() => (window as unknown as { MARK?: string }).MARK)).toBe('kept')
    await control('Run').click()
    await expect(status).toHaveText('Running', WAIT)
    await expect(panel(page).getByText('No problems.')).toBeVisible(WAIT)
    await expect(tab(page, 'Problems')).toContainText('0 errors')
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(2)
    const seen = await countOf(stage)
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThan(seen)
  } finally {
    await writeOnce(COUNT_PATH, original)
  }
})

// goto 4, run 3, count 3, save 5, row 5, line 5, beforeEach 11, afterEach 11: 47 seconds.
test('steps 4 and 5: while the product runs, a syntax error gives one row and the line of the failed reload', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const original = await readFile(ORIGINAL_COUNT, 'utf8')
  try {
    await page.goto('/')
    const { stage, line, control } = parts(page)
    await control('Run').click()
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(2)

    await writeOnce(COUNT_PATH, `${original}}\n`)
    await open(page, 'Problems')
    await expect(rows(page)).toHaveCount(1)
    await expect(cells(rows(page).nth(0)).nth(2)).toHaveText('Count.ts')
    await expect(line).toContainText(FAILED_START)
    // Step 5: no text of the panel holds the folder.
    await expectNoFolder(page)
    await expect(rows(page)).toHaveCount(1)
  } finally {
    await writeOnce(COUNT_PATH, original)
  }
})
