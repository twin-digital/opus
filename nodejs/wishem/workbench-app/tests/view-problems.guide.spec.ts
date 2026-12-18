// Runs the steps 1 to 9 of step 2 of the test guide of the change 1638-view-problems on the server `--view-problems`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')
const viewsFolder = join(root, '.e2e-view-problems-views')
const countPath = join(viewsFolder, 'Count.tsx')
const sidecarPath = join(viewsFolder, 'Count.view.json')
const leakPath = join(viewsFolder, 'Leak.tsx')
const LINK = e2eLink('view-problems')

/**
 * The limits: each wait for the panel or the stage is 5 seconds (expected about 1 second), and the test is 90 seconds.
 */
const WAIT = 5_000
const TEST_MS = 90_000
test.setTimeout(TEST_MS)
const expect = baseExpect.configure({ timeout: WAIT })

const BROKEN = 'const Count = () => {\n  const x = 1\n  return <div>{x</div>\n}\n\nexport default Count\n'
// The type of the view is correct, so the code check gives no row; the row is the one of the fault at run time.
const UNDEFINED_READ =
  'const Count = (props: object) => <p>{(props as { missing?: { value: string } }).missing!.value}</p>\n\nexport default Count\n'
const BOOM = "throw new Error('boom')\n\nexport default () => null\n"
const MISSING_TYPE = 'ct_missing'

const poll = async (check: () => boolean) => {
  await expect.poll(check, { timeout: WAIT, intervals: [25] }).toBe(true)
}

/**
 * Starts `play` paused at the tick 0, or stops it.
 */
const withPlay = async (action: 'start' | 'stop') => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  try {
    if (action === 'start') {
      expect(await port.submit(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
      await poll(() => entry()?.status === 'running' && entry()?.link !== undefined)
    } else if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await poll(() => entry()?.status === 'stopped')
    }
  } finally {
    link.close()
  }
}

const tab = (page: Page) => page.getByRole('tab', { name: /^Problems/ })
const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const rows = (page: Page) => panel(page).getByRole('grid', { name: 'Problems' }).locator('tbody tr')
const cells = (row: Locator) => row.getByRole('gridcell')
const rowOf = (page: Page, text: string) => rows(page).filter({ hasText: text })

const stageOf = (page: Page) => page.getByRole('complementary', { name: 'Run' }).getByRole('region', { name: 'Stage' })
const errorBox = (page: Page, file: string) => stageOf(page).getByText(`The view ${file} cannot be drawn.`).first()
const picture = (page: Page) => stageOf(page).getByRole('img', { name: /^Color #/ })
const countText = (page: Page) => stageOf(page).getByText(/Count \d+/)
const step = (page: Page) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name: 'Step', exact: true })
const tick = async (page: Page) =>
  Number(
    /Tick (\d+)/.exec(
      (await page
        .getByRole('complementary', { name: 'Run' })
        .getByText(/^Tick \d+$/)
        .textContent()) ?? '',
    )?.[1],
  )

const openProblems = async (page: Page) => {
  await tab(page).click({ timeout: WAIT })
  await expect(tab(page)).toHaveAttribute('aria-selected', 'true')
}

let original = { count: '', sidecar: '' }

test.beforeAll(async () => {
  original = { count: await readFile(countPath, 'utf8'), sidecar: await readFile(sidecarPath, 'utf8') }
})

const restore = async () => {
  await rm(leakPath, { force: true })
  await writeFile(countPath, original.count)
  await writeFile(sidecarPath, original.sidecar)
}

test.beforeEach(async ({ page }) => {
  await restore()
  await withPlay('start')
  await page.goto('/')
  await expect(countText(page)).toBeVisible()
})

test.afterEach(async () => {
  await restore().catch(() => undefined)
  await withPlay('stop')
})

test('step 1: a symbolic link in the views folder is a warning', async ({ page }) => {
  await symlink(countPath, leakPath)
  await expect(tab(page)).toContainText('1 warning')
  await openProblems(page)
  await expect(rows(page)).toHaveCount(1)
  await expect(cells(rows(page).nth(0)).nth(0)).toHaveText('Warning')
  await expect(cells(rows(page).nth(0)).nth(2)).toHaveText('Leak.tsx')
})

