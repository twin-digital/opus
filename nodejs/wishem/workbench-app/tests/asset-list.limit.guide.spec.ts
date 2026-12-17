// Runs the steps 5 to 7 of the test guide of the change 1354-image-list-limit on the server `--asset-list`.
import { expect, test, type Page } from '@playwright/test'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const LINK = e2eLink('asset-list')
const OUTPUTS = 'fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a'
const GENERATOR_COMPONENT = 'c_f6a7b8c9-d0e1-4f2a-9b3c-4d5e6f7a8b9c'
const IMAGE_TYPE = 'ct_a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const IMAGE_BYTES = 'fld_b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e'
const RING_HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const SOURCE = /^page-[0-9a-f]+-input$/

/**
 * The limit of each wait (4 seconds). The expected time of a wait is about 1 second.
 * The test has 56 waits in sequence. Its limit is 268.8 seconds (the sum plus 20 percent).
 */
const WAIT = 4_000
test.setTimeout(268_800)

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
    webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'e2e-asset-list-limit', kind: 'input' }])),
  )
  const port = link.ports['e2e-asset-list-limit']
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

/**
 * The ID of asset `k` (1 to 20) and the ID of its component.
 */
const assetId = (k: number) =>
  `a_${(0x100 + k).toString(16).padStart(8, '0')}-0000-4000-8000-${k.toString(16).padStart(12, '0')}`
const componentId = (k: number) =>
  `c_${(0x100 + k).toString(16).padStart(8, '0')}-0000-4000-8000-${k.toString(16).padStart(12, '0')}`
const shortOf = (k: number) => assetId(k).slice(0, 10)

const row = (page: Page) => page.getByRole('group', { name: 'outputs' })
const items = (page: Page) => row(page).locator('[data-item]')
const removeOf = (page: Page, short: string) =>
  row(page).getByRole('button', { name: new RegExp(`^Remove .*${short}$`) })
const removes = (page: Page) => row(page).getByRole('button', { name: /^Remove / })
const countText = (page: Page, text: string) => row(page).getByText(text, { exact: true })

test('steps 5 to 7: a long list of assets in the panel of the workbench model', async ({ page }) => {
  const client = await connect()
  // The sequence number before the first input of the test.
  let base: number | undefined
  const submit = async (name: string, input: Parameters<Port['submit']>[0]) => {
    const result = await within(name, client.port.submit(input))
    if (!result.ok) {
      throw new Error(`The input is not accepted: ${name}.`)
    }
    base ??= result.seq - 1
    return result.seq
  }
  try {
    // Step 5: the list control shows the last 8 of 20 assets.
    const generator = () =>
      client
        .store()
        .entities.flatMap((entity) => entity.components)
        .find((component) => component.id === GENERATOR_COMPONENT)
    const startValue = generator()?.fields[OUTPUTS] as string[]
    const startAssets = client.store().assets.length
    const ids = Array.from({ length: 20 }, (_, index) => assetId(index + 1))
    let firstSeq = 0
    for (const [index, id] of ids.entries()) {
      const seq = await submit(`the add of asset ${String(index + 1)}`, {
        type: 'store/add-asset',
        payload: {
          asset: {
            id,
            enabled: true,
            components: [
              {
                id: componentId(index + 1),
                type: IMAGE_TYPE,
                enabled: true,
                fields: { [IMAGE_BYTES]: RING_HASH },
              },
            ],
          },
        },
      })
      firstSeq = index === 0 ? seq : firstSeq
    }
    await submit('the set-field', {
      type: 'store/set-field',
      payload: { component: GENERATOR_COMPONENT, field: OUTPUTS, value: ids },
    })
    await page.goto('/', { timeout: WAIT })
    await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
    await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click({ timeout: WAIT })
    await page
      .getByRole('navigation', { name: 'Entities' })
      .getByRole('button', { name: /^Generator/ })
      .click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    for (const [index, item] of (await items(page).all()).entries()) {
      await expect(item).toContainText(shortOf(index + 13), { timeout: WAIT })
    }
    await expect(countText(page, '8 of 20 shown')).toBeVisible({ timeout: WAIT })
    const showAll = row(page).getByRole('button', { name: 'Show all 20 outputs' })
    await expect(showAll).toHaveAttribute('aria-expanded', 'false', { timeout: WAIT })

    // Step 6: Remove of the first shown item, then `Show all 19`.
    const removedBefore = client.applied.filter((input) => input.type === 'store/remove-reference').length
    await removeOf(page, shortOf(13)).click({ timeout: WAIT })
    await expect(countText(page, '8 of 19 shown')).toBeVisible({ timeout: WAIT })
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    await expect(items(page).nth(0)).toContainText(shortOf(12), { timeout: WAIT })
    await expect(removes(page).nth(1)).toBeFocused({ timeout: WAIT })
    await expect(removeOf(page, shortOf(14))).toBeFocused({ timeout: WAIT })
    const removed = client.applied.filter((input) => input.type === 'store/remove-reference')
    expect(removed).toHaveLength(removedBefore + 1)
    expect(removed.at(-1)?.payload).toEqual({ component: GENERATOR_COMPONENT, field: OUTPUTS, reference: assetId(13) })
    expect(removed.at(-1)?.source).toMatch(SOURCE)
    await row(page).getByRole('button', { name: 'Show all 19 outputs' }).click({ timeout: WAIT })
    await expect(items(page)).toHaveCount(19, { timeout: WAIT })
    await expect(countText(page, '19 of 19 shown')).toBeVisible({ timeout: WAIT })
    await expect(row(page).getByRole('button', { name: 'Show the last 8 outputs' })).toHaveAttribute(
      'aria-expanded',
      'true',
      { timeout: WAIT },
    )

    // Step 7: a rewind to the number before the first add restores the list and the assets.
    const rewound = await within('the rewind', client.port.submit(hubInputs.rewind(firstSeq - 1)))
    expect(rewound).toMatchObject({ ok: true })
    await expect(items(page)).toHaveCount(startValue.length, { timeout: WAIT })
    for (const [index, id] of startValue.entries()) {
      await expect(items(page).nth(index)).toContainText(id.slice(0, 10), { timeout: WAIT })
    }
    await expect(page.getByText(/ of \d+ shown$/)).toHaveCount(0, { timeout: WAIT })
    await expect(page.getByRole('button', { name: /^Show / })).toHaveCount(0, { timeout: WAIT })
    await expect(page.locator('section[aria-label="Assets"]').locator('li')).toHaveCount(startAssets, {
      timeout: WAIT,
    })
  } finally {
    try {
      if (base !== undefined) {
        const restored = await within('the rewind to the start', client.port.submit(hubInputs.rewind(base)))
        expect(restored).toMatchObject({ ok: true })
      }
    } finally {
      client.close()
    }
  }
})
