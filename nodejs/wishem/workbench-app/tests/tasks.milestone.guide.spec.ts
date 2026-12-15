/**
 * Steps 1 to 5 of "The test guide" of the change 1268-task-cycle-views: the key, the chain of two tasks, a stop, a
 * refused request, and a restart. The service holds its answer in steps 2 and 3.
 * Limits (see `tasks-support.ts`): 2 starts, 2 pages of 2 waits, 10 status waits, 2 held requests, 2 facts, 1 stop,
 * and 1 service are 315 s. The clicks, fills, and immediate checks add at most 129 s, and the changes of the tab add at
 * most 90 s. The timeout is 600 s.
 */
import type { Page } from '@playwright/test'
import { FAKE_PNG, FAKE_PNG_HASH } from '@thrashplay/wishem-fake-image-service'
import {
  expect,
  factWritten,
  G,
  inspect,
  open,
  requestOf,
  setField,
  T,
  view,
  QUICK_MS,
  quickExpect,
  test,
} from './tasks-support.js'
import { selectTab } from './select-tab.js'

const MILESTONE_TEST_MS = 600_000
const KEY = 'fake-key-5f2c'

test.use({ actionTimeout: QUICK_MS })

const typePanel = (page: Page) => page.getByRole('region', { name: 'Component type Generator' })
const secretsRow = (page: Page) => typePanel(page).locator('dt', { hasText: 'Secrets' }).locator('..')
const typeHeader = (page: Page) => typePanel(page).getByRole('heading', { name: 'Generator' }).locator('..')

const openTypePanel = async (page: Page) => {
  // The type panel is in the tab `Game`.
  await selectTab(page, 'Game', QUICK_MS)
  await inspect(page, 'Workbench (tools)', 'Generator')
  await page.locator('[data-type-button]').first().click()
}

test('steps 1 to 5: the key, the chain, a stop, a refused request, and a restart', async ({ page, tasks }) => {
  test.setTimeout(MILESTONE_TEST_MS)
  const { service, url, missing } = await tasks.startService(KEY)
  const first = await tasks.start('tasks-milestone')
  await open(page, G)
  const generator = view(page, G)
  const trim = view(page, T)
  const status = generator.getByRole('status')
  const generate = generator.getByRole('button', { name: 'Generate' })
  const paused = page.getByRole('complementary', { name: 'Run' }).getByText('Paused')

  // Step 1: the key goes into the store.
  await openTypePanel(page)
  await expect(typeHeader(page)).toContainText('Needs a key')
  await typePanel(page).getByLabel('Key of fake-image', { exact: true }).fill(KEY)
  await typePanel(page).getByRole('button', { name: 'Save key of fake-image' }).click()
  await expect(secretsRow(page)).toContainText('Stored')
  await quickExpect(typeHeader(page)).not.toContainText('Needs a key')
  await typePanel(page).getByRole('button', { name: 'Back to the product panel' }).click()
  await selectTab(page, 'Generator', QUICK_MS)

  // Step 2: the chain of two tasks.
  await setField(page, 'Generator', 'service', url)
  service.hold()
  const answered = requestOf(service)
  await generate.click()
  await answered()
  await expect(status).toHaveText('Working')
  await quickExpect(generator).toContainText('generate · Asking the service')
  service.release()
  await expect(status).toHaveText('Idle')
  await quickExpect(generator).toContainText('Round 1')
  await quickExpect(generator.locator('img')).toHaveAttribute('src', new RegExp(FAKE_PNG_HASH))
  await expect(trim).toContainText('Seen 1')
  await quickExpect(trim).toContainText('Round 1')
  await quickExpect(trim).toContainText(`Size ${String(FAKE_PNG.length)}`)
  await quickExpect(trim.locator('img')).toHaveAttribute('src', new RegExp(FAKE_PNG_HASH))
  expect(service.requests().map((request) => request.auth)).toEqual(['ok'])
  await factWritten(tasks.folder, G)
  await factWritten(tasks.folder, T)

  // Step 3: a stop while the service holds the request.
  await setField(page, 'Generator', 'service', `${url}?held`)
  service.hold()
  const held = requestOf(service)
  await generate.click()
  await held()
  await generator.getByRole('button', { name: 'Stop the task generate' }).click()
  await expect(status).toHaveText('FailedOut of dateThe task was stopped.')
  await quickExpect(generator).toContainText('Round 1')
  service.release()

  // Step 4: a refused request. The run does not pause.
  await setField(page, 'Generator', 'service', missing)
  await generate.click()
  await expect(status).toHaveText('FailedOut of dateThe service answered 404.')
  await quickExpect(paused).toHaveCount(0)

  // Step 5: a changed prompt and a restart keep the mark and the key.
  await setField(page, 'Generator', 'service', url)
  await setField(page, 'Generator', 'prompt', 'a slime, blue')
  await expect(generator).toContainText('a slime, blue')
  await quickExpect(status).toContainText('Out of date')
  // The Vite client of an open page reloads it when the next server starts.
  await page.goto('about:blank', { timeout: QUICK_MS })
  await first.stop()
  await tasks.start('tasks-milestone')
  await open(page, G)
  await expect(status).toHaveText('IdleOut of date')
  await quickExpect(generator).toContainText('a slime, blue')
  await openTypePanel(page)
  await expect(secretsRow(page)).toContainText('Stored')
  await quickExpect(typeHeader(page)).not.toContainText('Needs a key')
})
