import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { FETCH_MS, WAIT_MS, until, within } from './bytes-support.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// Steps 3 and 4 of "The test guide" of the change 901: the stage draws the SVG ring and, after a rewind, the PNG ring.
// The server `--agent-ring` sends the calls of `fixtures/asset-calls.json` after its start. The expected time of a wait is less than 1 second.
// Each wait has its own limit of WAIT_MS (10 seconds) or FETCH_MS (5 seconds). The test has 5 waits of the link and the route (30 seconds),
// 18 waits of the page (180 seconds), and 6 waits of the files (60 seconds). The panel Run needs the link to the hub, and
// the wait for it has the limit READY_MS (40 seconds, expected under 2 seconds). The sum is 310 seconds, so the limit of the test is 360 seconds.
test.setTimeout(360_000)
const READY_MS = 40_000

const BASE = e2eUrl('agent-ring')
const LINK = e2eLink('agent-ring')
const STAGE = 'section[aria-label="Stage"]'
const BYTES_FIELD = 'fld_88820135-b958-4773-8066-73a2691fafa5'
/**
 * The color of the ring in the PNG and in the SVG: `#8a8f98`.
 */
const IRON = [0x8a, 0x8f, 0x98]

interface Ring {
  s4: number
  s10: number
  png: string
  svg: string
  product: string
}

const control = (page: Page, name: string) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name, exact: true })

const status = (page: Page) =>
  page.getByRole('complementary', { name: 'Run' }).getByRole('status', { name: 'Run state' })

/**
 * Presses Run, and then Pause.
 */
const runAndPause = async (page: Page) => {
  await control(page, 'Run').click({ timeout: WAIT_MS })
  await expect(status(page)).toHaveText('Running', { timeout: WAIT_MS })
  await control(page, 'Pause').click({ timeout: WAIT_MS })
  await expect(status(page)).toHaveText('Paused', { timeout: WAIT_MS })
}

/**
 * The natural size, the address, and the pixel (32, 8) of the `img` of the stage, or `null` with no `img`.
 */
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
    pixel.push(...context.getImageData(32, 8, 1, 1).data)
  }
  return { width: image.naturalWidth, height: image.naturalHeight, src: image.getAttribute('src'), pixel }
}

/**
 * Waits until the stage draws the ring of the hash: 64 by 64 pixels, the address of the hash, and the iron color.
 */
const expectRing = async (page: Page, hash: string) => {
  await expect
    .poll(
      async () => {
        const shown = await within('picture of the stage', page.evaluate(pictureOf, STAGE))
        return shown === null || !(shown.src?.endsWith(`/constructs/play/bytes/${hash}`) ?? false) ?
            null
          : [shown.width, shown.height]
      },
      { timeout: WAIT_MS, message: `the stage draws the ring of ${hash}` },
    )
    .toEqual([64, 64])
  const shown = await within('picture of the stage', page.evaluate(pictureOf, STAGE))
  for (const [channel, value] of IRON.entries()) {
    expect(Math.abs((shown?.pixel[channel] ?? -999) - value)).toBeLessThanOrEqual(2)
  }
  expect(shown?.pixel[3]).toBe(255)
}

/**
 * A link to the workbench with an input port.
 */
const openWorkbench = async () => {
  const socket = new WebSocket(LINK)
  const opening = webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }]))
  try {
    const link = await within('open of the workbench', opening)
    const port: Port = link.ports.guide
    return {
      port,
      close: () => {
        link.close()
        socket.close()
      },
    }
  } catch (error) {
    socket.close()
    void opening.then(
      (late) => {
        late.close()
      },
      () => undefined,
    )
    throw error
  }
}

const assetHash = (port: Port) =>
  (port.read().product as Model | undefined)?.assets[0]?.components[0]?.fields[BYTES_FIELD]

test('steps 3 and 4: the stage draws the SVG ring, and a rewind gives the PNG ring and its files', async ({ page }) => {
  const ring = (await (
    await within('the seqs of the calls', fetch(`${BASE}/__agent-ring-seqs`, { signal: AbortSignal.timeout(FETCH_MS) }))
  ).json()) as Ring
  expect(ring.svg).not.toBe(ring.png)
  const { port, close } = await openWorkbench()
  try {
    // Step 3: run and pause. The stage draws the SVG ring (call 10).
    await page.goto('/', { timeout: WAIT_MS })
    await expect(control(page, 'Run')).toBeVisible({ timeout: READY_MS })
    await runAndPause(page)
    await expectRing(page, ring.svg)
    expect(assetHash(port)).toBe(ring.svg)

    // Step 4: a rewind to the number before call 10. The restored hash differs from the current one.
    expect(await within('the rewind', port.submit(hubInputs.rewind(ring.s10 - 1)), WAIT_MS)).toMatchObject({ ok: true })
    await until(port, 'the PNG hash in the asset', () => assetHash(port) === ring.png)
    // The rewind also undoes the run, which came after call 10.
    await expect(status(page)).toHaveText('Stopped', { timeout: WAIT_MS })
    await runAndPause(page)
    await expectRing(page, ring.png)
    const assets = resolve(ring.product, 'assets')
    await expect
      .poll(() => existsSync(resolve(assets, 'iron-ring.png')) && !existsSync(resolve(assets, 'iron-ring.svg')), {
        timeout: WAIT_MS,
        message: 'the asset file is iron-ring.png',
      })
      .toBe(true)
    expect(readFileSync(resolve(assets, 'iron-ring.png')).subarray(1, 4).toString()).toBe('PNG')
    await expect
      .poll(
        () => {
          const state = JSON.parse(readFileSync(resolve(ring.product, 'state.json'), 'utf8')) as Model
          return state.assets[0]?.components[0]?.fields[BYTES_FIELD]
        },
        { timeout: WAIT_MS, message: 'the state file holds the PNG hash' },
      )
      .toBe(ring.png)
    expect(ring.s4).toBeLessThan(ring.s10)

    // The run ends: the server keeps no running construct.
    const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
    await within('the stop of play', port.submit(constructInputs.stop('play')), WAIT_MS)
    await until(port, 'play stopped', () => entry()?.status === 'stopped', WAIT_MS)
  } finally {
    close()
  }
})
