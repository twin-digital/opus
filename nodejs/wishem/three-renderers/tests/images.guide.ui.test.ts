import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { test } from 'node:test'
import { chromium, expect } from '@playwright/test'
import type { Browser, Locator, Page } from '@playwright/test'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD } from '@thrashplay/wishem-sample-product'
import { startReactPage } from '../scripts/react-page.ts'
import type { ReactPageStart } from '../scripts/react-page.ts'
import { startSampleConstruct } from '../src/sample-construct.ts'
import type { SampleConstruct } from '../src/sample-construct.ts'
import {
  ASSET_COMPONENT,
  H1,
  H2,
  RING2,
  bytesOf,
  hashOf,
  isPixel,
  makeProduct,
  writeBlob,
  writeProduct,
  writeRings,
} from './images-fixture.ts'

// Steps 9 to 12 of the test guide: the React page draws the image of an asset.
const UNREACHABLE = 'The construct is not reachable. The page tries again.'
// The expected time of a wait is less than 2 seconds, and of a start or a close less than 3 seconds. Each wait has its own limit.
// A poll counts as 2 limits (the poll and its last call). The setup is 45 seconds, and the cleanup is 18 seconds (a close and settleLate).
// The longest test (steps 9 and 10) has 174 seconds of limits, and the test limit is above that.
const WAIT_MS = 6_000
const START_MS = 9_000
const LATE_MS = 9_000
const TEST_MS = 180_000

const lateCleanups: Promise<unknown>[] = []

/**
 * Rejects when the work does not settle in `ms`.
 * A result that arrives after the limit goes to `onLate`. `settleLate` awaits that cleanup.
 */
const within = async <T>(name: string, ms: number, work: Promise<T>, onLate?: (value: T) => unknown): Promise<T> => {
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
const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><style>rect{fill:#0a0}</style>' +
    '<rect width="20" height="20"/><script>window.top.ran=1;alert(1)</script></svg>',
)

const sizeOf = (page: Page) =>
  within(
    'size of the image',
    WAIT_MS,
    page.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>('#box img')
      return image === null ? null : [image.naturalWidth, image.naturalHeight]
    }),
  )

// Closes each target, even when a close fails. Rejects with the first failure.
const closeAll = async (targets: ({ close: () => Promise<unknown> } | undefined)[]) => {
  const closed = await Promise.allSettled(
    targets.map((target, index) => within(`close ${String(index)}`, START_MS, target?.close() ?? Promise.resolve())),
  )
  const failed = closed.find((result) => result.status === 'rejected')
  if (failed) {
    throw failed.reason as Error
  }
}

interface Stage {
  construct: () => SampleConstruct
  restart: (modelFolder: string) => Promise<void>
  hubPort: number
  tab: Page
  status: Locator
  size: (expected: number[]) => Promise<void>
  pixel: (x: number, y: number, color: string) => Promise<void>
  marker: () => Promise<number | undefined>
  dialogs: string[]
}

// Starts the construct, the React page, and a tab. The tab shows the first link.
const withStage = async (modelFolder: string, body: (stage: Stage) => Promise<void>) => {
  let construct: SampleConstruct | undefined
  let page: ReactPageStart | undefined
  let browser: Browser | undefined
  let failure: unknown
  try {
    construct = await within(
      'start of the construct',
      START_MS,
      startSampleConstruct({ port: 0, paused: true, modelFolder }),
      (late) => late.close(),
    )
    const hubPort = Number(new URL(construct.linkUrl).port)
    page = await within(
      'start of the page',
      START_MS,
      startReactPage({ port: 0, hubPort, log: () => undefined }),
      (late) => late.close(),
    )

    const endpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
    assert.notEqual(endpoint, undefined, 'WISHEM_BROWSER_WS_ENDPOINT is set. Run the test with "test:ui".')
    browser = await chromium.connect(endpoint as string, { exposeNetwork: '<loopback>', timeout: START_MS })
    const context = await within('new context', WAIT_MS, browser.newContext({ viewport: { width: 1280, height: 720 } }))
    const tab = await within('new page', WAIT_MS, context.newPage())
    const dialogs: string[] = []
    tab.on('dialog', (dialog) => {
      dialogs.push(dialog.message())
      void dialog.dismiss()
    })
    await tab.goto(page.pageUrl, { timeout: WAIT_MS })
    const box = tab.locator('#box')
    const status = tab.getByRole('status')
    await body({
      construct: () => construct as SampleConstruct,
      restart: async (folder) => {
        await within('close of the construct', START_MS, construct?.close() ?? Promise.resolve())
        construct = await within(
          'restart of the construct',
          START_MS,
          startSampleConstruct({ port: hubPort, paused: true, modelFolder: folder }),
          (late) => late.close(),
        )
      },
      hubPort,
      tab,
      status,
      dialogs,
      size: (expected) =>
        expect
          .poll(() => sizeOf(tab), { timeout: WAIT_MS, message: `the image is ${expected.join(' by ')}` })
          .toEqual(expected),
      pixel: (x, y, color) =>
        expect
          .poll(async () => isPixel(await box.screenshot({ timeout: WAIT_MS }), x, y, color), {
            timeout: WAIT_MS,
            message: `${color} at ${x}`,
          })
          .toBe(true),
      marker: () =>
        within(
          'marker',
          WAIT_MS,
          tab.evaluate(() => (window as unknown as { marker?: number }).marker),
        ),
    })
  } catch (error) {
    failure = error
  }
  try {
    await closeAll([browser, page, construct])
  } catch (error) {
    failure ??= error
  }
  await settleLate()
  if (failure !== undefined) {
    throw failure as Error
  }
}

