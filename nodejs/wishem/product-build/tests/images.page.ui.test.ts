// Step 14 of the test guide of the change 898: the page of the extracted build draws the image of an asset.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { IMAGE_BYTES_FIELD } from '@thrashplay/wishem-sample-product'
import { ASSET_COMPONENT, H1, H2, makeProduct, writeProduct, writeRings } from './images-fixture.ts'
import { addresses, cleanup, extract, SAMPLE, SCRIPTS, start, tempFolder, waitFor, WISHEM, within } from './support.ts'

const DOWN = 'No link. The page tries again.'
// The expected time of each wait is less than 2 seconds. Each wait has its own limit.
// The first test has at most 8 waits of WAIT_MS and 4 of SHOW_MS (64 seconds), the second 7 and 3 (53 seconds). The test limits are above these sums.
const WAIT_MS = 5_000
const SHOW_MS = 6_000
const BUILD_MS = 25_000

let root = ''

const sizeOf = (page: Page) =>
  within(
    'the size of the image',
    page.evaluate(() => {
      const image = document.querySelector('img')
      return image === null ? null : [image.naturalWidth, image.naturalHeight]
    }),
    WAIT_MS,
  )

const setMarker = (page: Page) =>
  within(
    'the set of the marker',
    page.evaluate(() => {
      ;(window as unknown as { reloadMarker: boolean }).reloadMarker = true
    }),
    WAIT_MS,
  )

const marker = (page: Page) =>
  within(
    'the marker',
    page.evaluate(() => (window as unknown as { reloadMarker?: boolean }).reloadMarker),
    WAIT_MS,
  )

const expectSize = (page: Page, size: number[]) =>
  expect.poll(() => sizeOf(page), { timeout: SHOW_MS, message: `the image is ${size.join(' by ')}` }).toEqual(size)

test.beforeAll(async () => {
  test.setTimeout(35_000)
  const made = makeProduct()
  writeProduct(made.product, H1, H2)
  writeRings(made.product)
  const out = join(await tempFolder(), 'image-product')
  const proc = start(process.execPath, [
    WISHEM,
    'build',
    '--product',
    made.product,
    '--product-scripts',
    SCRIPTS,
    '--product-views',
    join(SAMPLE, 'views', 'react'),
    '--name',
    'image-product',
    '--step-ms',
    '500',
    '--out',
    out,
  ])
  const code = await within('the build', proc.exit, BUILD_MS).catch((error: unknown) => {
    proc.kill('SIGKILL')
    throw error
  })
  expect(code, proc.stderr.join('\n')).toBe(0)
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  root = join(run, 'image-product')
})

test.afterAll(cleanup)

test('the page draws the image of an asset, and draws it again after a new start', async ({ page }) => {
  test.setTimeout(80_000)
  const status = page.locator('#status')
  // The first start.
  const first = start(process.execPath, ['run.mjs', '--port', '0', '--paused'], root)
  const found = await waitFor('the link line', () => addresses(first.lines), WAIT_MS)
  const port = new URL(found.link).port
  await page.goto(found.page, { timeout: WAIT_MS })
  await expectSize(page, [2, 2])
  await setMarker(page)

  // The stop: the page keeps the image. The second start on the same port.
  first.kill('SIGINT')
  expect(await within('the stop', first.exit, WAIT_MS)).toBe(0)
  await expect(status).toHaveText(DOWN, { timeout: SHOW_MS })
  expect(await sizeOf(page)).toEqual([2, 2])
  const second = start(process.execPath, ['run.mjs', '--port', port, '--paused'], root)
  await waitFor('the link line', () => addresses(second.lines), WAIT_MS)
  await expect(status).toHaveText('', { timeout: SHOW_MS })
  await expectSize(page, [2, 2])
  expect(await marker(page)).toBe(true)
  second.kill('SIGINT')
  expect(await within('the stop', second.exit, WAIT_MS)).toBe(0)
})

test('a new start with the hash of the second image draws it', async ({ page }) => {
  test.setTimeout(70_000)
  const status = page.locator('#status')
  const first = start(process.execPath, ['run.mjs', '--port', '0', '--paused'], root)
  const found = await waitFor('the link line', () => addresses(first.lines), WAIT_MS)
  const port = new URL(found.link).port
  await page.goto(found.page, { timeout: WAIT_MS })
  await expectSize(page, [2, 2])
  await setMarker(page)
  first.kill('SIGINT')
  expect(await within('the stop', first.exit, WAIT_MS)).toBe(0)
  await expect(status).toHaveText(DOWN, { timeout: SHOW_MS })
  const statePath = join(root, 'model', 'state.json')
  const state = (await readFile(statePath, 'utf8')).replace(
    new RegExp(`("${IMAGE_BYTES_FIELD}":\\s*)"${H1}"`),
    `$1"${H2}"`,
  )
  expect(state).toContain(ASSET_COMPONENT)
  await writeFile(statePath, state)
  const second = start(process.execPath, ['run.mjs', '--port', port, '--paused'], root)
  await waitFor('the link line', () => addresses(second.lines), WAIT_MS)
  await expectSize(page, [3, 1])
  expect(await marker(page)).toBe(true)
  second.kill('SIGINT')
  expect(await within('the stop', second.exit, WAIT_MS)).toBe(0)
})
