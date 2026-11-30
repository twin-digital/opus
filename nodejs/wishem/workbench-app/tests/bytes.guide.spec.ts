import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'

// Steps 9 and 9a of "The test guide": the browser draws the bytes of an asset from the address of the page.
// 3 waits of 10 seconds (the start of `play` takes about 1 second) and the actions: the timeout is 60 seconds.
const BASE = 'http://127.0.0.1:4194'
const LINK = 'ws://127.0.0.1:4194/link'
const WAIT_MS = 10_000
const FETCH_MS = 5_000

test.setTimeout(60_000)

const ASSETS = resolve(import.meta.dirname, '..', '.e2e-bytes-product', 'assets')
const RING = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC',
  'base64',
)
const RING2 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==',
  'base64',
)
const hashOf = (data: Buffer) => `sha256-${createHash('sha256').update(data).digest('hex')}`
const fixtureFile = (name: string) =>
  readFileSync(resolve(import.meta.dirname, 'fixtures', 'bytes', 'product', 'assets', name))
const H1 = hashOf(RING)
const H2 = hashOf(RING2)
const STYLED = hashOf(fixtureFile('styled.svg'))
const SCRIPTED = hashOf(fixtureFile('scripted.svg'))

/** The path of a hash at the route of the workbench and at the route of `play`. */
const ROUTES = [(hash: string) => `/bytes/${hash}`, (hash: string) => `/constructs/play/bytes/${hash}`]

/** Waits for a state of a link: `check` holds after the next event, or now. */
const until = (port: Port, name: string, check: () => boolean): Promise<void> =>
  new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      unsubscribe()
      reject(new Error(`Timeout of ${String(WAIT_MS)} ms while waiting for: ${name}`))
    }, WAIT_MS)
    const done = () => {
      if (check()) {
        clearTimeout(timer)
        unsubscribe()
        resolvePromise()
      }
    }
    const unsubscribe = port.subscribe(done)
    done()
  })

/** Draws the image at `path` of the page on a canvas, and gives its size and its first pixel. */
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

const requestCount = async () =>
  (
    (await (await fetch(`${BASE}/__bytes-requests`, { signal: AbortSignal.timeout(FETCH_MS) })).json()) as {
      count: number
    }
  ).count

/** A link to the workbench with `play` running. */
const startPlay = async () => {
  const link = await openLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  await port.submit(constructInputs.start('play', { running: false }))
  await until(port, 'play runs', () => entry()?.status === 'running')
  return { link, port }
}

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
      const part = () => port.read()['product-bytes'] as Record<string, unknown>
      const part2 = () => Object.hasOwn(part(), H2)
      expect(part2()).toBe(false)
      const applied = until(port, 'H2 in product-bytes', part2)
      const partial = resolve(ASSETS, '.save-ring.png')
      try {
        writeFileSync(partial, RING2)
        renameSync(partial, resolve(ASSETS, 'ring.png'))
        await applied
        for (const route of ROUTES) {
          expect(await draw(page, route(H2))).toEqual({ width: 3, height: 1, pixels: solid(3, 1, [40, 80, 200]) })
        }
      } finally {
        writeFileSync(partial, RING)
        renameSync(partial, resolve(ASSETS, 'ring.png'))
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
    await withPlay(async () => {
      const first = await context.newPage()
      await first.goto(`${BASE}/`)
      await draw(first, ROUTES[0]?.(H1) ?? '')
      const before = await requestCount()
      expect(before).toBeGreaterThan(0)
      const second = await context.newPage()
      await second.goto(`${BASE}/`)
      await draw(second, ROUTES[0]?.(H1) ?? '')
      const transfer = await second.evaluate((hash) => {
        const entry = performance.getEntriesByType('resource').find((candidate) => candidate.name.endsWith(hash)) as
          PerformanceResourceTiming | undefined
        return entry?.transferSize
      }, H1)
      expect(transfer).toBe(0)
      expect(await requestCount()).toBe(before)
    })
  })
})
