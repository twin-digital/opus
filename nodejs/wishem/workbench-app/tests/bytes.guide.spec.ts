import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { Port } from '@thrashplay/wishem-hub'
import {
  BASE,
  FETCH_MS,
  H1,
  H2,
  RING,
  RING2,
  WAIT_MS,
  assetHash,
  endState,
  hashOf,
  putRing,
  startPlay,
  until,
} from './bytes-support.js'
import { surviveReload } from './survive-reload.js'

// Steps 9 and 9a of "The test guide": the browser draws the bytes of an asset from the address of the page.
// Waits have their own limit: WAIT_MS (10 seconds), or FETCH_MS (5 seconds) for a request count. `page.goto`, `context.newPage`, and the direct `page.evaluate` calls have no limit of their own.
// The test "a second page of the context" has the most waits: `startPlay` (30 seconds), 12 waits of 10 seconds (2 `newPage`, 2 `goto`, 2 stage images, 2 thumbnails, 2 draws, 2 `evaluate`), and 3 request counts of 5 seconds: 165 seconds. Its limit is 190 seconds.
// The limit of each other test is 130 seconds.
test.setTimeout(130_000)

const fixtureFile = (name: string) =>
  readFileSync(resolve(import.meta.dirname, 'fixtures', 'bytes', 'product', 'assets', name))
const STYLED = hashOf(fixtureFile('styled.svg'))
const SCRIPTED = hashOf(fixtureFile('scripted.svg'))

/**
 * The path of a hash at the route of the workbench and at the route of `play`.
 */
const ROUTES = [(hash: string) => `/bytes/${hash}`, (hash: string) => `/constructs/play/bytes/${hash}`]

// The server is shared with `images.guide.spec.ts`: the file ends with `RING` in the asset file and `play` stopped.
test.afterAll(async () => {
  test.setTimeout(60_000)
  await endState()
})

/**
 * Draws the image at `path` of the page on a canvas, and gives its size and its first pixel.
 */
const draw = (page: Page, path: string) =>
  page.evaluate(async (url) => {
    const image = new Image()
    image.src = url
    await Promise.race([
      image.decode(),
      new Promise((_resolve, reject) => {
        setTimeout(() => {
          reject(new Error(`no image: ${url}`))
        }, 10_000)
      }),
    ])
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (context === null) {
      throw new Error('no canvas')
    }
    context.drawImage(image, 0, 0)
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      pixels: [...context.getImageData(0, 0, image.naturalWidth, image.naturalHeight).data],
    }
  }, path)

/**
 * Waits until the `img` of the stage is loaded with the width 2 (`RING`).
 */
const expectStageImage = (page: Page) =>
  expect(page.locator('section[aria-label="Stage"] img')).toHaveJSProperty('naturalWidth', 2, { timeout: WAIT_MS })

/**
 * Waits until the three thumbnails of the assets section are complete, so that no request of a thumbnail is in flight.
 */
const thumbnailsLoaded = (page: Page) =>
  expect
    .poll(
      () =>
        surviveReload(() =>
          page.evaluate(() =>
            Array.from(document.querySelectorAll<HTMLImageElement>('[data-assets] img')).map(
              (image) => image.complete && image.naturalWidth > 0,
            ),
          ),
        ),
      { timeout: WAIT_MS, message: 'the three thumbnails are complete' },
    )
    .toEqual([true, true, true])

const requestCount = async () =>
  (
    (await (await fetch(`${BASE}/__bytes-requests`, { signal: AbortSignal.timeout(FETCH_MS) })).json()) as {
      count: number
    }
  ).count

const withPlay = async (use: (port: Port) => Promise<void>) => {
  const { link, port } = await startPlay()
  try {
    await use(port)
  } finally {
    link.close()
  }
}

const solid = (width: number, height: number, [r, g, b]: number[]) =>
  Array.from({ length: width * height }, () => [r, g, b, 255]).flat()

test.describe('the bytes of the workbench page', () => {
  test('an img of each route draws RING', async ({ page }) => {
    await withPlay(async () => {
      await page.goto('/')
      for (const route of ROUTES) {
        expect(await draw(page, route(H1))).toEqual({ width: 2, height: 2, pixels: solid(2, 2, [200, 160, 40]) })
      }
    })
  })

  test('step 9a: a new asset file draws at each route while the page stays open', async ({ page }) => {
    await withPlay(async (port) => {
      await page.goto('/')
      expect(assetHash(port)).toBe(H1)
      try {
        const applied = until(port, 'H2 in the asset', () => assetHash(port) === H2)
        putRing(RING2)
        await applied
        for (const route of ROUTES) {
          expect(await draw(page, route(H2))).toEqual({ width: 3, height: 1, pixels: solid(3, 1, [40, 80, 200]) })
        }
      } finally {
        const restored = until(port, 'H1 in the asset', () => assetHash(port) === H1)
        putRing(RING)
        await restored
      }
    })
  })

  test('an img of an SVG with a style draws the colour of the style at each route', async ({ page }) => {
    await withPlay(async () => {
      await page.goto('/')
      for (const route of ROUTES) {
        expect(await draw(page, route(STYLED))).toEqual({ width: 4, height: 4, pixels: solid(4, 4, [255, 0, 0]) })
      }
    })
  })

  test('an SVG with a style that is opened as a page draws its colour', async ({ page }) => {
    await withPlay(async () => {
      for (const route of ROUTES) {
        const response = await page.goto(route(STYLED), { waitUntil: 'load' })
        expect(response?.status()).toBe(200)
        expect(await page.evaluate(() => getComputedStyle(document.querySelector('rect') as Element).fill)).toBe(
          'rgb(255, 0, 0)',
        )
      }
    })
  })

  test('an SVG with a script that is opened as a page does not run the script', async ({ page }) => {
    await withPlay(async () => {
      for (const route of ROUTES) {
        const response = await page.goto(route(SCRIPTED), { waitUntil: 'load' })
        expect(response?.status()).toBe(200)
        expect(await page.evaluate(() => document.documentElement.getAttribute('data-ran'))).toBeNull()
        expect(await page.evaluate(() => document.documentElement.tagName)).toBe('svg')
      }
    })
  })

  test('a second page of the context reads the bytes from the cache with no request at the server', async ({
    context,
  }) => {
    test.setTimeout(190_000)
    // The dev server loads one module for each file, so the default buffer of 250 entries can fill.
    await context.addInitScript(() => {
      performance.setResourceTimingBufferSize(5000)
    })
    await withPlay(async () => {
      const first = await context.newPage()
      const start = await requestCount()
      await first.goto(`${BASE}/`)
      await expectStageImage(first)
      await thumbnailsLoaded(first)
      await draw(first, ROUTES[0](H1))
      const before = await requestCount()
      // The stage and the route each send one request.
      expect(before).toBeGreaterThanOrEqual(start + 2)
      const second = await context.newPage()
      await second.goto(`${BASE}/`)
      await expectStageImage(second)
      await thumbnailsLoaded(second)
      await draw(second, ROUTES[0](H1))
      expect(await requestCount()).toBe(before)
      for (const route of ROUTES) {
        const transfer = await second.evaluate(
          (url) => {
            const entry = performance.getEntriesByType('resource').find((candidate) => candidate.name === url) as
              PerformanceResourceTiming | undefined
            return entry?.transferSize
          },
          `${BASE}${route(H1)}`,
        )
        expect(transfer).toBe(0)
      }
    })
  })
})
