/**
 * The page of a test opens the server of the same test: the `baseURL` is the address of the server, and the port is
 * not the port of a different test. Limits (see `tasks-support.ts`): the server 45 s (15 s), the page 15 s (3 s). The
 * timeout of the test is 300 s.
 */
import { expect, open, QUICK_MS, TEST_MS, test } from './tasks-support.js'

test.use({ actionTimeout: QUICK_MS })

test('the page and the server of a test use the port of the test', async ({ page, port, tasks }) => {
  test.setTimeout(TEST_MS)
  const server = await tasks.start()
  await open(page)

  expect(tasks.port).toBe(port)
  expect(new URL(server.url).port).toBe(String(port))
  expect(new URL(page.url()).port).toBe(String(port))
})
