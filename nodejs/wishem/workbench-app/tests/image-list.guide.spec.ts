// Runs the steps 7 to 9 of the test guide of the change 973-image-list-field on the server `--image-list`.
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const LINK = e2eLink('image-list')
const SNAP = 'c_6fffffff-0000-4000-8000-000000000006'
const IMAGES = 'fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const SECOND = 'a_2fffffff-0000-4000-8000-000000000002'
const SOURCE = /^page-[0-9a-f]+-input$/

/**
 * The limit of each wait (10 seconds). The expected time of a wait is about 1 second.
 * The test has 45 waits in sequence. Its limit is 540 seconds (the sum plus 20 percent).
 */
const WAIT = 10_000
test.setTimeout(540_000)

/**
 * Rejects when `promise` does not settle in `WAIT` ms.
 */
const within = async <T>(name: string, promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout of ${String(WAIT)} ms while waiting for: ${name}`))
        }, WAIT)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

interface Client {
  port: Port
  applied: RecordedInput[]
  store: () => Model
  close: () => void
}

/**
 * Opens a link client and keeps each applied input.
 */
const connect = async (): Promise<Client> => {
  const socket = new WebSocket(LINK)
  const link = await within(
    'the link',
    webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'e2e-image-list', kind: 'input' }])),
  )
  const port = link.ports['e2e-image-list']
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  return {
    port,
    applied,
    store: () => port.read().store as Model,
    close: () => {
      link.close()
    },
  }
}

const row = (page: Page) => page.getByRole('list', { name: 'images' })
const items = (page: Page) => row(page).locator('[data-item]')
/**
 * The first `Step` entity of the list: `snap`.
 */
const snapOf = (page: Page) =>
  page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name: /^Step/ }).first()
const clearOf = (page: Page) => page.getByRole('button', { name: 'Clear images', exact: true })
const inputsOf = (client: Client, type: string) => client.applied.filter((input) => input.type === type)

/**
 * The width of the image of a thumbnail in pixels.
 */
const widthOf = (item: Locator) => item.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)

test('steps 7 to 9: a list of images in the panel of the workbench model', async ({ page }) => {
  const client = await connect()
  try {
    // Step 7: the row shows the type, the two items, and the uses of the assets.
    await page.goto('/', { timeout: WAIT })
    await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
    await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click({ timeout: WAIT })
    await snapOf(page).click({ timeout: WAIT })
    await expect(page.getByText('image-list', { exact: true })).toHaveCount(1, { timeout: WAIT })
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
    const first = items(page).nth(0)
    const second = items(page).nth(1)
    await expect(first).toContainText('first', { timeout: WAIT })
    await expect(first).toContainText('a_1fffffff', { timeout: WAIT })
    await expect(first).toContainText('no notes', { timeout: WAIT })
    await expect(second).toContainText('no candidate', { timeout: WAIT })
    await expect(second.locator('dt')).toHaveText(['changed', 'dropped'], { timeout: WAIT })
    await expect(second.locator('dd')).toHaveText(['12', 'fills 40 %'], { timeout: WAIT })
    // RING (first) is 2 pixels wide, and RING2 (second) is 3 pixels wide.
    await expect.poll(() => widthOf(first), { timeout: WAIT, message: 'the image of the first item' }).toBe(2)
    await expect.poll(() => widthOf(second), { timeout: WAIT, message: 'the image of the second item' }).toBe(3)
    const section = page.locator('section[aria-label="Assets"]')
    const uses = (short: string) => section.locator('li', { hasText: short }).locator('[data-asset-uses]')
    await expect(uses('a_1fffffff')).toHaveText('1 use', { timeout: WAIT })
    await expect(uses('a_2fffffff')).toHaveText('1 use', { timeout: WAIT })

    // Step 8: a set-field of a link client shows with no reload, and a rewind restores the row.
    const before = inputsOf(client, 'store/set-field').length
    const set = await within(
      'the set-field',
      client.port.submit({
        type: 'store/set-field',
        payload: { component: SNAP, field: IMAGES, value: [{ image: H2, candidate: SECOND, notes: {} }] },
      }),
    )
    expect(set).toMatchObject({ ok: true })
    await expect(items(page)).toHaveCount(1, { timeout: WAIT })
    await expect(uses('a_2fffffff')).toHaveText('2 uses', { timeout: WAIT })
    await expect(uses('a_1fffffff')).toHaveText('0 uses', { timeout: WAIT })
    const sent = inputsOf(client, 'store/set-field')
    expect(sent).toHaveLength(before + 1)
    const rewound = await within('the rewind', client.port.submit(hubInputs.rewind((sent.at(-1)?.seq ?? 0) - 1)))
    expect(rewound).toMatchObject({ ok: true })
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
    await expect(uses('a_2fffffff')).toHaveText('1 use', { timeout: WAIT })
    await expect(uses('a_1fffffff')).toHaveText('1 use', { timeout: WAIT })

    // Clear sends one clear-field of the page, and the focus stays on Clear.
    await clearOf(page).click({ timeout: WAIT })
    await expect.poll(() => inputsOf(client, 'store/clear-field').length, { timeout: WAIT }).toBe(1)
    const cleared = inputsOf(client, 'store/clear-field')[0]
    expect(cleared.payload).toEqual({ component: SNAP, field: IMAGES })
    expect(cleared.source).toMatch(SOURCE)
    await expect(page.getByText('no value', { exact: true })).toBeVisible({ timeout: WAIT })
    await expect(items(page)).toHaveCount(0, { timeout: WAIT })
    await expect(clearOf(page)).toBeFocused({ timeout: WAIT })

    // Step 9: after a rewind of the clear, a page 320 pixels wide needs no scroll.
    const restored = await within('the rewind of the clear', client.port.submit(hubInputs.rewind(cleared.seq - 1)))
    expect(restored).toMatchObject({ ok: true })
    await within('the viewport', page.setViewportSize({ width: 320, height: 800 }))
    await snapOf(page).click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), {
        timeout: WAIT,
        message: 'the page needs no horizontal scroll',
      })
      .toBe(true)
    await expect
      .poll(async () => (await clearOf(page).boundingBox({ timeout: WAIT }))?.x, { timeout: WAIT })
      .toBeDefined()
    const box = await clearOf(page).boundingBox({ timeout: WAIT })
    expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(320)
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
    // A click on the type label sets the start of the Tab order. The next stop is Clear, and no item has a stop.
    await page.getByText('image-list', { exact: true }).click({ timeout: WAIT })
    await page.keyboard.press('Tab')
    await expect(clearOf(page)).toBeFocused({ timeout: WAIT })
    await expect(items(page).locator('a, button, input, select, textarea, [tabindex]')).toHaveCount(0, {
      timeout: WAIT,
    })
  } finally {
    client.close()
  }
})
