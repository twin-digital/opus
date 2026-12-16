import { expect, test } from '@playwright/test'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { startSampleConstruct } from './sample-construct.js'
import { HUB_PORT } from './hub-port.js'

let construct: ProductConstruct | undefined

// The construct starts paused at tick 0.
test.beforeAll(async () => {
  construct = await startSampleConstruct({ port: HUB_PORT, paused: true })
})

test.afterAll(async () => {
  await construct?.close()
})

test('the page draws the ticks of the construct and sends the keys through the link', async ({ page }) => {
  await page.goto('/')
  const canvas = page.locator('canvas[data-ready]')
  await expect(canvas).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Connected (link 1)')

  // The picture of tick 0 is stable when two screenshots give the same bytes.
  await expect
    .poll(async () => Buffer.compare(await canvas.screenshot(), await canvas.screenshot()), { timeout: 5000 })
    .toBe(0)
  await expect(canvas).toHaveScreenshot('tick-0.png')
  const tick0 = await canvas.screenshot()

  // The period key goes through the link to the hub, and the color comes back.
  await page.keyboard.press('.')
  await expect.poll(async () => Buffer.compare(tick0, await canvas.screenshot()), { timeout: 5000 }).not.toBe(0)
  await expect(canvas).toHaveScreenshot('tick-1.png')
  const tick1 = await canvas.screenshot()
  expect(Buffer.compare(tick0, tick1)).not.toBe(0)

  // Three intervals of the clock pass. The time is paused, so the picture stays.
  // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
  await page.waitForTimeout(1500)
  await expect(canvas).toHaveScreenshot('tick-1.png')
  expect(Buffer.compare(tick1, await canvas.screenshot())).toBe(0)

  // The space key runs the time again, and the picture changes.
  await page.keyboard.press('Space')
  await expect.poll(async () => Buffer.compare(tick1, await canvas.screenshot()), { timeout: 5000 }).not.toBe(0)
})
