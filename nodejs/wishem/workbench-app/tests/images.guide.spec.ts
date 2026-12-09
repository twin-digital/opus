import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { surviveReload } from './survive-reload.js'
import { ASSETS, H1, H2, LINK, RING, RING2, assetHash, putRing, until as untilIn } from './bytes-support.js'
import { openTestLink } from './test-link.js'

// Steps 2 to 6 and 8 of "The test guide": the stage draws the image of an asset.
// The requests and the routes use the path of the stage, `/constructs/play/bytes/<hash>`, because the thumbnails of the assets section request `/bytes/<hash>`.
// The expected time of a wait is less than 1 second. Each wait has its own limit of WAIT_MS (4 seconds).
// `expectImage` has 3 limits (the poll, its last call, and the last picture). The `beforeEach` hook (`endState`) has 4 waits
// and the cleanup of LATE_MS, so 24 seconds, and the hook counts in the test limit.
// The sum of the limits of a run that fails is at most 120 seconds (steps 2 to 4: 22 waits), 164 seconds (steps 5 and 6: 33 waits),
// and 164 seconds (step 8: 33 waits), each with LATE_MS and the hook. Each test limit is above its sum.
const WAIT_MS = 4_000
const LATE_MS = 8_000

const until = (port: Port, name: string, check: () => boolean) => untilIn(port, name, check, WAIT_MS)

const lateCleanups: Promise<unknown>[] = []

/**
 * Rejects when the work does not settle in `ms`. A result that arrives after the limit goes to `onLate`.
 * `settleLate` awaits that cleanup.
 */
const bounded = async <T>(name: string, work: Promise<T>, onLate?: (value: T) => unknown, ms = WAIT_MS): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const state = { late: false }
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          state.late = true
          reject(new Error(`Timeout of ${String(ms)} ms while waiting for: ${name}`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (state.late) {
      lateCleanups.push(work.then((value) => onLate?.(value)).catch(() => undefined))
    }
  }
}

// Awaits the cleanup of each result that arrived after its limit, for at most LATE_MS. It never rejects.
const settleLate = async () => {
  let timer: NodeJS.Timeout | undefined
  await Promise.race([
    Promise.allSettled(lateCleanups.splice(0)),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, LATE_MS)
    }),
  ])
  clearTimeout(timer)
}

/**
 * A link to the workbench with an input port. `close` closes the link and its socket.
 * A link that opens after the limit is closed.
 */
const openBounded = async () => {
  const socket = new WebSocket(LINK)
  try {
    const link = await bounded(
      'open of the workbench',
      webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }])),
      (late) => {
        late.close()
      },
    )
    const port: Port = link.ports.guide
    const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
    return {
      port,
      entry,
      close: () => {
        link.close()
        socket.close()
      },
    }
  } catch (error) {
    socket.close()
    await settleLate()
    throw error
  }
}

/**
 * Puts the asset file to `RING` and stops `play`.
 */
const endState = async () => {
  const { port, entry, close } = await openBounded()
  try {
    if (assetHash(port) !== H1) {
      const applied = until(port, 'H1 in the asset', () => assetHash(port) === H1)
      putRing(RING)
      await applied
    }
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await bounded('stop of play', port.submit(constructInputs.stop('play')))
      await until(port, 'play stopped', () => entry()?.status === 'stopped')
    }
  } finally {
    close()
    await settleLate()
  }
}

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
const picture = (page: Page) => bounded('picture of the stage', page.evaluate(pictureOf, STAGE))

const pictureOf = (selector: string) => {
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
}

/**
 * Waits until the `img` of the stage has the natural size and the color of the bytes with the hash.
 */