test('step 2: a sidecar whose props is not a map: the stage and the panel say it', async ({ page }) => {
  const sidecar = { ...(JSON.parse(original.sidecar) as Record<string, unknown>), props: 5 }
  await writeFile(sidecarPath, `${JSON.stringify(sidecar, null, 2)}\n`)
  await expect(stageOf(page)).toContainText('The views of the product are not correct.')
  await openProblems(page)
  const row = rowOf(page, 'No view is drawn.')
  await expect(row).toHaveCount(1)
  await expect(cells(row).nth(0)).toHaveText('Error')
  await expect(cells(row).nth(1)).toContainText(
    'the sidecar Count.view.json has an entry "props" that is not a map from names to field IDs. No view is drawn.',
  )
  await expect(cells(row).nth(1)).not.toContainText('wishem: ')
})

test('step 3: a component type that does not exist: the other views draw', async ({ page }) => {
  const sidecar = { ...(JSON.parse(original.sidecar) as Record<string, unknown>), componentType: MISSING_TYPE }
  const loaded = page.waitForEvent('load', { timeout: WAIT })
  await writeFile(sidecarPath, `${JSON.stringify(sidecar, null, 2)}\n`)
  await loaded
  await openProblems(page)
  const row = rowOf(page, 'which does not exist')
  await expect(row).toHaveCount(1)
  await expect(cells(row).nth(0)).toHaveText('Error')
  await expect(cells(row).nth(1)).toHaveText(
    `The sidecar Count.view.json names the component type ${MISSING_TYPE}, which does not exist.`,
  )
  await expect(picture(page)).toBeVisible()
})

test('steps 4, 5: a syntax error gives a row, no overlay, and an error box; the repair reloads the page', async ({
  page,
}) => {
  const broken = page.waitForEvent('load', { timeout: WAIT })
  await writeFile(countPath, BROKEN)
  await broken
  await openProblems(page)
  const row = rowOf(page, 'Count.tsx')
  await expect(row).toHaveCount(1)
  await expect(cells(row).nth(0)).toHaveText('Error')
  await expect(cells(row).nth(3)).toHaveText('3:17')
  await expect(errorBox(page, 'Count.tsx')).toBeVisible()
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  await expect(picture(page)).toBeVisible()
  const before = await tick(page)
  await step(page).click()
  await expect.poll(() => tick(page), { timeout: WAIT }).toBe(before + 1)

  const repaired = page.waitForEvent('load', { timeout: WAIT })
  await writeFile(countPath, original.count)
  await repaired
  await expect(countText(page)).toBeVisible()
  await openProblems(page)
  await expect(row).toHaveCount(0)
})

test('steps 6, 7: a view that throws gives a row with the thing; the repair removes it', async ({ page }) => {
  await writeFile(countPath, UNDEFINED_READ)
  await openProblems(page)
  await expect(errorBox(page, 'Count.tsx')).toBeVisible()
  const row = rowOf(page, 'Count.tsx')
  await expect(row).toHaveCount(1)
  await expect(cells(row).nth(0)).toHaveText('Error')
  await expect(cells(row).nth(1)).toContainText('undefined')
  await expect(cells(row).nth(4)).toHaveText('View Count · Counter')

  await writeFile(countPath, original.count)
  await expect(countText(page)).toBeVisible()
  await expect(row).toHaveCount(0)
})

test('step 8: a view file that throws when it loads gives a row after a reload; the repair reloads the page', async ({
  page,
}) => {
  await writeFile(countPath, BOOM)
  await page.reload({ timeout: WAIT })
  await openProblems(page)
  const row = rowOf(page, 'Count.tsx')
  await expect(row).toHaveCount(1)
  await expect(cells(row).nth(1)).toHaveText('The view file cannot be loaded: boom')
  await expect(errorBox(page, 'Count.tsx')).toBeVisible()
  await expect(picture(page)).toBeVisible()

  await writeFile(countPath, original.count)
  await expect(row).toHaveCount(0)
  await expect(countText(page)).toBeVisible()
})

test('step 9: no text of the panel holds the folder of the copy', async ({ page }) => {
  await symlink(countPath, leakPath)
  const broken = page.waitForEvent('load', { timeout: WAIT })
  await writeFile(countPath, BROKEN)
  await broken
  await openProblems(page)
  await expect(rows(page)).toHaveCount(2)
  const dock = page.getByRole('tablist', { name: 'Dock' }).locator('..')
  const text = (await dock.innerText()) + (await dock.innerHTML())
  expect(text).not.toContain(viewsFolder)
  expect(text).not.toContain(root)
  expect(text).not.toContain('/@fs')
})
