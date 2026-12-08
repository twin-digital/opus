import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { connect } from 'node:net'
import { expect, test } from '@playwright/test'
import type { Locator, Page, Route } from '@playwright/test'
import { CONSTRUCT_MANAGER_ID } from '@thrashplay/wishem-construct-manager'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Port } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD } from '@thrashplay/wishem-sample-product'
import {
  ASSET_COMPONENT,
  H1,
  H2,
  RING,
  RING2,
  bytesOf,
  makeProduct,
  writeBlob,
  writeProduct,
  writeRings,
} from './images-fixture.js'
import { startSampleConstruct } from './sample-construct.js'
import { HUB_PORT } from './hub-port.js'

// Steps 9 to 13 of the test guide, PixiJS page. The expected time of each wait is less than 2 seconds (a start: 3 seconds).
// Each wait has its own limit: WAIT_MS (3 times the expected time) or START_MS.
// The longest test is step 10: 17 of WAIT_MS and 1 of START_MS, so 111 seconds (120 with the close of the construct in afterEach).
// Step 11 has 10 of WAIT_MS and 4 of START_MS: 96 seconds (105 with the close). A failed run of step 11 is at most 141 seconds. The test timeout is 145 seconds.
// The test of the late start holds the start until the limit of 1 ms. The cleanup has at most 2 of START_MS, the port check 1 of 1 second, and the close in finally 1 of START_MS.
const WAIT_MS = 6000
const START_MS = 9000
const BASE = '#1d4ed8'
const SVG_LINE = 'PixiJS cannot draw an SVG image'
const WIDE_LINE = 'a side of 4097 pixels is not from 1 to 4096'

test.setTimeout(145_000)

type Point = readonly [x: number, y: number, color: string]

const RING_PIXELS: Point[] = [
  [0, 0, '#c8a028'],
  [1, 0, '#c8a028'],
  [0, 1, '#c8a028'],
  [1, 1, '#c8a028'],
  [2, 0, BASE],
  [0, 2, BASE],
]
const RING2_PIXELS: Point[] = [
  [0, 0, '#2850c8'],
  [1, 0, '#2850c8'],
  [2, 0, '#2850c8'],
  [3, 0, BASE],
  [0, 1, BASE],
]
const BASE_PIXELS: Point[] = [
  [0, 0, BASE],
  [1, 1, BASE],
  [5, 5, BASE],
]

let construct: ProductConstruct | undefined
let folder: string | undefined
const ports: Port[] = []

test.afterEach(async () => {
  try {
    for (const port of ports.splice(0)) {
      port.close()
    }
    const closing = construct?.close()
    construct = undefined
    if (closing !== undefined) {
      await within('close of the construct', closing, START_MS)
    }
  } finally {
    if (folder !== undefined) {
      rmSync(folder, { recursive: true, force: true })
      folder = undefined
    }
  }
})

/**
 * Rejects when the promise does not settle in `ms`.
 */
const within = <T>(what: string, promise: Promise<T>, ms = WAIT_MS) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

interface HeldStart {
  starting: Promise<ProductConstruct>
  atLimit: () => void
}

const start = async (modelFolder: string, startMs = START_MS, held?: HeldStart) => {
  const starting = held?.starting ?? startSampleConstruct({ port: HUB_PORT, paused: true, modelFolder })
  try {
    construct = await within('start of the construct', starting, startMs)
    return construct
  } catch (error) {
    held?.atLimit()
    // A start that ends late is closed and awaited, so no construct keeps the port.
    await within(
      'close of a late start',
      starting.then((late) => within('close of a late construct', late.close(), START_MS)),
      2 * START_MS,
    ).catch(() => undefined)
    throw error
  }
}

const setMarker = (page: Page) =>
  within(
    'set of the marker',
    page.evaluate(() => {
      ;(window as unknown as { marker: number }).marker = 1
    }),
  )

const marker = (page: Page) =>
  within(
    'marker',
    page.evaluate(() => (window as unknown as { marker?: number }).marker),
  )

