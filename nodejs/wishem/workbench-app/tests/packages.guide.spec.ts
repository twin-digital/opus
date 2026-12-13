import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'

// Steps 1, 2, 6, 7, and 14 of "The test guide" of the change 969 (package inputs), with the fake install of the
// server `--packages`, the callout of a failed install, `Reinstall all`, a page of 800 pixels, and the axe check.
// The server holds an install while `/__packages-hold` is set, so each wait is for a visible state or an event of
// the server. The expected time of each wait is less than 1 second. Each wait has the limit STATE_MS, which is below
// the limit of its test (60 seconds).
test.describe.configure({ mode: 'serial' })
const STATE_MS = 10_000
test.use({ actionTimeout: STATE_MS, navigationTimeout: STATE_MS })
const expect = baseExpect.configure({ timeout: STATE_MS })

const BASE = e2eUrl('packages')

interface Info {
  folders: { project: string; scripts: string }
  installs: { force: boolean }[]
}

const info = async (): Promise<Info> =>
  (await (await fetch(`${BASE}/__packages-info`, { signal: AbortSignal.timeout(STATE_MS) })).json()) as Info

const call = async (path: string) => {
  await fetch(`${BASE}${path}`, { signal: AbortSignal.timeout(STATE_MS) })
}

const panel = (page: Page): Locator =>
  page
    .locator('[data-slot="header"]')
    .filter({ has: page.getByRole('heading', { name: 'Packages', level: 2 }) })
    .locator('..')
const header = (page: Page) => panel(page).locator('[data-slot="header"]')
const list = (page: Page, side: 'Workbench' | 'Product') => panel(page).locator(`div:has(> h3:text-is("${side}"))`)
const row = (page: Page, side: 'Workbench' | 'Product', name: string) =>
  list(page, side).locator(`li[data-package="${name}"]`)
const removeOf = (page: Page, name: string) => panel(page).getByRole('button', { name: `Remove ${name}`, exact: true })

const add = async (page: Page, name: string, range: string) => {
  await panel(page).getByLabel('Name', { exact: true }).fill(name)
  await panel(page).getByLabel('Range', { exact: true }).fill(range)
  await panel(page).getByRole('button', { name: 'Add package' }).click()
}

const manifestPath = (project: string) => join(project, 'product', 'package.json')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await selectTab(page, 'Packages', STATE_MS)
  await expect(panel(page)).toBeVisible()
})

test.afterEach(async () => {
  await call('/__packages-release')
})

test('step 1: the panel is after the product panel, installed, with no packages', async ({ page }) => {
  await expect(header(page)).toContainText('Installed')
  await expect(list(page, 'Workbench')).toContainText('No packages.')
  await expect(list(page, 'Product')).toContainText('No packages.')
  const after = await page.evaluate(() => {
    const entities = document.querySelector('nav[aria-label="Entities"]')
    const heading = Array.from(document.querySelectorAll('h2')).find((h) => h.textContent === 'Packages')
    return entities !== null && heading !== undefined && !!(entities.compareDocumentPosition(heading) & 4)
  })
  expect(after).toBe(true)
})

test('step 2: an add installs the package, and the row shows the installed version', async ({ page }) => {
  test.setTimeout(60_000)
  await call('/__packages-hold')
  await add(page, 'noise', '^1.0.0')
  await expect(header(page)).toContainText('Installing')
  await expect(header(page).getByRole('button', { name: 'Reinstall all' })).toBeDisabled()
  await expect(row(page, 'Product', 'noise')).toContainText('Not installed')
  await expect(panel(page).getByLabel('Name', { exact: true })).toHaveValue('')
  await call('/__packages-release')
  await expect(header(page)).toContainText('Installed')
  await expect(row(page, 'Product', 'noise')).toContainText('^1.0.0')
  await expect(row(page, 'Product', 'noise')).toContainText('1.0.0')
  await expect(list(page, 'Workbench')).toContainText('No packages.')
  const { folders } = await info()
  expect(readFileSync(manifestPath(folders.project), 'utf8')).toContain('"noise"')
  expect(readFileSync(join(folders.project, 'pnpm-lock.yaml'), 'utf8')).toContain('noise@1.0.0')
})

test('step 6: a hand edit of the manifest shows `Needs install`, and `Install` gives the new version', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const { folders, installs } = await info()
  const file = manifestPath(folders.project)
  writeFileSync(file, readFileSync(file, 'utf8').replace('^1.0.0', '^2.0.0'))
  await expect(header(page)).toContainText('Needs install')
  await expect(panel(page)).toContainText('A package file changed on the disk.')
  expect((await info()).installs).toHaveLength(installs.length)
  await panel(page).getByRole('button', { name: 'Install', exact: true }).click()
  await expect(header(page)).toContainText('Installed')
  await expect(row(page, 'Product', 'noise')).toContainText('2.0.0')
  const callout = panel(page).getByText('New versions')
  await expect(callout).toBeVisible()
  await expect(panel(page)).toContainText('noise (product) changed.')
  await expect(panel(page)).toContainText('Press Stop and Run to load it in the product.')
  await expect(panel(page)).not.toContainText('Save a workbench script')
})

