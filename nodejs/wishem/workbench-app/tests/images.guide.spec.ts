import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { hubInputs, type Port } from '@thrashplay/wishem-hub'
import {
  ASSETS,
  H1,
  H2,
  RING,
  RING2,
  WAIT_MS,
  assetHash,
  endState,
  openWorkbench,
  putRing,
  until,
} from './bytes-support.js'

// Steps 2 to 6 and 8 of "The test guide": the stage draws the image of an asset.
// The longest test has at most 27 waits of 10 seconds (WAIT_MS). The expected time of a wait is less than 2 seconds: the timeout is 300 seconds.
test.setTimeout(300_000)

/**
 * Rejects when the work does not settle in WAIT_MS. A late result goes to `onLate`.
 */
const bounded = async <T>(name: string, work: Promise<T>, onLate?: (value: T) => unknown): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const state = { late: false }
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          state.late = true
          reject(new Error(`Timeout of ${String(WAIT_MS)} ms while waiting for: ${name}`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (state.late) {
      void work.then((value) => onLate?.(value)).catch(() => undefined)
    }
  }
}

const openBounded = () =>
  bounded('open of the workbench', openWorkbench(), (late) => {
    late.link.close()
  })

const STAGE = 'section[aria-label="Stage"]'
const COLORS = new Map([
  [H1, [200, 160, 40]],
  [H2, [40, 80, 200]],
])

// The server is shared with `bytes.guide.spec.ts`: the file ends with `RING` in the asset file and `play` stopped.
test.beforeEach(async () => {
  await endState()
})

test.afterAll(async () => {
  await endState()
})

const control = (page: Page, name: string) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name, exact: true })

/**
 * The natural size and the first pixel of the `img` of the stage, or `null` with no `img`.
 */
const picture = (page: Page) =>
  page.evaluate((selector) => {
    const image = document.querySelector<HTMLImageElement>(`${selector} img`)
    if (image === null) {
      return null
    }
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    const pixel: number[] = []
    if (image.naturalWidth > 0 && context !== null) {
      context.drawImage(image, 0, 0)
      pixel.push(...context.getImageData(0, 0, 1, 1).data)
    }
    return { width: image.naturalWidth, height: image.naturalHeight, src: image.getAttribute('src'), pixel }
  }, STAGE)

/**
 * Waits until the `img` of the stage has the natural size and the color of the bytes with the hash.
 */
const expectImage = async (page: Page, hash: string) => {
  const size = hash === H1 ? [2, 2] : [3, 1]
  await expect
    .poll(
      async () => {
        const shown = await picture(page)
        return shown === null ? null : [shown.width, shown.height]
      },
      { timeout: WAIT_MS, message: `the image of ${hash} is ${size.join(' by ')}` },
    )
    .toEqual(size)
  const shown = await picture(page)
  const expected = COLORS.get(hash) ?? []
  expect(shown?.src?.endsWith(`/constructs/play/bytes/${hash}`)).toBe(true)
  for (const [channel, value] of expected.entries()) {
    expect(Math.abs((shown?.pixel[channel] ?? -999) - value)).toBeLessThanOrEqual(2)
  }
}

/**
 * Resolves when the stage has no `img`: now, and after each change of the page.
 */
const imageGone = (page: Page) =>
  page.evaluate(
    ({ selector, ms }) =>
      new Promise<void>((resolveGone, reject) => {
        const gone = () => document.querySelector(`${selector} img`) === null
        const timer = setTimeout(() => {
          observer.disconnect()
          reject(new Error(`the image is still in the stage after ${String(ms)} ms`))
        }, ms)
        const observer = new MutationObserver(() => {
          if (gone()) {
            clearTimeout(timer)
            observer.disconnect()
            resolveGone()
          }
        })
        observer.observe(document.body, { childList: true, subtree: true, attributes: true })
        if (gone()) {
          clearTimeout(timer)
          observer.disconnect()
          resolveGone()
        }
      }),
    { selector: STAGE, ms: WAIT_MS },
  )

/**
 * Writes the asset file, and waits for the value in the part `product`.
 * Gives the sequence number of the first applied input that names the hash.
 */
const put = async (port: Port, bytes: Buffer, hash: string) => {
  let seq: number | undefined
  const off = port.subscribe((event) => {
    if (event.type === 'applied' && seq === undefined && JSON.stringify(event.input.payload ?? null).includes(hash)) {
      seq = event.input.seq
    }
  })
  const applied = until(port, `${hash} in the asset`, () => assetHash(port) === hash)
  putRing(bytes)
  try {
    await applied
  } finally {
    off()
  }
  return seq
}

