// Runs the steps 8 to 11 of the test guide of the change 955-asset-list-field on the server `--asset-list`.
import { expect, test, type Page } from '@playwright/test'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { readLive } from './read-live.js'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const LINK = e2eLink('asset-list')
const ROOT = join(import.meta.dirname, '..')
const OUTPUTS = 'fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a'
const FIRST = 'a_1fffffff-0000-4000-8000-000000000001'
const SECOND = 'a_2fffffff-0000-4000-8000-000000000002'
const THIRD = 'a_3fffffff-0000-4000-8000-000000000003'
const FOURTH = 'a_4fffffff-0000-4000-8000-000000000004'
const IMAGE_TYPE = 'ct_a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const IMAGE_BYTES = 'fld_b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e'
const RING_HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const LONG_LABEL = 'Component type with a very long label'
const LONG_COMPONENT = 'c_4fffffff-0000-4000-8000-000000000004'
const LONG_NAME = 'fld_f6a7b8c9-d0e1-4f2a-8b3c-4d5e6f7a8b9d'
const GENERATOR_COMPONENT = 'c_f6a7b8c9-d0e1-4f2a-9b3c-4d5e6f7a8b9c'
const SOURCE = /^page-[0-9a-f]+-input$/

/**
 * The limit of each wait (4 seconds). The expected time of a wait is about 1 second.
 * The test has 65 waits in sequence (260 seconds). Its limit is 312 seconds (the sum plus 20 percent).
 */
const WAIT = 4_000
test.setTimeout(312_000)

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

/**
 * The `state.json` of the model folder of this run: the newest folder that the server made.
 */
const modelState = () => {
  const folders = readdirSync(ROOT)
    .filter((name) => name.startsWith('.e2e-asset-list-model-'))
    .map((name) => join(ROOT, name))
    .sort((a, b) => statSync(b).birthtimeMs - statSync(a).birthtimeMs)
  return join(folders[0] ?? ROOT, 'state.json')
}

/**
 * The list `outputs` of the `Generator` entity in the `state.json` of the workbench model.
 */
const outputsInFile = async (): Promise<unknown> => {
  const state = JSON.parse(await within('the read of state.json', readLive(modelState()))) as {
    entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
  }
  return state.entities.flatMap((entity) => entity.components).find((component) => component.id === GENERATOR_COMPONENT)
    ?.fields[OUTPUTS]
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
    webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'e2e-asset-list', kind: 'input' }])),
  )
  const port = link.ports['e2e-asset-list']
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

const row = (page: Page) => page.getByRole('group', { name: 'outputs' })
const items = (page: Page) => row(page).locator('[data-item]')
const removeOf = (page: Page, short: string) =>
  row(page).getByRole('button', { name: new RegExp(`^Remove .*${short}$`) })
const addButton = (page: Page) => row(page).getByRole('button', { name: 'Add', exact: true })
const addSelect = (page: Page) => row(page).getByRole('combobox', { name: 'Add to outputs' })
const inputsOf = (client: Client, type: string) => client.applied.filter((input) => input.type === type)

