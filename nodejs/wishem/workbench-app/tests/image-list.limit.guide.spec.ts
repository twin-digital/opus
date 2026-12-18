// Runs the steps 1 to 4 of the test guide of the change 1354-image-list-limit on the server `--image-list`.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { readLive } from './read-live.js'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const LINK = e2eLink('image-list')
const ROOT = join(import.meta.dirname, '..')
const SNAP = 'c_6fffffff-0000-4000-8000-000000000006'
const IMAGES = 'fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a'
const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'

/**
 * The limit of each wait (10 seconds). The expected time of a wait is about 1 second.
 * The test has 56 waits in sequence. Its limit is 672 seconds (the sum plus 20 percent).
 */
const WAIT = 10_000
test.setTimeout(672_000)

/**
 * Presses Tab from the tool panel until `target` has the focus. The panel is the first stop of the Tab order in it.
 */
const tabTo = async (page: Page, target: Locator) => {
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((node) => node === document.activeElement, undefined, { timeout: WAIT })) {
      return
    }
  }
  throw new Error('Tab did not reach the target in 60 steps.')
}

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
  close: () => void
}

/**
 * Opens a link client and keeps each applied input.
 */
const connect = async (): Promise<Client> => {
  const socket = new WebSocket(LINK)
  const link = await within(
    'the link',
    webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'e2e-image-list-limit', kind: 'input' }])),
  )
  const port = link.ports['e2e-image-list-limit']
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  return {
    port,
    applied,
    close: () => {
      link.close()
    },
  }
}

/**
 * The `state.json` of the model folder of this run: the newest folder that the server made.
 */
const modelState = () => {
  const folders = readdirSync(ROOT)
    .filter((name) => name.startsWith('.e2e-image-list-model-'))
    .map((name) => join(ROOT, name))
    .sort((a, b) => statSync(b).birthtimeMs - statSync(a).birthtimeMs)
  return join(folders[0] ?? ROOT, 'state.json')
}

/**
 * The list `images` of the component `snap` in the `state.json` of the workbench model.
 */
const imagesInFile = async (): Promise<unknown[]> => {
  const state = JSON.parse(await within('the read of state.json', readLive(modelState()))) as {
    entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
  }
  const value = state.entities.flatMap((entity) => entity.components).find((component) => component.id === SNAP)
    ?.fields[IMAGES]
  return value as unknown[]
}

/**
 * Item `k` has `H1` for an odd `k`, `H2` for an even `k`, no candidate, and the notes `{ n: k }`.
 */
const imageItems = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ image: (index + 1) % 2 === 1 ? H1 : H2, notes: { n: index + 1 } }))

const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => String(from + index))
const row = (page: Page) => page.getByRole('list', { name: 'images' })
const items = (page: Page) => row(page).locator('[data-item]')
const snapOf = (page: Page) =>
  page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name: /^Step/ }).first()
const clearOf = (page: Page) => page.getByRole('button', { name: 'Clear images', exact: true })
const showAllOf = (page: Page, count: number) => page.getByRole('button', { name: `Show all ${String(count)} images` })
const lastOf = (page: Page) => page.getByRole('button', { name: 'Show the last 8 images' })
const countText = (page: Page, text: string) => page.getByText(text, { exact: true })

