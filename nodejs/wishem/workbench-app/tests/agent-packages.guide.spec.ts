import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'

// Steps 1 to 4 and 7 of "The test guide" of the change 971 (package tools of the agent). The server `--agent-packages`
// runs a scripted adapter, a fake registry, and the fake install of `--packages`. The tests use the page for each
// action and each result, and read the files of the project through the folders of the server. The expected time of
// each wait is less than 1 second. Each wait has its own limit of WAIT_MS (20 seconds), and the limit of the test is
// 300 seconds (at least 3 times its 31 waits).
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 20_000
test.setTimeout(300_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const BASE = e2eUrl('agent-packages')
const TAB_LIMIT = 12

interface Info {
  folders: { project: string }
  installs: { force: boolean }[]
}

const info = async (): Promise<Info> =>
  (await (await fetch(`${BASE}/__packages-info`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as Info

const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const box = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })
const turns = (page: Page) => dock(page).getByRole('log', { name: 'Conversation' }).locator('> div')
const lastTurn = (page: Page) => turns(page).last()
const allow = (page: Page) => lastTurn(page).getByRole('button', { name: 'Allow', exact: true })
const deny = (page: Page) => lastTurn(page).getByRole('button', { name: 'Deny', exact: true })

const panel = (page: Page): Locator =>
  page
    .locator('[data-slot="header"]')
    .filter({ has: page.getByRole('heading', { name: 'Packages', level: 2 }) })
    .locator('..')
const list = (page: Page, side: 'Workbench' | 'Product') => panel(page).locator(`div:has(> h3:text-is("${side}"))`)

/**
 * Types a wish and presses Enter.
 */
const send = async (page: Page, text: string) => {
  await box(page).fill(text)
  await box(page).press('Enter')
}

/**
 * The dependencies that `product/package.json` lists.
 */
const productDependencies = (project: string): string[] => {
  const manifest = JSON.parse(readFileSync(join(project, 'product', 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
  }
  return Object.keys(manifest.dependencies ?? {})
}

/**
 * Presses Tab until the button has focus.
 */
const tabTo = async (page: Page, button: Locator) => {
  for (let count = 0; count < TAB_LIMIT; count += 1) {
    if (await button.evaluate((element) => element === document.activeElement)) {
      return
    }
    await page.keyboard.press('Tab')
  }
  await expect(button).toBeFocused()
}

test('steps 1 to 4 and 7: the package request through the page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const { folders } = await info()
  await page.goto('/')

  // Step 1: the panel shows no packages.
  await selectTab(page, 'Packages', WAIT_MS)
  await expect(panel(page)).toBeVisible()
  await expect(list(page, 'Workbench')).toContainText('No packages.')
  await expect(list(page, 'Product')).toContainText('No packages.')
  await expect(dock(page)).toBeVisible()

  // Step 2: the request shows with the metadata, and no install runs.
  await send(page, 'count with noise')
  await expect(lastTurn(page)).toContainText('Waiting for you')
  await expect(lastTurn(page)).toContainText('Add typed to the product?')
  const request = lastTurn(page).locator('[data-package-request]')
  await expect(request.locator('dd').nth(0)).toHaveText('1.0.0')
  await expect(request.locator('dd').nth(1)).toHaveText('^1.0.0')
  await expect(request.locator('dd').nth(2)).toHaveText('20.0 kB')
  await expect(request.locator('dd').nth(3)).toHaveText('0')
  await expect(request.locator('dd').nth(4)).toContainText('None')
  await expect(allow(page)).toBeEnabled()
  await expect(allow(page)).not.toBeFocused()
  await expect(dock(page)).toContainText('Wishem waits for your answer')
  await expect(dock(page)).not.toContainText('Wishem is working')

  // The signal shows with the dock folded: the tab Wishes has the badge, and the title of the browser tab says so.
  await page.getByRole('button', { name: 'Fold dock' }).click()
  await expect(page.getByRole('button', { name: 'Open dock' })).toBeVisible()
  await expect(dock(page)).toBeHidden()
  await expect(page.getByRole('tab', { name: /^Wishes/ })).toContainText('Question waits')
  await expect(page).toHaveTitle(/^Question waits - /)
  await page.getByRole('button', { name: 'Open dock' }).click()
  await expect(dock(page)).toBeVisible()
  expect(productDependencies(folders.project)).toEqual([])
  expect((await info()).installs).toHaveLength(0)

  // Step 3: Tab from the conversation to Allow, and Enter. The request leaves, the package installs, and the wish writes its script.
  const order = await allow(page).evaluate(
    (element, other) => !!(element.compareDocumentPosition(other as Node) & Node.DOCUMENT_POSITION_FOLLOWING),
    await deny(page).elementHandle(),
  )
  expect(order).toBe(true)
  await dock(page).getByRole('log', { name: 'Conversation' }).focus()
  await tabTo(page, allow(page))
  await page.keyboard.press('Enter')
  await expect(lastTurn(page)).toContainText('Allowed: typed 1.0.0 (product).')
  await expect(page.getByRole('tab', { name: /^Wishes/ })).not.toContainText('Question waits')
  await expect(page).not.toHaveTitle(/Question waits/)
  await expect(lastTurn(page)).toContainText('The count goes up by 2.')
  await expect(lastTurn(page).locator('[data-package-request]')).toHaveCount(0)
  await expect(box(page)).toBeFocused()
  await expect(list(page, 'Product')).toContainText('typed')
  await expect(panel(page).locator('[data-slot="header"]')).toContainText('Installed')
  expect(productDependencies(folders.project)).toEqual(['typed'])
  expect(readFileSync(join(folders.project, 'product', 'scripts', 'Count.ts'), 'utf8')).toContain(
    "import { step } from 'typed'",
  )
  const installed = (await info()).installs.length
  expect(installed).toBeGreaterThan(0)

  // Step 4: a package with an install script shows its badge, and Deny sends no add and no install.
  await send(page, 'add with-script')
  await expect(lastTurn(page)).toContainText('Add with-script to the product?')
  await expect(lastTurn(page).locator('[data-package-request]')).toContainText('Install script')
  await expect(lastTurn(page).locator('[data-package-request]')).toContainText(
    'The workbench installs it with no install script',
  )
  await deny(page).click()
  await expect(lastTurn(page)).toContainText('Denied: with-script 1.0.0 (product).')
  await expect(allow(page)).toHaveCount(0)
  await expect(lastTurn(page)).toContainText('The package was denied.')
  expect(productDependencies(folders.project)).toEqual(['typed'])
  expect((await info()).installs).toHaveLength(installed)

  // Step 7: Stop during the wait leaves the request not answered and sends no add.
  await send(page, 'add noise')
  await expect(lastTurn(page)).toContainText('Add noise to the product?')
  await dock(page).getByRole('button', { name: 'Stop' }).click()
  await expect(lastTurn(page)).toContainText('Stopped')
  await expect(lastTurn(page)).toContainText('Not answered: noise 1.0.0 (product).')
  await expect(allow(page)).toHaveCount(0)
  expect(productDependencies(folders.project)).toEqual(['typed'])
  expect((await info()).installs).toHaveLength(installed)
  expect(errors).toEqual([])
})
