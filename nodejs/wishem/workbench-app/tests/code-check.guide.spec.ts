// Runs steps 1 to 4 of "Step 4" of the test guide of the change 1642-code-check-problems on the server `--code-check`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'
import { writeOnce } from './write-script.js'

const root = join(import.meta.dirname, '..')
const scriptsFolder = join(root, '.e2e-code-check-scripts')
const countPath = join(scriptsFolder, 'Count.ts')
const LINK = e2eLink('code-check')

/**
 * The limits: a wait is 10 seconds (expected 3 seconds), the first pass is 30 seconds, and the test is 90 seconds.
 */
const WAIT = 10_000
const FIRST_PASS = 30_000
test.setTimeout(90_000)
const expect = baseExpect.configure({ timeout: WAIT })

const RUNS = 'The code check of the scripts and the views runs.'
const SYNTAX_ERROR = 'export default {'

const tab = (page: Page) => page.getByRole('tab', { name: /^Problems/ })
const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const rows = (page: Page) => panel(page).getByRole('grid', { name: 'Problems' }).locator('tbody tr')
const cells = (row: Locator) => row.getByRole('gridcell')
const area = (page: Page) => page.getByRole('complementary', { name: 'Run' })

/**
 * Stops `play` through a client of the link.
 */
const stopPlay = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await expect.poll(() => entry()?.status === 'stopped', { timeout: WAIT, intervals: [25] }).toBe(true)
    }
  } finally {
    link.close()
  }
}

/**
 * Waits until the part `problems` of the hub holds a row under `scripts` and a row under `check`, so that the rows
 * that the panel hides are there.
 */
const bothSourcesReport = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const keys = () => (port.read().problems ?? {}) as Record<string, { file?: string }[] | undefined>
  try {
    await expect
      .poll(() => (keys().scripts ?? []).some((row) => row.file === 'Count.ts') && (keys().check ?? []).length > 0, {
        timeout: WAIT,
        intervals: [25],
      })
      .toBe(true)
  } finally {
    link.close()
  }
}

let original = ''

test.beforeAll(async () => {
  original = await readFile(join(import.meta.dirname, 'fixtures', 'code-check', 'scripts', 'Count.ts'), 'utf8')
})

test.afterEach(async () => {
  await writeOnce(countPath, original).catch(() => undefined)
  await stopPlay().catch(() => undefined)
})

test('steps 1 to 4: the page before the first check ends, a syntax error in one row, the repair, and no folder', async ({
  page,
}) => {
  // Step 1.
  await page.goto('/')
  await area(page)
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name: 'Run', exact: true })
    .click()
  await expect(area(page).getByRole('status', { name: 'Run state' })).toHaveText('Running')
  await expect(area(page).getByRole('img', { name: /^Color #/ })).toBeVisible()
  await tab(page).click()
  await expect(tab(page)).toHaveAttribute('aria-selected', 'true')
  await expect(panel(page).getByText(RUNS)).toBeVisible()
  const released = await fetch(`${e2eUrl('code-check')}/__code-check-release`, { signal: AbortSignal.timeout(WAIT) })
  expect(released.ok).toBe(true)
  await expect(panel(page).getByText('No problems.')).toBeVisible({ timeout: FIRST_PASS })

  // Step 2.
  await writeOnce(countPath, SYNTAX_ERROR)
  await bothSourcesReport()
  await expect(rows(page)).toHaveCount(1)
  const row = rows(page).nth(0)
  await expect(cells(row).nth(0)).toHaveText('Error')
  await expect(cells(row).nth(1)).toHaveText(/^TS1005/)
  await expect(cells(row).nth(2)).toHaveText('Count.ts')
  await expect(cells(row).nth(3)).toHaveText(/^1:\d+$/)
  await expect(tab(page)).toContainText('1 error')

  // Step 4 for the row.
  const text = (await panel(page).textContent()) ?? ''
  for (const part of [root, '.e2e-code-check', 'file://']) {
    expect(text).not.toContain(part)
  }

  // Step 3.
  await writeOnce(countPath, original)
  await expect(rows(page)).toHaveCount(0)
  await expect(panel(page).getByText('No problems.')).toBeVisible()
  const after = (await panel(page).textContent()) ?? ''
  for (const part of [root, '.e2e-code-check', 'file://']) {
    expect(after).not.toContain(part)
  }
})
