import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { e2eUrl } from './e2e-urls.js'
import { selectTab } from './select-tab.js'

// Steps 2 to 8 of "The test guide" of the change 950 (secrets), with the server `--secrets` (its own secret store),
// the axe check, and a check of both panels and of the type panel with a missing key at 320 by 720 pixels. The hand edits write the file of the store from the
// test and then send the `focus` event. The values are fake keys.
// The load of the page has the limit LOAD_MS (30 s, expected 5 s). The tab Settings needs the link to the hub, and
// the wait for it has the limit READY_MS (40 s, expected under 2 s). Each of the fourteen waits for a state has the
// limit STATE_MS (10 s, expected under 1 s). Each of the seven changes of the tab has the limit SWITCH_MS (3 s,
// expected under 1 s). The sum is 30 + 40 + 14 x 10 + 2 + 7 x 3 = 233 s, and the limit of the test is 240 s. A check of a
// state that the last wait already shows has the limit NOW_MS.
const LOAD_MS = 30_000
const READY_MS = 40_000
const STATE_MS = 10_000
const NOW_MS = 2_000
const SWITCH_MS = 3_000
const TEST_MS = 240_000
const SHORT_TEST_MS = 120_000
test.describe.configure({ mode: 'serial' })
test.use({ actionTimeout: STATE_MS, navigationTimeout: LOAD_MS })
const expect = baseExpect.configure({ timeout: STATE_MS })
const now = baseExpect.configure({ timeout: NOW_MS })

const BASE = e2eUrl('secrets')
const SHORT_VALUE = 'A secret value has 8 to 4096 characters and no line break or control character.'
const FIRST = 'fake-key-5f2c'
const SECOND = 'fake-key-7a91'
const THIRD = 'fake-key-9b03'