/**
 * Decodes a PNG in the page (2D canvas) and gives the colors of the points that differ from the expected colors.
 */
const mismatches = (page: Page, png: Buffer, points: readonly Point[]) =>
  within(
    'colors of the picture',
    page.evaluate(
      async ({ base64, list }) => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const context = canvas.getContext('2d')
        if (context === null) {
          throw new Error('no 2D context')
        }
        context.drawImage(bitmap, 0, 0)
        const wrong: string[] = []
        for (const [x, y, color] of list) {
          const expected = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16))
          const actual = Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3))
          if (actual.some((value, channel) => Math.abs(value - expected[channel]) > 2)) {
            wrong.push(`(${String(x)}, ${String(y)}) is rgb(${actual.join(', ')}), not ${color}`)
          }
        }
        return wrong
      },
      { base64: png.toString('base64'), list: points },
    ),
  )

/**
 * Waits until the picture of the canvas has the colors. The page gives no event for a picture.
 */
const picture = (page: Page, canvas: Locator, points: readonly Point[]) =>
  expect
    .poll(async () => mismatches(page, await canvas.screenshot({ timeout: WAIT_MS }), points), { timeout: WAIT_MS })
    .toEqual([])

/**
 * Compares the picture one time, after a known event.
 */
const pictureNow = async (page: Page, canvas: Locator, points: readonly Point[]) => {
  expect(await mismatches(page, await canvas.screenshot({ timeout: WAIT_MS }), points)).toEqual([])
}

/**
 * Holds the first request for the bytes of the hash at a route. `arrived` gives the route.
 */
const hold = async (page: Page, hash: string) => {
  const held = Promise.withResolvers<Route>()
  let first = true
  await within(
    `route of ${hash}`,
    page.route(`**/bytes/${hash}`, (route) => {
      if (first) {
        first = false
        held.resolve(route)
      } else {
        void route.continue()
      }
    }),
  )
  return { arrived: () => within(`request of ${hash}`, held.promise) }
}

const open = async (page: Page, expectedLink = 1) => {
  await page.goto('/', { timeout: WAIT_MS })
  const canvas = page.locator('canvas[data-ready]')
  await expect(canvas).toBeVisible({ timeout: WAIT_MS })
  await expect(page.getByRole('status')).toContainText(`Connected (link ${String(expectedLink)})`, {
    timeout: WAIT_MS,
  })
  return canvas
}

const inputPort = (kind: 'e2e' | 'manager') => {
  const port = (construct as ProductConstruct).hub.attach({
    id: kind === 'manager' ? CONSTRUCT_MANAGER_ID : 'e2e-images',
    kind: 'input',
  })
  ports.push(port)
  return port
}

const setHash = async (port: Port, hash: string) => {
  const result = await within(
    'submit of the hash',
    port.submit({
      type: 'store/set-field',
      payload: { component: ASSET_COMPONENT, field: IMAGE_BYTES_FIELD, value: hash },
    }),
  )
  expect(result.ok).toBe(true)
}

const withRings = () => {
  const made = makeProduct()
  folder = made.folder
  writeProduct(made.product, H1, H2)
  writeRings(made.product)
  return made.product
}

const withBlob = (hash: string, bytes: Buffer) => {
  const made = makeProduct()
  folder = made.folder
  writeProduct(made.product, hash)
  writeBlob(made.product, hash, bytes)
  return made.product
}

const hashOf = (bytes: Buffer) => `sha256-${createHash('sha256').update(bytes).digest('hex')}`

const lines = (page: Page) => {
  const seen: string[] = []
  page.on('console', (message) => {
    seen.push(message.text())
  })
  return {
    count: (text: string) => seen.filter((line) => line.includes(text)).length,
    arrived: (text: string) =>
      within(
        `console line ${text}`,
        new Promise<void>((resolve) => {
          const check = () => {
            if (seen.some((line) => line.includes(text))) {
              page.off('console', check)
              resolve()
            }
          }
          page.on('console', check)
          check()
        }),
      ),
  }
}

