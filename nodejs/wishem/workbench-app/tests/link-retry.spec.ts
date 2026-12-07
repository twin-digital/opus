import { expect, test } from '@playwright/test'

// The page leaves the first socket of the link with no answer. After the handshake limit (10 s) the page connects
// again, and the panel Settings draws. The limit for the panel is 3 times the expected time of 11 s.
const RETRY_MS = 33_000

test('the page connects the link again when the first handshake stalls', async ({ page }) => {
  let sockets = 0
  await page.routeWebSocket('**/link', (route) => {
    sockets += 1
    if (sockets > 1) {
      route.connectToServer()
    }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible({ timeout: RETRY_MS })
  expect(sockets).toBeGreaterThanOrEqual(2)
})