const withProduct = async (hashes: [string, string?], body: (product: string) => Promise<void>, svg?: Buffer) => {
  const made = makeProduct()
  try {
    writeProduct(made.product, hashes[0], hashes[1])
    if (svg === undefined) {
      writeRings(made.product)
    } else {
      writeBlob(made.product, hashes[0], svg)
    }
    await body(made.product)
  } finally {
    rmSync(made.folder, { recursive: true, force: true })
  }
}

const setMarker = (tab: Page) =>
  within(
    'set of the marker',
    WAIT_MS,
    tab.evaluate(() => {
      ;(window as unknown as { marker: number }).marker = 1
    }),
  )

// The value `ran` of the window of the page, or of its top window.
const ranOf = (tab: Page, where: 'page' | 'top') =>
  within(
    `ran of the ${where}`,
    WAIT_MS,
    tab.evaluate((name) => ((name === 'top' ? window.top : window) as unknown as { ran?: number } | null)?.ran, where),
  )

// Submits the hash of the image as an input of its own link.
const applyHash = async (linkUrl: string, hash: string) => {
  let link: RemoteLink | undefined
  const socket = new WebSocket(linkUrl)
  try {
    const opened = await within(
      'open of the link',
      WAIT_MS,
      webSocketChannel(socket).then((channel) => openLink(channel, [{ id: 'e2e-images', kind: 'input' }])),
      (late) => {
        late.close()
      },
    )
    link = opened
    const result = await within(
      'submit of the hash',
      WAIT_MS,
      opened.ports['e2e-images'].submit({
        type: 'store/set-field',
        payload: { component: ASSET_COMPONENT, field: IMAGE_BYTES_FIELD, value: hash },
      }),
    )
    assert.equal(result.ok, true, `the value ${hash} is applied`)
  } finally {
    link?.close()
    socket.close()
    await settleLate()
  }
}

await test(
  'step 9 and 10: the page draws the image, and a new hash draws a new one',
  { timeout: TEST_MS },
  async () => {
    await withProduct([H1, H2], (product) =>
      withStage(product, async ({ construct, tab, status, size, pixel, marker }) => {
        await expect(status).toHaveText('Connected (link 1).', { timeout: WAIT_MS })
        await size([2, 2])
        await pixel(0, 0, '#c8a028')
        await pixel(2, 0, '#1d4ed8')
        await setMarker(tab)
        await applyHash(construct().linkUrl, H2)
        await size([3, 1])
        await pixel(0, 0, '#2850c8')
        await pixel(3, 0, '#1d4ed8')
        assert.equal(await marker(), 1, 'the page is not reloaded')
      }),
    )
  },
)

await test('step 11, stop: the page keeps the image when the construct stops', { timeout: TEST_MS }, async () => {
  await withProduct([H1, H2], (product) =>
    withStage(product, async ({ construct, tab, status, size, marker }) => {
      await expect(status).toHaveText('Connected (link 1).', { timeout: WAIT_MS })
      await size([2, 2])
      await setMarker(tab)
      await applyHash(construct().linkUrl, H2)
      await size([3, 1])
      await within('close of the construct', START_MS, construct().close())
      await expect(status).toHaveText(UNREACHABLE, { timeout: WAIT_MS })
      assert.deepEqual(await sizeOf(tab), [3, 1], 'the image stays')
      assert.equal(await marker(), 1, 'the page is not reloaded after the stop')
    }),
  )
})

await test('step 11, start: the page draws the image after a new start', { timeout: TEST_MS }, async () => {
  await withProduct([H1, H2], (product) =>
    withStage(product, async ({ construct, restart, tab, status, size, pixel, marker }) => {
      await expect(status).toHaveText('Connected (link 1).', { timeout: WAIT_MS })
      await size([2, 2])
      await setMarker(tab)
      await within('close of the construct', START_MS, construct().close())
      await expect(status).toHaveText(UNREACHABLE, { timeout: WAIT_MS })
      // The second product has the value H2: the new state differs from the state before the stop.
      await withProduct(
        [H2],
        async (second) => {
          await restart(second)
          await expect(status).toHaveText('Connected (link 2).', { timeout: WAIT_MS })
          await size([3, 1])
          await pixel(0, 0, '#2850c8')
          assert.equal(await marker(), 1, 'the page is not reloaded after the start')
        },
        bytesOf(RING2),
      )
    }),
  )
})

await test(
  'step 12: an SVG image with a script has its natural size, and the script does not run',
  { timeout: TEST_MS },
  async () => {
    const svgHash = hashOf(SVG)
    await withProduct(
      [svgHash],
      (product) =>
        withStage(product, async ({ tab, status, size, pixel, dialogs }) => {
          await expect(status).toHaveText('Connected (link 1).', { timeout: WAIT_MS })
          await size([20, 20])
          await pixel(0, 0, '#00aa00')
          assert.deepEqual(dialogs, [], 'the script of the SVG shows no dialog')
          assert.equal(await ranOf(tab, 'page'), undefined, 'the script sets nothing')
          assert.equal(await ranOf(tab, 'top'), undefined)
        }),
      SVG,
    )
  },
)