test('steps 1 to 4: a long list of images in the panel of the workbench model', async ({ page }) => {
  const client = await connect()
  // The sequence number before the first input of the test.
  let base: number | undefined
  const send = async (count: number) => {
    const result = await within(
      'the set-field',
      client.port.submit({
        type: 'store/set-field',
        payload: { component: SNAP, field: IMAGES, value: imageItems(count) },
      }),
    )
    if (!result.ok) {
      throw new Error('The set-field is not accepted.')
    }
    base ??= result.seq - 1
    return result.seq
  }
  const rewindTo = async (seq: number) => {
    const result = await within('the rewind', client.port.submit(hubInputs.rewind(seq)))
    expect(result).toMatchObject({ ok: true })
  }
  try {
    // Step 1: the row shows the items 13 to 20, the count text, and the button `Show all 20`.
    const firstSeq = await send(20)
    await page.goto('/', { timeout: WAIT })
    await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
    await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click({ timeout: WAIT })
    await snapOf(page).click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    await expect(items(page).locator('dd')).toHaveText(numbers(13, 20), { timeout: WAIT })
    await expect(row(page)).toHaveAttribute('start', '13', { timeout: WAIT })
    await expect(countText(page, '8 of 20 shown')).toBeVisible({ timeout: WAIT })
    await expect(showAllOf(page, 20)).toHaveAttribute('aria-expanded', 'false', { timeout: WAIT })
    const listId = await row(page).getAttribute('id', { timeout: WAIT })
    await expect(showAllOf(page, 20)).toHaveAttribute('aria-controls', listId ?? '', { timeout: WAIT })
    await expect(row(page)).toHaveAccessibleDescription('8 of 20 shown', { timeout: WAIT })

    // Step 2: the Tab order, Enter shows all items with no input, and a new item keeps the state.
    await page.getByText('image-list', { exact: true }).click({ timeout: WAIT })
    await tabTo(page, showAllOf(page, 20))
    await expect(showAllOf(page, 20)).toBeFocused({ timeout: WAIT })
    await page.keyboard.press('Tab')
    await expect(clearOf(page)).toBeFocused({ timeout: WAIT })
    await page.keyboard.press('Shift+Tab')
    await expect(showAllOf(page, 20)).toBeFocused({ timeout: WAIT })
    await expect(items(page).locator('a, button, input, select, textarea, [tabindex]')).toHaveCount(0, {
      timeout: WAIT,
    })
    const before = client.applied.length
    await page.keyboard.press('Enter')
    await expect(items(page)).toHaveCount(20, { timeout: WAIT })
    await expect(countText(page, '20 of 20 shown')).toBeVisible({ timeout: WAIT })
    await expect(lastOf(page)).toHaveAttribute('aria-expanded', 'true', { timeout: WAIT })
    await expect(lastOf(page)).toBeFocused({ timeout: WAIT })
    await expect(row(page)).toHaveAttribute('start', '1', { timeout: WAIT })
    expect(client.applied).toHaveLength(before)
    await send(21)
    await expect(items(page)).toHaveCount(21, { timeout: WAIT })
    await expect(countText(page, '21 of 21 shown')).toBeVisible({ timeout: WAIT })
    await expect(lastOf(page)).toBeFocused({ timeout: WAIT })

    // Step 3: a rewind to the short list removes the button, and the focus goes to `Clear images`.
    await rewindTo(firstSeq - 1)
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
    await expect(page.getByText(/ of \d+ shown$/)).toHaveCount(0, { timeout: WAIT })
    await expect(page.getByRole('button', { name: /^Show / })).toHaveCount(0, { timeout: WAIT })
    await expect(clearOf(page)).toBeFocused({ timeout: WAIT })
    await expect.poll(imagesInFile, { timeout: WAIT, message: 'state.json holds 2 items' }).toHaveLength(2)

    // Step 4: on a page 320 pixels wide, the button works with the keyboard and goes back.
    const secondSeq = await send(20)
    await within('the viewport', page.setViewportSize({ width: 320, height: 800 }))
    await snapOf(page).click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), {
        timeout: WAIT,
        message: 'the page needs no horizontal scroll',
      })
      .toBe(true)
    for (const target of [showAllOf(page, 20), clearOf(page)]) {
      await expect.poll(async () => (await target.boundingBox({ timeout: WAIT }))?.x, { timeout: WAIT }).toBeDefined()
      const box = await target.boundingBox({ timeout: WAIT })
      expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(320)
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
    }
    await page.getByText('image-list', { exact: true }).click({ timeout: WAIT })
    await tabTo(page, showAllOf(page, 20))
    await expect(showAllOf(page, 20)).toBeFocused({ timeout: WAIT })
    await page.keyboard.press('Enter')
    await expect(items(page)).toHaveCount(20, { timeout: WAIT })
    await page.keyboard.press('Enter')
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    await expect(countText(page, '8 of 20 shown')).toBeVisible({ timeout: WAIT })
    await rewindTo(secondSeq - 1)
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
  } finally {
    try {
      if (base !== undefined) {
        await rewindTo(base)
      }
    } finally {
      client.close()
    }
  }
})