const fileOfStore = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__secrets-info`, { signal: AbortSignal.timeout(STATE_MS) })).json()) as {
      file: string
    }
  ).file

const settings = (page: Page): Locator =>
  page
    .locator('[data-slot="header"]')
    .filter({ has: page.getByRole('heading', { name: 'Settings', level: 2 }) })
    .locator('..')
const typePanel = (page: Page): Locator => page.getByRole('region', { name: 'Component type Generator' })
const secretsRow = (page: Page): Locator => typePanel(page).locator('dt', { hasText: 'Secrets' }).locator('..')
const typeHeader = (page: Page): Locator => typePanel(page).getByRole('heading', { name: 'Generator' }).locator('..')

/**
 * Each text, each attribute, and each field value of the page, as one text.
 */
const dump = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const parts = [document.body.innerText, document.documentElement.outerHTML]
    for (const input of Array.from(document.querySelectorAll('input'))) {
      parts.push(input.value)
    }
    return parts.join('\n')
  })

const openSettings = (page: Page) => selectTab(page, 'Settings', SWITCH_MS)
const openGame = (page: Page) => selectTab(page, 'Game', SWITCH_MS)

const openTypePanel = async (page: Page) => {
  await openGame(page)
  await page.getByRole('combobox', { name: 'Model' }).click()
  await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click()
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Generator/ })
    .click()
  await page.locator('[data-type-button]').first().click()
}

/**
 * Opens the page and selects the tab Settings, which shows after the link to the hub is up.
 */
const openPage = async (page: Page) => {
  await page.goto('/', { timeout: LOAD_MS })
  await selectTab(page, 'Settings', READY_MS)
  await now(settings(page).getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible()
}

const focusWindow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))

test('steps 2 to 8: Needs a key, the panel Settings, and the hand edits of the store', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const file = await fileOfStore()

  // Step 2: the panel Settings is empty, and the panel of Generator needs a key.
  await openPage(page)
  await expect(settings(page)).toContainText('No secrets yet.') // wait 1
  await openTypePanel(page)
  await expect(secretsRow(page)).toContainText('Needs a key') // wait 2
  await now(secretsRow(page)).toContainText('fake-image')
  await now(typeHeader(page)).toContainText('Needs a key')

  // Step 3: a short key is refused, and the page holds no value after a save.
  const field = typePanel(page).getByLabel('Key of fake-image', { exact: true })
  await now(field).toHaveAttribute('type', 'password')
  await now(field).toHaveAttribute('autocomplete', 'new-password')
  await now(field).toHaveAttribute('spellcheck', 'false')
  await field.fill('abc')
  await typePanel(page).getByRole('button', { name: 'Save key of fake-image' }).click()
  await expect(typePanel(page).getByRole('alert')).toHaveText(SHORT_VALUE) // wait 3
  await field.fill(FIRST)
  await typePanel(page).getByRole('button', { name: 'Save key of fake-image' }).click()
  await expect(secretsRow(page).getByRole('status')).toHaveText('The key of fake-image is saved.') // wait 4
  await expect(secretsRow(page)).toContainText('Stored') // wait 5
  await now(typeHeader(page)).not.toContainText('Needs a key')
  await now(secretsRow(page).locator('[data-secret-name="fake-image"]')).toBeFocused()
  await openSettings(page)
  await expect(settings(page).getByRole('listitem')).toContainText('fake-image') // wait 6
  expect(await dump(page)).not.toContain('fake-key')
  expect(readFileSync(file, 'utf8')).toContain(FIRST)

  // Step 5: Replace sets a new value.
  await settings(page).getByRole('button', { name: 'Replace fake-image' }).click()
  const replace = settings(page).getByLabel('New value of fake-image', { exact: true })
  await replace.fill(SECOND)
  await settings(page).getByRole('button', { name: 'Save key of fake-image' }).click()
  await expect(settings(page).getByRole('status')).toHaveText('The key of fake-image is saved.') // wait 7
  await now(settings(page).getByRole('button', { name: 'Replace fake-image' })).toBeFocused()
  expect(readFileSync(file, 'utf8')).toContain(SECOND)
  expect(readFileSync(file, 'utf8')).not.toContain(FIRST)
  expect(await dump(page)).not.toContain('fake-key')

  // Step 6: Remove asks first, and the panel of Generator needs a key again.
  await settings(page).getByRole('button', { name: 'Remove fake-image', exact: true }).click()
  await expect(settings(page)).toContainText('Remove the secret fake-image?') // wait 8
  await now(settings(page).getByRole('button', { name: 'Cancel' })).toBeFocused()
  await settings(page).getByRole('button', { name: 'Remove the secret fake-image' }).click()
  await expect(settings(page)).toContainText('No secrets yet.') // wait 9
  await now(settings(page).getByRole('heading', { name: 'Secrets' })).toBeFocused()
  await openGame(page)
  await expect(typeHeader(page)).toContainText('Needs a key') // wait 10
  await now(secretsRow(page)).toContainText('Needs a key')

  // Step 7: a hand edit of the file shows after the focus event.
  writeFileSync(file, JSON.stringify({ version: 1, secrets: { 'fake-image': THIRD } }))
  await focusWindow(page)
  await expect(secretsRow(page)).toContainText('Stored') // wait 11
  await openSettings(page)
  await expect(settings(page).getByRole('listitem')).toContainText('fake-image') // wait 12
  expect(await dump(page)).not.toContain('fake-key')

  // The axe check of both panels, with an open form and a refusal. Each panel is in its own tab.
  await openGame(page)
  const gameResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(gameResults.violations).toEqual([])
  await openSettings(page)
  await settings(page).getByRole('button', { name: 'Replace fake-image' }).click()
  await settings(page).getByLabel('New value of fake-image', { exact: true }).fill('abc')
  await settings(page).getByRole('button', { name: 'Save key of fake-image' }).click()
  await now(settings(page).getByRole('alert')).toHaveText(SHORT_VALUE)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])
  await settings(page).getByRole('button', { name: 'Cancel' }).click()

  // Step 8: a store that is not correct shows the error and no value.
  writeFileSync(file, `not json ${THIRD}`)
  await focusWindow(page)
  await expect(settings(page)).toContainText(`The secret store ${file} is not correct: the text is not valid JSON.`) // wait 13
  await openGame(page)
  await expect(secretsRow(page)).toContainText('The secret store') // wait 14
  await now(typeHeader(page)).not.toContainText('Needs a key')
  expect(await dump(page)).not.toContain('fake-key')
})

test('both panels need no horizontal scroll at 320 by 720 pixels', async ({ page }) => {
  test.setTimeout(SHORT_TEST_MS)
  const file = await fileOfStore()
  writeFileSync(file, JSON.stringify({ version: 1, secrets: { 'fake-image': THIRD, 'retro-diffusion': SECOND } }))
  await page.setViewportSize({ width: 320, height: 720 })
  await openPage(page)
  await settings(page).getByRole('button', { name: 'Replace fake-image' }).click()
  await now(settings(page).getByLabel('New value of fake-image', { exact: true })).toBeVisible()
  const panelBox = (await settings(page).boundingBox())!
  const form = settings(page).getByLabel('New value of fake-image', { exact: true }).locator('xpath=ancestor::form[1]')
  for (const target of [
    form,
    settings(page).getByLabel('New value of fake-image', { exact: true }),
    settings(page).getByRole('button', { name: 'Save key of fake-image' }),
    settings(page).getByRole('button', { name: 'Cancel' }),
  ]) {
    const rect = (await target.boundingBox())!
    expect(rect.x).toBeGreaterThanOrEqual(panelBox.x)
    expect(rect.x + rect.width).toBeLessThanOrEqual(panelBox.x + panelBox.width)
  }
  await settings(page).getByRole('button', { name: 'Remove retro-diffusion' }).click()
  await now(settings(page)).toContainText('Remove the secret retro-diffusion?')
  const settingsScroll = await settings(page).evaluate((element) => element.scrollWidth - element.clientWidth)
  expect(settingsScroll).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await openTypePanel(page)
  await now(secretsRow(page)).toContainText('Stored')
  const rowScroll = await typePanel(page).evaluate((element) => element.scrollWidth - element.clientWidth)
  expect(rowScroll).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test('the type panel with a missing key needs no horizontal scroll at 320 by 720 pixels', async ({ page }) => {
  test.setTimeout(SHORT_TEST_MS)
  const file = await fileOfStore()
  writeFileSync(file, JSON.stringify({ version: 1, secrets: {} }))
  await page.setViewportSize({ width: 320, height: 720 })
  await openPage(page)
  await openTypePanel(page)
  await expect(secretsRow(page)).toContainText('Needs a key')
  const field = typePanel(page).getByLabel('Key of fake-image', { exact: true })
  await now(field).toBeVisible()
  await now(typePanel(page).getByRole('button', { name: 'Save key of fake-image' })).toBeVisible()
  await field.fill(`${THIRD}${THIRD}${THIRD}`)
  const panelScroll = await typePanel(page).evaluate((element) => element.scrollWidth - element.clientWidth)
  expect(panelScroll).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})
