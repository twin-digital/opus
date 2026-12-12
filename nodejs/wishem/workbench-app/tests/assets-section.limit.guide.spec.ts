// Runs the steps 1 to 5 of the test guide of the change 1355-recent-assets on the server `--asset-list`.
import { expect, test, type Page } from '@playwright/test'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const LINK = e2eLink('asset-list')
const IMAGE_TYPE = 'ct_a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const IMAGE_BYTES = 'fld_b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e'
const RING_HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

/**
 * The limit of each wait (4 seconds). The expected time of a wait is about 1 second.
 * The test has 61 waits in sequence. Its limit is 292.8 seconds (the sum plus 20 percent).
 */
const WAIT = 4_000
test.setTimeout(292_800)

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
    webSocketChannel(socket).then((channel) =>
      openTestLink(channel, [{ id: 'e2e-assets-section-limit', kind: 'input' }]),
    ),
  )
  const port = link.ports['e2e-assets-section-limit']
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
 * The ID of the added asset `k` (1 to 21) and the ID of its component.
 */
const assetId = (k: number) =>
  `a_${(0x200 + k).toString(16).padStart(8, '0')}-0000-4000-8000-${k.toString(16).padStart(12, '0')}`
const componentId = (k: number) =>
  `c_${(0x200 + k).toString(16).padStart(8, '0')}-0000-4000-8000-${k.toString(16).padStart(12, '0')}`
const shortOf = (id: string) => id.slice(0, 10)

const section = (page: Page) => page.getByRole('region', { name: 'Assets', exact: true })
const header = (page: Page) => section(page).locator('[data-assets-header]')
const items = (page: Page) => section(page).locator('li')
const shortIds = (page: Page) => section(page).locator('[data-asset-id]')
const countText = (page: Page, text: string) => section(page).getByText(text, { exact: true })
const button = (page: Page, name: string) => section(page).getByRole('button', { name, exact: true })

const selectModel = async (page: Page, name: 'Game' | 'Workbench (tools)') => {
  await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
  await page.getByRole('option', { name, exact: true }).click({ timeout: WAIT })
}

test('steps 1 to 5: a long list of assets in the assets section', async ({ page }) => {
  const client = await connect()
  // The sequence number before the first input of the test.
  let base: number | undefined
  const addAsset = async (k: number) => {
    const result = await within(
      `the add of asset ${String(k)}`,
      client.port.submit({
        type: 'store/add-asset',
        payload: {
          asset: {
            id: assetId(k),
            enabled: true,
            components: [{ id: componentId(k), type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES]: RING_HASH } }],
          },
        },
      }),
    )
    if (!result.ok) {
      throw new Error(`The add of asset ${String(k)} is not accepted.`)
    }
    base ??= result.seq - 1
  }
  try {
    // Step 1: the section shows the last 8 of 23 assets.
    const startIds = client.store().assets.map((asset) => asset.id)
    expect(startIds).toHaveLength(3)
    for (let k = 1; k <= 20; k++) {
      await addAsset(k)
    }
    const added = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, index) => shortOf(assetId(from + index)))
    await page.goto('/', { timeout: WAIT })
    await selectModel(page, 'Workbench (tools)')
    await expect(header(page)).toHaveText('Assets23', { timeout: WAIT })
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    await expect(shortIds(page)).toHaveText(added(13, 20), { timeout: WAIT })
    await expect(countText(page, '8 of 23 shown')).toBeVisible({ timeout: WAIT })
    await expect(button(page, 'Show all 23 assets')).toHaveAttribute('aria-expanded', 'false', { timeout: WAIT })

    // Step 2: `Show all 23` with the keyboard.
    const appliedBefore = client.applied.length
    await button(page, 'Import images').focus({ timeout: WAIT })
    await page.keyboard.press('Tab')
    await expect(button(page, 'Show all 23 assets')).toBeFocused({ timeout: WAIT })
    await page.keyboard.press('Enter')
    await expect(button(page, 'Show the last 8 assets')).toBeFocused({ timeout: WAIT })
    await expect(button(page, 'Show the last 8 assets')).toHaveAttribute('aria-expanded', 'true', { timeout: WAIT })
    await expect(items(page)).toHaveCount(23, { timeout: WAIT })
    await expect(countText(page, '23 of 23 shown')).toBeVisible({ timeout: WAIT })

    // Step 3: a new asset shows last, with no reload.
    await within(
      'the mark of the page',
      page.evaluate(() => {
        document.body.dataset.guide = 'loaded'
      }),
    )
    await addAsset(21)
    await expect(items(page)).toHaveCount(24, { timeout: WAIT })
    await expect(countText(page, '24 of 24 shown')).toBeVisible({ timeout: WAIT })
    await expect(shortIds(page).last()).toHaveText(shortOf(assetId(21)), { timeout: WAIT })
    await expect(page.locator('body')).toHaveAttribute('data-guide', 'loaded', { timeout: WAIT })
    // An input of step 2 would be before the add. The storage sends `asset-files/set` after the add.
    const sent = client.applied.slice(appliedBefore).map((input) => input.type)
    expect(sent.filter((type) => type !== 'asset-files/set' && type !== 'changes/report')).toEqual(['store/add-asset'])

    // Step 4: a change of the select `Model` shows the last 8 again.
    await selectModel(page, 'Game')
    await expect(countText(page, '24 of 24 shown')).toHaveCount(0, { timeout: WAIT })
    await selectModel(page, 'Workbench (tools)')
    await expect(items(page)).toHaveCount(8, { timeout: WAIT })
    await expect(countText(page, '8 of 24 shown')).toBeVisible({ timeout: WAIT })
    await button(page, 'Show all 24 assets').focus({ timeout: WAIT })
    await page.keyboard.press('Enter')
    await expect(countText(page, '24 of 24 shown')).toBeVisible({ timeout: WAIT })
    await expect(button(page, 'Show the last 8 assets')).toBeFocused({ timeout: WAIT })

    // Step 5: a rewind to a short model moves the focus to `Import images`.
    const rewound = await within('the rewind', client.port.submit(hubInputs.rewind(base ?? 0)))
    expect(rewound).toMatchObject({ ok: true })
    await expect(items(page)).toHaveCount(startIds.length, { timeout: WAIT })
    await expect(shortIds(page)).toHaveText(startIds.map(shortOf), { timeout: WAIT })
    await expect(section(page).getByText(/ of \d+ shown$/)).toHaveCount(0, { timeout: WAIT })
    await expect(section(page).getByRole('button', { name: /^Show / })).toHaveCount(0, { timeout: WAIT })
    await expect(button(page, 'Import images')).toBeFocused({ timeout: WAIT })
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
