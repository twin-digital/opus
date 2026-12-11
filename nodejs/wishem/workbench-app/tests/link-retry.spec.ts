import { expect, test } from '@playwright/test'

// The page leaves the first socket of the link with no answer. The fake clock of Playwright moves the handshake limit
// (10 s) of the page in steps of 1 s, so the page connects again and the panel Settings draws.
// Expected: 3 s. The real time limit is 10 s, 3 times the expected time.
const RETRY_MS = 10_000
const STEP_MS = 1000

test('the page connects the link again when the first handshake stalls', async ({ page }) => {
  let sockets = 0
  await page.clock.install()
  await page.routeWebSocket('**/link', (route) => {
    sockets += 1
    if (sockets > 1) {
      route.connectToServer()
    }
  })
  await page.goto('/')
  const heading = page.getByRole('heading', { name: 'Settings', level: 2 })
  await expect
    .poll(
      async () => {
        await page.clock.runFor(STEP_MS)
        return sockets >= 2 && (await heading.isVisible())
      },
      { timeout: RETRY_MS },
    )
    .toBe(true)
  await expect(heading).toBeVisible()
  expect(sockets).toBeGreaterThanOrEqual(2)
})