const count = async (page: Page) => Number(/Count:? (\d+)/.exec((await page.locator(STAGE).textContent()) ?? '')?.[1])

test('steps 2 to 6: the stage draws a new version, an undo, a step back, and a stop with a run', async ({ page }) => {
  const { link, port } = await openBounded()
  try {
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))

    // Step 2: run, then pause. The stage shows the color, the count, and the image 2 by 2.
    await page.goto('/', { timeout: WAIT_MS })
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expect(page.getByRole('complementary', { name: 'Run' }).getByRole('status')).toHaveText('Running', {
      timeout: WAIT_MS,
    })
    await control(page, 'Pause').click({ timeout: WAIT_MS })
    await expect(page.getByRole('complementary', { name: 'Run' }).getByRole('status')).toHaveText('Paused', {
      timeout: WAIT_MS,
    })
    await expect(page.locator(STAGE).getByRole('img', { name: /^Color #/ })).toBeVisible({ timeout: WAIT_MS })
    await expectImage(page, H1)
    await page.evaluate(() => {
      ;(window as unknown as { marker: number }).marker = 1
    })
    const marker = () => page.evaluate(() => (window as unknown as { marker?: number }).marker)

    // Step 3: the new version draws with no reload, and the page asks once for `H2`.
    const seq = await put(port, RING2, H2)
    await expectImage(page, H2)
    expect(requests.filter((url) => url.endsWith(H2))).toHaveLength(1)
    expect(await marker()).toBe(1)

    // Step 4: a rewind of the hub gives `RING` again, in the picture and in the file.
    expect(seq).toBeGreaterThan(0)
    expect(await bounded('rewind', port.submit(hubInputs.rewind((seq ?? 1) - 1)))).toMatchObject({ ok: true })
    await until(port, 'H1 in the asset', () => assetHash(port) === H1)
    await expectImage(page, H1)
    expect(readFileSync(resolve(ASSETS, 'ring.png')).equals(RING)).toBe(true)
    expect(await marker()).toBe(1)

    // Step 5: a step, a new version, and a step back. The count is the count before the step, and the image stays.
    const before = await count(page)
    await control(page, 'Step').click({ timeout: WAIT_MS })
    await expect.poll(() => count(page), { timeout: WAIT_MS }).toBe(before + 1)
    await put(port, RING2, H2)
    await expectImage(page, H2)
    await control(page, 'Step back').click({ timeout: WAIT_MS })
    await expect.poll(() => count(page), { timeout: WAIT_MS }).toBe(before)
    await expectImage(page, H2)

    // Step 6: a stop shows the zero state, and a run shows the image of the file.
    await control(page, 'Stop').click({ timeout: WAIT_MS })
    await expect(page.locator(STAGE)).toContainText('Not running. Press Run to start the product.', {
      timeout: WAIT_MS,
    })
    expect(await picture(page)).toBeNull()
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expectImage(page, H2)
    expect(await marker()).toBe(1)
  } finally {
    link.close()
  }
})

test('step 8: a failed load draws nothing, and a new URL or a new link draws again', async ({ browser, baseURL }) => {
  // A Playwright route turns off the HTTP cache. The test checks the failed-load flow, not a cache effect.
  const context = await browser.newContext({ baseURL })
  const { link, port } = await openBounded()
  try {
    // The file holds `RING2` before the page opens.
    await put(port, RING2, H2)
    const page = await context.newPage()
    await page.goto('/', { timeout: WAIT_MS })
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expectImage(page, H2)
    const sent: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith(H1)) {
        sent.push(request.url())
      }
    })

    // The URL of `H1` is blocked: no image and no broken picture.
    await context.route(`**/bytes/${H1}`, (route) => route.abort())
    const gone = imageGone(page)
    await put(port, RING, H1)
    await gone
    expect(await picture(page)).toBeNull()
    expect(sent).toHaveLength(1)

    // The block ends. A new URL draws.
    await context.unroute(`**/bytes/${H1}`)
    await put(port, RING2, H2)
    await expectImage(page, H2)

    // The same URL of the same link is not asked again.
    const goneAgain = imageGone(page)
    await put(port, RING, H1)
    await goneAgain
    expect(await picture(page)).toBeNull()
    expect(sent).toHaveLength(1)

    // A stop and a run make a new link, and the image draws.
    await control(page, 'Stop').click({ timeout: WAIT_MS })
    await expect(page.locator(STAGE)).toContainText('Not running. Press Run to start the product.', {
      timeout: WAIT_MS,
    })
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expectImage(page, H1)
  } finally {
    link.close()
    await context.close()
  }
})
