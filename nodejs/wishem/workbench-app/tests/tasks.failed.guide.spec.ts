/**
 * Step 7 of "The test guide" of the change 951-task-status: a task that fails keeps the mark `Out of date`.
 * Limits (see `tasks-support.ts`): the sum of the waits is 184 s, with the changes of the tab; the timeout of the test is 300 s.
 */
import {
  expect,
  factWritten,
  generate,
  inspect,
  open,
  setField,
  status,
  QUICK_MS,
  quickExpect,
  TEST_MS,
  test,
} from './tasks-support.js'

test.use({ actionTimeout: QUICK_MS })

test('step 7: a failed task shows its error and keeps out of date', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const { url, missing } = await tasks.startService()
  await tasks.start()
  await open(page)

  await inspect(page, 'Workbench (tools)', 'Generator')
  await setField(page, 'Generator', 'service', url)
  await generate(page)
  await factWritten(tasks.folder)
  await setField(page, 'Generator', 'prompt', 'a frog')
  await expect(status(page)).toHaveText('IdleOut of date')

  await setField(page, 'Generator', 'service', missing)
  await generate(page)
  await expect(status(page)).toHaveText('FailedOut of dateThe service answered 404.')
  await quickExpect(page.getByRole('complementary', { name: 'Run' }).getByText('Paused')).toHaveCount(0)
})
