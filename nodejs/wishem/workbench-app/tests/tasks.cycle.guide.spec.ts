/**
 * Steps 6 to 9 of "The test guide" of the change 1268-task-cycle-views: a rewind with the link client, the secret
 * guard, the chain again, and the cycle. The spec writes the key into the store before the start.
 * Limits (see `tasks-support.ts`): 1 start, 1 page of 2 waits, 12 status waits, 1 line, 1 client run, 1 service, and
 * 1 write of the key are 255 s. The clicks, fills, and immediate checks add at most 90 s, and the changes of the tab
 * add at most 45 s. The timeout is 420 s.
 */
import { FAKE_PNG } from '@thrashplay/wishem-fake-image-service'
import type { Page } from '@playwright/test'
import { expect, G, inspect, open, setField, T, view, QUICK_MS, quickExpect, test, writeKey } from './tasks-support.js'
import { selectTab } from './select-tab.js'

const CYCLE_TEST_MS = 420_000
const KEY = 'fake-key-5f2c'
const G_ROUND = 'fld_c47d1e96-8f02-4a5b-93c8-5b1a7e2f4d09'
const REFUSED = 'The task result holds the value of the secret "fake-image". The result is refused.'
const PATH = `${G} -> ${T} -> ${G}`
const problemsTab = (page: Page) => page.getByRole('tab', { name: /^Problems/ })
const errorCount = async (page: Page) => {
  await quickExpect(problemsTab(page)).toContainText(/\d+ errors?/)
  const count = Number(/(\d+) errors?/.exec((await problemsTab(page).textContent()) ?? '')?.[1])
  if (Number.isNaN(count)) {
    throw new Error('The Problems tab shows no error count.')
  }
  return count
}

test.use({ actionTimeout: QUICK_MS })

test('steps 6 to 9: a rewind, the secret guard, the chain, and the cycle', async ({ page, tasks }) => {
  test.setTimeout(CYCLE_TEST_MS)
  const { service, url } = await tasks.startService(KEY)
  await writeKey(tasks.folder, 'fake-image', KEY)
  const server = await tasks.start('tasks-milestone')
  await open(page, G)
  const generator = view(page, G)
  const trim = view(page, T)
  const status = generator.getByRole('status')
  const generate = generator.getByRole('button', { name: 'Generate' })

  // Step 6: two results, so that the rewind restores values that differ.
  await inspect(page, 'Workbench (tools)', 'Generator')
  await setField(page, 'Generator', 'service', url)
  await generate.click()
  await expect(trim).toContainText('Seen 1')
  await setField(page, 'Generator', 'prompt', 'a slime, blue')
  await expect(status).toHaveText('IdleOut of date')
  await generate.click()
  await expect(trim).toContainText('Seen 2')
  await quickExpect(status).toHaveText('Idle')
  const requests = service.requests().length
  const client = await tasks.rewind(server.linkUrl(), G)
  expect(client).toEqual({
    code: 0,
    lines: [
      expect.stringMatching(/^rewound to \d+ \(input \d+\)$/),
      expect.stringContaining(`"${G_ROUND}":1`),
      'task: {"status":"idle","error":null,"outOfDate":true}',
      expect.stringMatching(/^replayed to \d+ \(input \d+\)$/),
      expect.stringContaining(`"${G_ROUND}":2`),
      'task: {"status":"idle","error":null,"outOfDate":false}',
    ],
  })
  await expect(status).toHaveText('Idle')
  await quickExpect(generator).toContainText('Round 2')

  // Step 7: the secret guard refuses the result.
  await generator.getByRole('button', { name: 'Leak the key' }).click()
  await expect(status).toHaveText(`Failed${REFUSED}`)
  await quickExpect(generator).toContainText('Note: none')
  // Each tab panel, also a hidden one.
  expect(await page.locator('body').textContent()).not.toContain(KEY)

  // Step 8: the chain again.
  await generate.click()
  await expect(trim).toContainText('Seen 3')
  // One request more than before the rewind: the replay of step 6 sent none.
  expect(service.requests()).toHaveLength(requests + 1)
  await quickExpect(trim).toContainText('Round 3')
  await quickExpect(trim).toContainText(`Size ${String(FAKE_PNG.length)}`)
  await expect(generator).toContainText('Target: idle')

  // Step 9: the reference back to `Generator` makes a cycle.
  const errorsBefore = await errorCount(page)
  await inspect(page, 'Workbench (tools)', 'Trim')
  await selectTab(page, 'Game', QUICK_MS)
  const next = page.getByRole('group', { name: 'Trim' }).getByRole('combobox', { name: 'next' })
  await next.selectOption(G)
  await quickExpect(next).toHaveValue(G)
  await selectTab(page, 'Generator', QUICK_MS)
  await generate.click()
  await server.line(
    (line) =>
      line.startsWith('wishem: warning in state.json:') && line.includes('the component references make a cycle:'),
  )
  await expect(status).toHaveText(`IdleCycleA chain of tasks makes a cycle: ${PATH}`)
  await selectTab(page, 'Trim', QUICK_MS)
  const trimStatus = trim.getByRole('status')
  await expect(trimStatus).toContainText(`The write through the reference "next" enters a cycle: ${PATH}.`)
  await quickExpect(trimStatus.getByText('Failed', { exact: true })).toBeVisible()
  await quickExpect(trimStatus.getByText('Cycle', { exact: true })).toBeVisible()
  await expect(generator).toContainText('Target: failed')
  await problemsTab(page).click()
  await expect(
    page.getByRole('tabpanel', { name: /^Problems/ }).getByRole('table', { name: 'Problems' }),
  ).toContainText(
    `The task of the workbench script Trim failed: The write through the reference "next" enters a cycle: ${PATH}.`,
  )
  await expect(problemsTab(page)).toContainText(new RegExp(`(^|\\D)${String(errorsBefore + 1)} errors?`))
  await quickExpect(page.getByRole('complementary', { name: 'Run' }).getByText('Paused')).toHaveCount(0)
  expect(server.lines().join('\n')).not.toContain(KEY)
})
