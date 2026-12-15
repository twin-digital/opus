import { expect, test, type Page } from '@playwright/test'
import { STAMP, WAIT_MS, assetCount, assetFiles, dragEventOf, dropFiles, ownPng } from './import-support.js'

/**
 * Steps 5, 6, 6a, 6b, and 7 of "The test guide", and the drop with a closed link, on the server `--import`.
 * The expected time of a wait is less than 1 second. Each wait has its own limit: WAIT_MS (10 seconds).
 * Each wait counts: `page.goto`, `page.evaluate`, each action, `expect`, and `expect.poll`. `open` has 3 waits.
 * The limit of a test is the sum of its waits and 20 seconds.
 *
 * | Test                  | Waits | Sum   | Limit |
 * | --------------------- | ----- | ----- | ----- |
 * | step 5                | 23    | 230 s | 270 s |
 * | step 6                | 6     | 60 s  | 80 s  |
 * | steps 6a and 6b       | 10    | 130 s | 150 s |
 * | step 7                | 13    | 130 s | 150 s |
 * | a trusted drop        | 10    | 100 s | 120 s |
 * | a trusted drop, closed link | 10 | 100 s | 120 s |
 *
 * The test of steps 6a and 6b has one wait of 30 seconds.
 */
const WAIT = { timeout: WAIT_MS }
const status = (page: Page) => page.locator('[data-assets] [role="status"]:not(.sr-only)')
const lines = (page: Page) => status(page).locator('li')
const importButton = (page: Page) => page.getByRole('button', { name: 'Add image' })

/**
 * Opens the page and gives the number of assets that the server has now.
 */
const open = async (page: Page) => {
  await page.goto('/', { timeout: WAIT_MS })
  await expect(importButton(page)).toBeEnabled(WAIT)
  return assetCount(page)
}

test('step 5: the button imports a selected file, and the same file again', async ({ page }) => {
  test.setTimeout(270_000)
  const before = await open(page)
  // Bytes and a name of this run: no asset file of an earlier run holds them.
  const bytes = ownPng('button')
  const file = `button-${STAMP}.png`
  for (const round of [1, 2]) {
    await importButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Add image from file...' })).toBeFocused(WAIT)
    const chooser = page.waitForEvent('filechooser', WAIT)
    // A round trip to the page makes sure that the browser intercepts the chooser before the key.
    await page.evaluate(() => undefined)
    await page.keyboard.press('Enter')
    await (await chooser).setFiles({ name: `Button ${STAMP}.png`, mimeType: 'image/png', buffer: bytes })
    await expect(lines(page)).toHaveText([`Button ${STAMP}.pngImported`], WAIT)
    await expect.poll(() => assetCount(page), WAIT).toBe(before + round)
    await expect(importButton(page)).toBeFocused(WAIT)
    // The input forgets the file, so that a selection of the same file fires a change again.
    await expect(page.locator('input[type="file"]')).toHaveValue('', WAIT)
    // Each import has its own asset file.
    const files = round === 1 ? [file] : [file, `button-${STAMP}-2.png`]
    await expect.poll(() => assetFiles(`button-${STAMP}`).sort(), WAIT).toEqual(files.sort())
  }
})

test('step 6: a drop of notes.txt and Gold Ring.png gives one refusal and one import', async ({ page }) => {
  test.setTimeout(80_000)
  const before = await open(page)
  const prevented = await dropFiles(page, [
    { name: 'notes.txt', type: 'text/plain', bytes: Buffer.from('text') },
    { name: 'Gold Ring.png', type: 'image/png' },
  ])
  expect(prevented).toEqual([true, true, true])
  await expect(lines(page)).toHaveText(
    ['notes.txtThe product imports only image/png, image/jpeg, and image/webp files.', 'Gold Ring.pngImported'],
    WAIT,
  )
  await expect.poll(() => assetCount(page), WAIT).toBe(before + 1)
})

test('steps 6a and 6b: 21 files give 20 results, and Clear results moves the focus to Add image', async ({ page }) => {
  test.setTimeout(150_000)
  const before = await open(page)
  const files = Array.from({ length: 21 }, (_v, n) => ({ name: `ring ${String(n + 1)}.png`, type: 'image/png' }))
  await dropFiles(page, files)
  await expect(status(page)).toContainText('1 file was not imported. At most 20 files at a time.', WAIT)
  await expect(lines(page)).toHaveCount(20, WAIT)
  await expect(status(page).getByText('Imported', { exact: true })).toHaveCount(20, { timeout: 30_000 })
  await expect.poll(() => assetCount(page), WAIT).toBe(before + 20)
  await page.getByRole('button', { name: 'Clear results' }).click()
  await expect(importButton(page)).toBeFocused(WAIT)
  await expect(lines(page)).toHaveCount(0, WAIT)
})

test('step 7: a drag of text keeps its behavior, and a drag of files shows the overlay and leaves', async ({
  page,
}) => {
  test.setTimeout(150_000)
  await open(page)
  const overlay = page.locator('[data-drop-overlay]')
  expect(await dragEventOf(page, 'dragenter', 'text')).toBe(false)
  expect(await dragEventOf(page, 'dragover', 'text')).toBe(false)
  await expect(overlay).toHaveCount(0, WAIT)
  expect(await dragEventOf(page, 'dragenter', 'files')).toBe(true)
  await expect(overlay).toBeVisible(WAIT)
  await expect(overlay).toContainText('Drop PNG files to add assets to the product', WAIT)
  await dragEventOf(page, 'dragleave', 'files', false)
  await expect(overlay).toBeVisible(WAIT)
  await dragEventOf(page, 'dragleave', 'files', true)
  await expect(overlay).toHaveCount(0, WAIT)
})

/**
 * A trusted drag of `/srv/drop/Gold Ring.png` of the browser container, with the CDP of the page.
 */
const trustedDrop = async (page: Page) => {
  const session = await page.context().newCDPSession(page)
  const data = { items: [], files: ['/srv/drop/Gold Ring.png'], dragOperationsMask: 1 }
  const [x, y] = [640, 300]
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await session.send('Input.dispatchDragEvent', { type, x, y, data })
  }
  await session.detach()
}

test('a trusted drop imports the file, and the browser opens no page', async ({ page }) => {
  test.setTimeout(120_000)
  const before = await open(page)
  const opened: string[] = []
  page.context().on('page', (other) => opened.push(other.url()))
  const url = page.url()
  await trustedDrop(page)
  await expect(lines(page)).toHaveText(['Gold Ring.pngImported'], WAIT)
  await expect.poll(() => assetCount(page), WAIT).toBe(before + 1)
  expect(page.url()).toBe(url)
  expect(opened).toEqual([])
})

test('a trusted drop with a closed link keeps the page and shows a result', async ({ page }) => {
  test.setTimeout(120_000)
  const sockets: { close: () => void }[] = []
  let blocked = false
  await page.routeWebSocket(/\/link$/, (socket) => {
    if (blocked) {
      void socket.close()
      return
    }
    socket.connectToServer()
    sockets.push({ close: () => void socket.close() })
  })
  await open(page)
  const opened: string[] = []
  page.context().on('page', (other) => opened.push(other.url()))
  const url = page.url()
  blocked = true
  sockets.forEach((socket) => {
    socket.close()
  })
  await trustedDrop(page)
  await expect(lines(page)).toHaveText(
    ['Gold Ring.pngThe asset is not added. The workbench does not run. Start it, and try again.'],
    WAIT,
  )
  expect(page.url()).toBe(url)
  expect(opened).toEqual([])
})
