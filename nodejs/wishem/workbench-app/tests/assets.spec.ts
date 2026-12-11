import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  BASE,
  H1,
  H2,
  RING,
  RING2,
  WAIT_MS,
  assetHash,
  endState,
  hashOf,
  openWorkbench,
  putRing,
  startPlay,
  until,
} from './bytes-support.js'
import { dragEventOf } from './import-support.js'

/**
 * Steps 1 and 3c of "The test guide": the assets section of the page, on the server `--bytes`.
 * The expected time of a wait is less than 1 second. Each wait has its own limit: WAIT_MS (10 seconds).
 * Each wait counts: `page.goto`, `page.evaluate`, each action, `expect`, and the link. `open` has 2 waits.
 * The hook `endState` has 4 waits (40 seconds) and runs before each test. `startPlay` has one limit of 30 seconds.
 * The limit of a test is the sum of its waits and the hook, and 20 seconds. The limit of the file (120 seconds) covers
 * the hook `beforeEach`, which runs before the body of a test sets its limit. The hook `afterAll` sets 60 seconds.
 *
 * | Test             | Waits | Sum   | Limit |
 * | ---------------- | ----- | ----- | ----- |
 * | thumbnails       | 6     | 100 s | 120 s |
 * | a save of RING2  | 11    | 150 s | 170 s |
 * | a 404            | 6     | 100 s | 120 s |
 * | step 7a          | 18    | 250 s | 270 s |
 * | accessibility    | 5     | 90 s  | 110 s |
 */

const fixtureFile = (name: string) =>
  readFileSync(resolve(import.meta.dirname, 'fixtures', 'bytes', 'product', 'assets', name))
const STYLED = hashOf(fixtureFile('styled.svg'))
const SCRIPTED = hashOf(fixtureFile('scripted.svg'))

// The server is shared with `bytes.guide.spec.ts` and `images.guide.spec.ts`: the file ends with `RING` in the asset file and `play` stopped.
test.setTimeout(120_000)

test.beforeEach(async () => {
  await endState()
})

test.afterAll(async () => {
  test.setTimeout(60_000)
  await endState()
})

/**
 * An image of the assets section. A locator starts at `[data-assets]`, because the stage can draw the same image.
 */
const thumbnail = (page: Page, hash: string) => page.locator(`[data-assets] img[src$="/bytes/${hash}"]`)

const open = async (page: Page) => {
  await page.goto('/', { timeout: WAIT_MS })
  await expect(page.locator('[data-assets] li')).toHaveCount(3, { timeout: WAIT_MS })
}

test('the thumbnails draw the PNG and the two SVG', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  await expect(thumbnail(page, H1)).toHaveJSProperty('naturalWidth', 2, { timeout: WAIT_MS })
  await expect(thumbnail(page, STYLED)).toHaveJSProperty('naturalWidth', 4, { timeout: WAIT_MS })
  await expect(thumbnail(page, SCRIPTED)).toHaveJSProperty('complete', true, { timeout: WAIT_MS })
  await expect(page.locator('[data-assets] li').filter({ hasText: 'not shown' })).toHaveCount(0)
})

test('a save of RING2 over the asset file draws 3 by 1 with no reload', async ({ page }) => {
  test.setTimeout(170_000)
  const { link, port } = await openWorkbench()
  try {
    await open(page)
    await expect(thumbnail(page, H1)).toHaveJSProperty('naturalWidth', 2, { timeout: WAIT_MS })
    await page.evaluate(() => {
      ;(window as unknown as { marker: number }).marker = 1
    })
    const applied = until(port, 'H2 in the asset', () => assetHash(port) === H2)
    putRing(RING2)
    await applied
    const image = thumbnail(page, H2)
    await expect(image).toHaveJSProperty('naturalWidth', 3, { timeout: WAIT_MS })
    await expect(image).toHaveJSProperty('naturalHeight', 1, { timeout: WAIT_MS })
    expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1)
    const restored = until(port, 'H1 in the asset', () => assetHash(port) === H1)
    putRing(RING)
    await restored
    await expect(thumbnail(page, H1)).toHaveJSProperty('naturalWidth', 2, { timeout: WAIT_MS })
  } finally {
    link.close()
  }
})

test('a 404 for the bytes of the page address shows not shown', async ({ page }) => {
  test.setTimeout(120_000)
  let requests = 0
  await page.route(`${BASE}/bytes/${H1}`, (route) => {
    requests += 1
    return route.fulfill({ status: 404, body: '' })
  })
  await open(page)
  const item = page.locator('[data-assets] li').filter({ hasText: 'a_5f0e1d2c' })
  await expect(item).toContainText('not shown', { timeout: WAIT_MS })
  await expect(item.locator('img')).toHaveCount(0)
  expect(requests).toBeGreaterThan(0)
  await expect(thumbnail(page, STYLED)).toHaveJSProperty('naturalWidth', 4, { timeout: WAIT_MS })
})

test('step 7a: a press and move on the image of the stage starts no drag and no import, and the next drag of files does', async ({
  page,
}) => {
  test.setTimeout(270_000)
  const { link } = await startPlay()
  const requests: string[] = []
  const opened: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/import') {
      requests.push(request.url())
    }
  })
  page.context().on('page', (other) => opened.push(other.url()))
  try {
    await open(page)
    const stage = page.getByRole('complementary', { name: 'Run' }).locator('img').first()
    await expect(stage).toHaveJSProperty('naturalWidth', 2, { timeout: WAIT_MS })
    await page.evaluate(() => {
      ;(window as unknown as { dragstarts: number }).dragstarts = 0
      window.addEventListener('dragstart', () => {
        ;(window as unknown as { dragstarts: number }).dragstarts += 1
      })
    })
    const box = await stage.boundingBox()
    expect(box).not.toBeNull()
    await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2)
    await page.mouse.down()
    await page.mouse.move(100, 500, { steps: 5 })
    expect(await page.evaluate(() => (window as unknown as { dragstarts: number }).dragstarts)).toBe(0)
    expect(await dragEventOf(page, 'dragenter', 'files')).toBe(false)
    expect(await dragEventOf(page, 'dragover', 'files')).toBe(false)
    await expect(page.locator('[data-drop-overlay]')).toHaveCount(0, { timeout: WAIT_MS })
    await page.mouse.up()
    expect(requests).toEqual([])
    expect(opened).toEqual([])
    expect(await dragEventOf(page, 'dragenter', 'files')).toBe(true)
    expect(await dragEventOf(page, 'dragover', 'files')).toBe(true)
    await expect(page.locator('[data-drop-overlay]')).toBeVisible({ timeout: WAIT_MS })
    await dragEventOf(page, 'dragleave', 'files', true)
    await expect(page.locator('[data-drop-overlay]')).toHaveCount(0, { timeout: WAIT_MS })
  } finally {
    link.close()
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the assets section in ${colorScheme} mode: accessibility`, async ({ page }) => {
    test.setTimeout(110_000)
    await page.emulateMedia({ colorScheme })
    await open(page)
    await expect(thumbnail(page, H1)).toHaveJSProperty('naturalWidth', 2, { timeout: WAIT_MS })
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations).toEqual([])
  })
}