// True when a connection to the port is accepted.
const portOpen = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      resolve(false)
    })
  })

test('a start that ends after its limit is closed and leaves no construct on the port', async () => {
  const made = makeProduct()
  folder = made.folder
  const gate = Promise.withResolvers<undefined>()
  const starting = gate.promise.then(() =>
    startSampleConstruct({ port: HUB_PORT, paused: true, modelFolder: made.product }),
  )
  let late: ProductConstruct | undefined
  try {
    await expect(
      start(made.product, 1, {
        starting,
        atLimit: () => {
          gate.resolve(undefined)
        },
      }),
    ).rejects.toThrow('timeout: start of the construct')
    late = await starting
    expect(await within('check of the port', portOpen(HUB_PORT), 1000)).toBe(false)
  } finally {
    await within('close of the late construct', late?.close() ?? Promise.resolve(), START_MS)
  }
})

test('step 9: the page draws the image of the asset at the top left of the color', async ({ page }) => {
  await start(withRings())
  const canvas = await open(page)
  await picture(page, canvas, RING_PIXELS)
})

test('step 10: a new hash draws a new image, with no reload, and a rewind draws the first image', async ({ page }) => {
  const running = await start(withRings())
  const canvas = await open(page)
  await picture(page, canvas, RING_PIXELS)
  await setMarker(page)
  const held = await hold(page, H2)
  const port = inputPort('e2e')
  const before = running.hub.seq

  await setHash(port, H2)
  const route = await held.arrived()
  // The request of the new image arrived and waits: the first image stays.
  await pictureNow(page, canvas, RING_PIXELS)
  await within('continue of the route', route.continue())
  await picture(page, canvas, RING2_PIXELS)

  await within('rewind', inputPort('manager').submit(hubInputs.rewind(before)))
  await picture(page, canvas, RING_PIXELS)
  await setHash(port, H2)
  await picture(page, canvas, RING2_PIXELS)
  expect(await marker(page)).toBe(1)
})

test('step 11: the picture stays when the construct stops, and a new link draws the new state', async ({ page }) => {
  await start(withRings())
  const canvas = await open(page)
  await picture(page, canvas, RING_PIXELS)
  await setMarker(page)

  await within('close of the construct', (construct as ProductConstruct).close(), START_MS)
  await expect(page.getByRole('status')).toContainText('The construct is not reachable', { timeout: WAIT_MS })
  await pictureNow(page, canvas, RING_PIXELS)

  const second = makeProduct()
  rmSync(folder as string, { recursive: true, force: true })
  folder = second.folder
  writeProduct(second.product, H2)
  writeBlob(second.product, H2, bytesOf(RING2))
  await start(second.product)
  await expect(page.getByRole('status')).toContainText('Connected (link 2)', { timeout: START_MS })
  await picture(page, canvas, RING2_PIXELS)
  expect(await marker(page)).toBe(1)
})

test('step 12: an SVG image draws no image, and the console has one line', async ({ page }) => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><style>rect{fill:#0a0}</style>' +
      '<rect width="20" height="20"/><script>alert(1)</script></svg>',
  )
  const seen = lines(page)
  page.on('dialog', (dialog) => {
    void dialog.dismiss()
  })
  await start(withBlob(hashOf(svg), svg))
  const canvas = await open(page)
  await seen.arrived(SVG_LINE)
  await pictureNow(page, canvas, BASE_PIXELS)
  expect(seen.count(SVG_LINE)).toBe(1)
})

test('step 13: an image that is too wide draws no image, sends no request, and the console has one line', async ({
  page,
}) => {
  const wide = bytesOf(RING)
  wide.writeUInt32BE(4097, 16)
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/bytes/')) {
      requests.push(request.url())
    }
  })
  const seen = lines(page)
  await start(withBlob(hashOf(wide), wide))
  const canvas = await open(page)
  await seen.arrived(WIDE_LINE)
  await pictureNow(page, canvas, BASE_PIXELS)
  expect(seen.count(WIDE_LINE)).toBe(1)
  expect(requests).toEqual([])
})