test('step 7: the remove check names the scripts, `Cancel` sends nothing and returns the focus', async ({ page }) => {
  test.setTimeout(60_000)
  const { folders, installs } = await info()
  const count = join(folders.scripts, 'Count.ts')
  const original = readFileSync(count, 'utf8')
  try {
    writeFileSync(count, `import 'noise'\n${original}`)
    await removeOf(page, 'noise').click()
    const check = row(page, 'Product', 'noise')
    await expect(check).toContainText('Remove noise from the product?')
    await expect(check).toContainText('scripts/Count.ts')
    await expect(check.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await check.getByRole('button', { name: 'Cancel' }).click()
    await expect(check).not.toContainText('Remove noise from the product?')
    await expect(removeOf(page, 'noise')).toBeFocused()
    expect(readFileSync(manifestPath(folders.project), 'utf8')).toContain('"noise"')
    expect((await info()).installs).toHaveLength(installs.length)
  } finally {
    writeFileSync(count, original)
  }
})

test('step 14: two adds during an install end in one more install and one `Installed`', async ({ page }) => {
  test.setTimeout(60_000)
  await call('/__packages-hold')
  const before = (await info()).installs.length
  await add(page, 'png', 'latest')
  await expect.poll(async () => (await info()).installs.length).toBe(before + 1)
  await expect(header(page)).toContainText('Installing')
  await add(page, 'zed', 'latest')
  await expect(row(page, 'Product', 'zed')).toBeVisible()
  await call('/__packages-release')
  await expect(header(page)).toContainText('Installed')
  await expect(row(page, 'Product', 'png')).toContainText('1.0.0')
  await expect(row(page, 'Product', 'zed')).toContainText('1.0.0')
  const { folders, installs } = await info()
  expect(installs).toHaveLength(before + 2)
  const lock = readFileSync(join(folders.project, 'pnpm-lock.yaml'), 'utf8')
  expect(lock).toContain('png@1.0.0')
  expect(lock).toContain('zed@1.0.0')
})

test('a failed install shows the callout with the message and the lines, and a remove ends it', async ({ page }) => {
  test.setTimeout(60_000)
  await add(page, 'missing', '^1.0.0')
  await expect(header(page)).toContainText('Install failed')
  await expect(panel(page)).toContainText('The install failed')
  await expect(panel(page)).toContainText('pnpm ended with the exit code 1.')
  await expect(panel(page).locator('pre')).toContainText('No matching version found for missing')
  await removeOf(page, 'missing').click()
  await row(page, 'Product', 'missing').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(header(page)).toContainText('Installed')
  await expect(row(page, 'Product', 'missing')).toHaveCount(0)
})

test('`Reinstall all` sends an install with force and is disabled while it runs', async ({ page }) => {
  test.setTimeout(60_000)
  await call('/__packages-hold')
  const before = (await info()).installs.length
  await header(page).getByRole('button', { name: 'Reinstall all' }).click()
  await expect(header(page)).toContainText('Installing')
  await expect(header(page).getByRole('button', { name: 'Reinstall all' })).toBeDisabled()
  await call('/__packages-release')
  await expect(header(page)).toContainText('Installed')
  const { installs } = await info()
  expect(installs).toHaveLength(before + 1)
  expect(installs.at(-1)).toEqual({ force: true })
})

test('a page of 800 pixels has the panel below the tab list and no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto('/')
  await selectTab(page, 'Packages', STATE_MS)
  await expect(panel(page)).toBeVisible()
  // The rows draw with the state.
  await expect(header(page)).toContainText('Installed')
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  // Below 1200 pixels `main` scrolls, so wide content does not widen the document.
  const inMain = await page
    .getByRole('main')
    .evaluate((node) => node.scrollWidth - node.clientWidth, undefined, { timeout: STATE_MS })
  expect(inMain).toBeLessThanOrEqual(0)
  const box = await panel(page).boundingBox()
  const tabs = await page.getByRole('tablist', { name: 'Workbench' }).boundingBox()
  expect(box?.y ?? 0).toBeGreaterThan((tabs?.y ?? Infinity) + (tabs?.height ?? 0) - 1)
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(800)
})

test('the page with an open check has no axe violation', async ({ page }) => {
  await removeOf(page, 'noise').click()
  await expect(row(page, 'Product', 'noise')).toContainText('Remove noise from the product?')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])
})