const expectImage = async (page: Page, hash: string) => {
  const size = hash === H1 ? [2, 2] : [3, 1]
  await expect
    .poll(
      async () => {
        const shown = await surviveReload(() => picture(page))
        return shown == null ? null : [shown.width, shown.height]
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
const imageGone = (page: Page) => {
  const work = bounded('image gone', page.evaluate(goneIn, { selector: STAGE, ms: WAIT_MS }), undefined, 2 * WAIT_MS)
  work.catch(() => undefined)
  return work
}

const goneIn = ({ selector, ms }: { selector: string; ms: number }) =>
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
  })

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

const count = async (page: Page) =>
  Number(/Count:? (\d+)/.exec((await page.locator(STAGE).textContent({ timeout: WAIT_MS })) ?? '')?.[1])

/**
 * Step 2: a run and a pause. The stage shows the color, the count, and the image 2 by 2. Sets the marker of the page.
 */
const runAndPause = async (page: Page) => {
  await page.goto('/', { timeout: WAIT_MS })
  await control(page, 'Run').click({ timeout: WAIT_MS })
  await expect(page.getByRole('complementary', { name: 'Run' }).getByRole('status', { name: 'Run state' })).toHaveText(
    'Running',
    {
      timeout: WAIT_MS,
    },
  )
  await control(page, 'Pause').click({ timeout: WAIT_MS })
  await expect(page.getByRole('complementary', { name: 'Run' }).getByRole('status', { name: 'Run state' })).toHaveText(
    'Paused',
    {
      timeout: WAIT_MS,
    },
  )
  await expect(page.locator(STAGE).getByRole('img', { name: /^Color #/ })).toBeVisible({ timeout: WAIT_MS })
  await expectImage(page, H1)
  await bounded(
    'set of the marker',
    page.evaluate(() => {
      ;(window as unknown as { marker: number }).marker = 1
    }),
  )
}

const marker = (page: Page) =>
  bounded(
    'marker',
    page.evaluate(() => (window as unknown as { marker?: number }).marker),
  )

test('steps 2 to 4: the stage draws the image, a new version with no reload, and an undo', async ({ page }) => {
  test.setTimeout(130_000)
  const { close, port } = await openBounded()
  try {
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))
    await runAndPause(page)

    // Step 3: the new version draws with no reload, and the page asks once for `H2`.
    const seq = await put(port, RING2, H2)
    await expectImage(page, H2)
    expect(requests.filter((url) => url.endsWith(`/constructs/play/bytes/${H2}`))).toHaveLength(1)
    expect(await marker(page)).toBe(1)

    // Step 4: a rewind of the hub gives `RING` again, in the picture and in the file.
    expect(seq).toBeGreaterThan(0)
    expect(await bounded('rewind', port.submit(hubInputs.rewind((seq ?? 1) - 1)))).toMatchObject({ ok: true })
    await until(port, 'H1 in the asset', () => assetHash(port) === H1)
    await expectImage(page, H1)
    expect(readFileSync(resolve(ASSETS, 'ring.png')).equals(RING)).toBe(true)
    expect(await marker(page)).toBe(1)
  } finally {
    close()
    await settleLate()
  }
})

test('steps 5 and 6: a step back keeps the new image, and a stop with a run shows the image of the file', async ({
  page,
}) => {
  test.setTimeout(170_000)
  const { close, port } = await openBounded()
  try {
    await runAndPause(page)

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
    await expect(page.locator(STAGE)).toContainText('Stopped. Press Run to start the product.', {
      timeout: WAIT_MS,
    })
    expect(await picture(page)).toBeNull()
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expectImage(page, H2)
    expect(await marker(page)).toBe(1)
  } finally {
    close()
    await settleLate()
  }
})

test('step 8: a failed load draws nothing, and a new URL or a new link draws again', async ({ browser, baseURL }) => {
  test.setTimeout(170_000)
  // A Playwright route turns off the HTTP cache. The test checks the failed-load flow, not a cache effect.
  let context: BrowserContext | undefined
  let closeLink: (() => void) | undefined
  try {
    context = await bounded('new context', browser.newContext({ baseURL }), (late) => late.close())
    const { close, port } = await openBounded()
    closeLink = close
    // The file holds `RING2` before the page opens.
    await put(port, RING2, H2)
    const page = await bounded('new page', context.newPage())
    await page.goto('/', { timeout: WAIT_MS })
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expectImage(page, H2)
    const sent: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith(`/constructs/play/bytes/${H1}`)) {
        sent.push(request.url())
      }
    })

    // The URL of `H1` is blocked: no image and no broken picture.
    await bounded(
      'route',
      context.route(`**/constructs/play/bytes/${H1}`, (route) => route.abort()),
    )
    const gone = imageGone(page)
    await put(port, RING, H1)
    await gone
    expect(await picture(page)).toBeNull()
    expect(sent).toHaveLength(1)

    // The block ends. A new URL draws.
    await bounded('unroute', context.unroute(`**/constructs/play/bytes/${H1}`))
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
    await expect(page.locator(STAGE)).toContainText('Stopped. Press Run to start the product.', {
      timeout: WAIT_MS,
    })
    await control(page, 'Run').click({ timeout: WAIT_MS })
    await expectImage(page, H1)
  } finally {
    closeLink?.()
    try {
      if (context !== undefined) {
        await bounded('close of the context', context.close())
      }
    } finally {
      await settleLate()
    }
  }
})
