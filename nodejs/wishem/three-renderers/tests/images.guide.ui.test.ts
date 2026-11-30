import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { test } from 'node:test'
import { chromium, expect } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'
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
  hashOf,
  isPixel,
  makeProduct,
  writeBlob,
  writeProduct,
  writeRings,
} from './images-fixture.ts'

// Steps 9 to 12 of the test guide: the React page draws the image of an asset.
const UNREACHABLE = 'The construct is not reachable. The page tries again.'
const WAIT_MS = 15_000
const TEST_MS = 120_000
const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><style>rect{fill:#0a0}</style>' +
    '<rect width="20" height="20"/><script>window.top.ran=1;alert(1)</script></svg>',
)

const sizeOf = (page: Page) =>
  page.evaluate(() => {
    const image = document.querySelector<HTMLImageElement>('#box img')
    return image === null ? null : [image.naturalWidth, image.naturalHeight]
  })

await test('the React page draws the image of an asset', { timeout: TEST_MS }, async () => {
  const made = makeProduct()
  const svgMade = makeProduct()
  let construct: SampleConstruct | undefined
  let page: ReactPageStart | undefined
  let browser: Browser | undefined
  let link: RemoteLink | undefined
  try {
    writeProduct(made.product, H1, H2)
    writeRings(made.product)
    const svgHash = hashOf(SVG)
    writeProduct(svgMade.product, svgHash)
    writeBlob(svgMade.product, svgHash, SVG)

    construct = await startSampleConstruct({ port: 0, paused: true, modelFolder: made.product })
    const hubPort = Number(new URL(construct.linkUrl).port)
    page = await startReactPage({ port: 0, hubPort, log: () => undefined })

    const endpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
    assert.notEqual(endpoint, undefined, 'WISHEM_BROWSER_WS_ENDPOINT is set. Run the test with "test:ui".')
    browser = await chromium.connect(endpoint as string, { exposeNetwork: '<loopback>' })
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const tab = await context.newPage()
    const dialogs: string[] = []
    tab.on('dialog', (dialog) => {
      dialogs.push(dialog.message())
      void dialog.dismiss()
    })
    await tab.goto(page.pageUrl, { timeout: WAIT_MS })
    const box = tab.locator('#box')
    const status = tab.getByRole('status')
    const size = (expected: number[]) =>
      expect
        .poll(() => sizeOf(tab), { timeout: WAIT_MS, message: `the image is ${expected.join(' by ')}` })
        .toEqual(expected)
    const pixel = (x: number, y: number, color: string) =>
      expect
        .poll(async () => isPixel(await box.screenshot(), x, y, color), {
          timeout: WAIT_MS,
          message: `${color} at ${x}`,
        })
        .toBe(true)

    // Step 9: 2 by 2, in front of the color.
    await expect(status).toHaveText('Connected (link 1).', { timeout: WAIT_MS })
    await size([2, 2])
    await pixel(0, 0, '#c8a028')
    await pixel(2, 0, '#1d4ed8')
    await tab.evaluate(() => {
      ;(window as unknown as { marker: number }).marker = 1
    })
    const marker = () => tab.evaluate(() => (window as unknown as { marker?: number }).marker)

    // Step 10: a new hash gives 3 by 1 with no reload.
    link = await openLink(await webSocketChannel(new WebSocket(construct.linkUrl)), [
      { id: 'e2e-images', kind: 'input' },
    ])
    const send = (value: string) =>
      link?.ports['e2e-images'].submit({
        type: 'store/set-field',
        payload: { component: ASSET_COMPONENT, field: IMAGE_BYTES_FIELD, value },
      })
    assert.equal((await send(H2))?.ok, true, 'the value H2 is applied')
    await size([3, 1])
    await pixel(0, 0, '#2850c8')
    await pixel(3, 0, '#1d4ed8')
    assert.equal(await marker(), 1, 'the page is not reloaded')
    link.close()
    link = undefined

    // Step 11: the construct stops, and the page keeps 3 by 1. It starts again on the same port, and the page shows 2 by 2.
    await construct.close()
    await expect(status).toHaveText(UNREACHABLE, { timeout: WAIT_MS })
    assert.deepEqual(await sizeOf(tab), [3, 1], 'the image stays')
    assert.equal(await marker(), 1, 'the page is not reloaded after the stop')
    construct = await startSampleConstruct({ port: hubPort, paused: true, modelFolder: made.product })
    await expect(status).toHaveText('Connected (link 2).', { timeout: WAIT_MS })
    await size([2, 2])
    await pixel(0, 0, '#c8a028')
    assert.equal(await marker(), 1, 'the page is not reloaded after the start')

    // Step 12: an SVG image with a script has its natural size, and the script does not run.
    await construct.close()
    await expect(status).toHaveText(UNREACHABLE, { timeout: WAIT_MS })
    construct = await startSampleConstruct({ port: hubPort, paused: true, modelFolder: svgMade.product })
    await expect(status).toHaveText('Connected (link 3).', { timeout: WAIT_MS })
    await size([20, 20])
    await pixel(0, 0, '#00aa00')
    assert.deepEqual(dialogs, [], 'the script of the SVG shows no dialog')
    assert.equal(
      await tab.evaluate(() => (window as unknown as { ran?: number }).ran),
      undefined,
      'the script sets nothing',
    )
    assert.equal(await tab.evaluate(() => (window.top as unknown as { ran?: number }).ran), undefined)
  } finally {
    link?.close()
    await browser?.close()
    await page?.close()
    await construct?.close()
    rmSync(made.folder, { recursive: true, force: true })
    rmSync(svgMade.folder, { recursive: true, force: true })
  }
})
