// Runs the steps 8 and 9 of the test guide of the change 926-write-through-reference.
// 9 waits (6 s), 5 actions (1 s), and the page load (5 s) are 64 seconds or less. The timeout is 100 seconds.
import { expect, test } from '@playwright/test'
import { hubInputs } from '@thrashplay/wishem-hub'
import {
  ACTION,
  ASSET,
  C_ASSET_SPRITE,
  NOW,
  assetsInFile,
  connect,
  restore,
  runArea,
  selectModel,
  settled,
  type LinkClient,
} from './refs-support.js'

test.use({ actionTimeout: ACTION, navigationTimeout: 5_000 })

const FAULT = `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID ${C_ASSET_SPRITE}.`

let client: LinkClient | undefined

test.afterEach(async () => {
  if (client !== undefined) {
    try {
      await restore(client)
    } finally {
      client.close()
      client = undefined
    }
  }
})

test('does the steps 8 and 9: a product script through a removed target pauses, and a rewind repairs it', async ({
  page,
}) => {
  test.setTimeout(100_000)
  const link = (client = await connect())
  const { status, line, control, area } = runArea(page)

  await page.goto('/')
  await control('Run').click()
  await settled(async () => {
    await expect(status).toHaveText('Running', NOW)
  })

  // Step 8: the removal of the asset pauses `play` with the line of the fault.
  let removed: { ok: boolean; seq?: number } | undefined
  void link.port
    .submit({ type: 'product/remove-asset', payload: { asset: ASSET } })
    .then((result) => (removed = result as { ok: boolean; seq?: number }))
  await settled(async () => {
    expect(removed?.ok).toBe(true)
    await expect(status).toHaveText('Paused', NOW)
    await expect(line).toContainText(
      `${FAULT} Select a different component, or repair the target, then press Resume.`,
      NOW,
    )
  })
  await selectModel(page, 'Product')
  await page.getByRole('button', { name: /^Portrait, Painter/ }).click()
  await settled(async () => {
    const callout = page.getByRole('group', { name: /^Painter/ })
    await expect(callout).toContainText('Script error', NOW)
    await expect(callout).toContainText(FAULT, NOW)
  })

  // Step 9: the rewind before the removal gives the asset back, and Resume continues with no new fault.
  let repaired: unknown
  void link.port.submit(hubInputs.rewind((removed?.seq ?? 1) - 1)).then((result) => (repaired = result))
  await settled(async () => {
    expect(repaired).toMatchObject({ ok: true })
    expect(await assetsInFile()).toBe(1)
    expect(link.product()?.assets).toHaveLength(1)
  })
  const tickOf = async () => Number(/Tick (\d+)/.exec((await area.getByText(/^Tick \d+$/).textContent()) ?? '')?.[1])
  const pausedTick = await tickOf()
  await control('Resume').click()
  await settled(async () => {
    await expect(status).toHaveText('Running', NOW)
    await expect(line).toHaveCount(0, NOW)
  })
  // Painter writes at each tick, so a new fault shows within a few ticks.
  await settled(async () => {
    expect(await tickOf()).toBeGreaterThan(pausedTick + 10)
    await expect(status).toHaveText('Running', NOW)
    await expect(line).toHaveCount(0, NOW)
  })
})
