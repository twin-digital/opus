import { expect as baseExpect, test, type Page } from '@playwright/test'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'

/**
 * Step 3 of "The test guide" of the change 2004 (session actions), with the server `--session-errors`: the form of the
 * panel Packages shows the error of the field Name, and the session log of the server gets one `error` line with its text.
 * The expected time of each wait is less than 1 second. Each wait has the limit STATE_MS, which is below the limit of its
 * test (60 seconds).
 */
const STATE_MS = 10_000
test.use({ actionTimeout: STATE_MS, navigationTimeout: STATE_MS })
const expect = baseExpect.configure({ timeout: STATE_MS })

const BASE = e2eUrl('session-errors')

interface ErrorLine {
  kind: 'error'
  text: string
  at: string
}

/**
 * The `error` lines of the session log of the server.
 */
const errorLines = async (): Promise<ErrorLine[]> => {
  const answer = await fetch(`${BASE}/@wishem/e2e/session-log`, { signal: AbortSignal.timeout(STATE_MS) })
  const { lines } = (await answer.json()) as { lines: { kind: string }[] }
  return lines.filter((line): line is ErrorLine => line.kind === 'error')
}

const panel = (page: Page) =>
  page
    .locator('[data-slot="header"]')
    .filter({ has: page.getByRole('heading', { name: 'Packages', level: 2 }) })
    .locator('..')

test('step 3: the error of the field Name gives one error line in the session log', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await selectTab(page, 'Packages', STATE_MS)
  await expect(panel(page)).toBeVisible()

  await panel(page).getByLabel('Name', { exact: true }).fill('-bad')
  await panel(page).getByRole('button', { name: 'Add package' }).click()

  const shown = panel(page).locator('[data-shown-error]')
  await expect(shown).toHaveCount(1)
  const text = (await shown.innerText()).replace(/\s+/g, ' ').trim()
  expect(text).not.toBe('')

  await expect
    .poll(async () => (await errorLines()).filter((line) => line.text === text).length, {
      message: 'the log gets one error line with the text of the field error',
      timeout: STATE_MS,
    })
    .toBe(1)
})