test('steps 8 to 11: a list of assets in the panel of the workbench model', async ({ page }) => {
  const client = await connect()
  try {
    // Step 8: the row shows the type, the items with their images, and the select with the one option.
    await page.goto('/', { timeout: WAIT })
    await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
    await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click({ timeout: WAIT })

    // The assets section shows a new asset of the workbench with its image, with no reload.
    const section = page.locator('section[aria-label="Assets"]')
    const sectionItems = section.locator('li')
    await expect(sectionItems).toHaveCount(3, { timeout: WAIT })
    const added4 = await within(
      'the add of the fourth asset',
      client.port.submit({
        type: 'store/add-asset',
        payload: {
          asset: {
            id: FOURTH,
            enabled: true,
            components: [
              {
                id: 'c_5fffffff-0000-4000-8000-000000000005',
                type: IMAGE_TYPE,
                enabled: true,
                fields: { [IMAGE_BYTES]: RING_HASH },
              },
            ],
          },
        },
      }),
    )
    expect(added4).toMatchObject({ ok: true })
    await expect(sectionItems).toHaveCount(4, { timeout: WAIT })
    const order = client.store().assets.map((asset) => asset.id.slice(0, 10))
    for (const [index, id] of order.entries()) {
      await expect(sectionItems.nth(index)).toContainText(id.slice(0, 10), { timeout: WAIT })
      await expect
        .poll(
          () =>
            sectionItems
              .nth(index)
              .locator('img')
              .evaluate((image: HTMLImageElement) => image.naturalWidth),
          { timeout: WAIT, message: `the thumbnail of item ${String(index)}` },
        )
        .toBeGreaterThan(0)
    }
    expect(order).toHaveLength(4)
    expect(order[3]).toBe(FOURTH.slice(0, 10))
    const removedFourth = await within(
      'the removal of the fourth asset',
      client.port.submit({ type: 'store/remove-asset', payload: { asset: FOURTH } }),
    )
    expect(removedFourth).toMatchObject({ ok: true })
    await expect(sectionItems).toHaveCount(3, { timeout: WAIT })

    await page
      .getByRole('navigation', { name: 'Entities' })
      .getByRole('button', { name: /^Generator/ })
      .click({ timeout: WAIT })
    await expect(page.getByText('asset-list', { exact: true })).toHaveCount(1, { timeout: WAIT })
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
    await expect(items(page).nth(0)).toContainText('a_1fffffff', { timeout: WAIT })
    await expect(items(page).nth(1)).toContainText('a_2fffffff', { timeout: WAIT })
    // The thumbnails show the images: RING is 2 pixels wide, and RING2 is 3 pixels wide.
    await expect
      .poll(
        () =>
          items(page)
            .nth(0)
            .locator('img')
            .evaluate((image: HTMLImageElement) => image.naturalWidth),
        {
          timeout: WAIT,
          message: 'the thumbnail of first shows RING',
        },
      )
      .toBe(2)
    await expect
      .poll(
        () =>
          items(page)
            .nth(1)
            .locator('img')
            .evaluate((image: HTMLImageElement) => image.naturalWidth),
        {
          timeout: WAIT,
          message: 'the thumbnail of second shows RING2',
        },
      )
      .toBe(3)
    await expect(addSelect(page).locator('option')).toHaveText(['third · a_3fffffff'], { timeout: WAIT })
    const uses = (short: string) => section.locator('li', { hasText: short }).locator('[data-asset-uses]')
    await expect(uses('a_1fffffff')).toHaveText('1 use', { timeout: WAIT })
    await expect(uses('a_2fffffff')).toHaveText('1 use', { timeout: WAIT })
    await expect(uses('a_3fffffff')).toHaveText('0 uses', { timeout: WAIT })
    expect(await outputsInFile()).toEqual([FIRST, SECOND])

    // Step 9: Add sends one add-reference, and the focus goes to the Remove of the new item.
    await addButton(page).click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(3, { timeout: WAIT })
    await expect(items(page).nth(2)).toContainText('a_3fffffff', { timeout: WAIT })
    await expect.poll(() => inputsOf(client, 'store/add-reference').length, { timeout: WAIT }).toBe(1)
    const added = inputsOf(client, 'store/add-reference')[0]
    expect(added.payload).toEqual({ component: GENERATOR_COMPONENT, field: OUTPUTS, reference: THIRD })
    expect(added.source).toMatch(SOURCE)
    await expect
      .poll(outputsInFile, { timeout: WAIT, message: 'state.json holds three IDs' })
      .toEqual([FIRST, SECOND, THIRD])
    await expect(addSelect(page)).toBeDisabled({ timeout: WAIT })
    await expect(addButton(page)).toBeDisabled({ timeout: WAIT })
    await expect(removeOf(page, 'a_3fffffff')).toBeFocused({ timeout: WAIT })

    // Step 10: Remove sends one remove-reference. The rewind to the number before it restores the first item.
    await removeOf(page, 'a_1fffffff').click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(2, { timeout: WAIT })
    await expect(items(page).nth(0)).toContainText('a_2fffffff', { timeout: WAIT })
    await expect(items(page).nth(1)).toContainText('a_3fffffff', { timeout: WAIT })
    await expect(removeOf(page, 'a_2fffffff')).toBeFocused({ timeout: WAIT })
    await expect.poll(() => inputsOf(client, 'store/remove-reference').length, { timeout: WAIT }).toBe(1)
    const removed = inputsOf(client, 'store/remove-reference')[0]
    expect(removed.payload).toEqual({ component: GENERATOR_COMPONENT, field: OUTPUTS, reference: FIRST })
    const rewound = await within('the rewind', client.port.submit(hubInputs.rewind(removed.seq - 1)))
    expect(rewound).toMatchObject({ ok: true })
    await expect(items(page)).toHaveCount(3, { timeout: WAIT })
    await expect(items(page).nth(0)).toContainText('a_1fffffff', { timeout: WAIT })
    await expect(items(page).nth(1)).toContainText('a_2fffffff', { timeout: WAIT })
    await expect(items(page).nth(2)).toContainText('a_3fffffff', { timeout: WAIT })
    await expect
      .poll(outputsInFile, { timeout: WAIT, message: 'state.json after the rewind' })
      .toEqual([FIRST, SECOND, THIRD])

    // Step 11: the hub refuses the removal of an asset that the list names, and a narrow page needs no scroll.
    const refused = await within(
      'the refusal',
      client.port.submit({ type: 'store/remove-asset', payload: { asset: THIRD } }),
    )
    expect(refused).toMatchObject({ ok: false })
    expect(client.store().assets.some((asset) => asset.id === THIRD)).toBe(true)
    // The long name of the third asset is on the page before each check of the narrow page.
    const named = await within(
      'the long name',
      client.port.submit({
        type: 'store/set-field',
        payload: { component: LONG_COMPONENT, field: LONG_NAME, value: LONG_LABEL },
      }),
    )
    expect(named).toMatchObject({ ok: true })
    await expect(items(page).nth(2)).toContainText(LONG_LABEL, { timeout: WAIT })
    await within('the viewport', page.setViewportSize({ width: 320, height: 800 }))
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), {
        timeout: WAIT,
        message: 'the page needs no horizontal scroll',
      })
      .toBe(true)
    for (const short of ['a_1fffffff', 'a_2fffffff', 'a_3fffffff']) {
      await expect
        .poll(async () => (await removeOf(page, short).boundingBox({ timeout: WAIT }))?.x, { timeout: WAIT })
        .toBeDefined()
      const box = await removeOf(page, short).boundingBox({ timeout: WAIT })
      expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(320)
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
    }
    // The resize and the polls above are the hold point: the row keeps its three items after the refusal.
    await expect(items(page)).toHaveCount(3, { timeout: WAIT })
    await expect(items(page).nth(2)).toContainText('a_3fffffff', { timeout: WAIT })
    // The long name wraps beside its thumbnail.
    const third = items(page).nth(2)
    const thumbnail = await third.locator('img').boundingBox({ timeout: WAIT })
    const text = await third.getByText(LONG_LABEL).boundingBox({ timeout: WAIT })
    const oneLine = await items(page).nth(0).getByText('first', { exact: true }).boundingBox({ timeout: WAIT })
    expect(text?.x ?? 0).toBeGreaterThanOrEqual((thumbnail?.x ?? 0) + (thumbnail?.width ?? 0))
    expect(text?.height ?? 0).toBeGreaterThan((oneLine?.height ?? Infinity) * 1.5)
  } finally {
    client.close()
  }
})
