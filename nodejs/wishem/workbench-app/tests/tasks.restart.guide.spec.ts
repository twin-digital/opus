/**
 * Steps 4 to 6 of "The test guide" of the change 951-task-status: the mark `Out of date` after a restart.
 * Limits (see `tasks-support.ts`): the sum of the waits is 254 s, with the changes of the tab; the timeout of the test is 300 s.
 */
import {
  C,
  expect,
  factsOf,
  factWritten,
  generate,
  generator,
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

test('steps 4 to 6: the facts of the last result come back with the workbench', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const { url } = await tasks.startService()
  const first = await tasks.start()
  await open(page)

  await inspect(page, 'Workbench (tools)', 'Generator')
  await setField(page, 'Generator', 'service', url)
  await generate(page)
  await factWritten(tasks.folder)
  await expect(status(page)).toHaveText('Idle')
  const fact = factsOf(tasks.folder)?.[C]

  await setField(page, 'Generator', 'prompt', 'a frog')
  await expect(status(page)).toHaveText('IdleOut of date')

  // The Vite client of an open page reloads it when the next server starts.
  await page.goto('about:blank', { timeout: QUICK_MS })
  await first.stop()
  const second = await tasks.start()
  expect(second.lines().filter((line) => line.includes('tasks.json'))).toEqual([])
  await open(page)
  await expect(status(page)).toHaveText('IdleOut of date')
  // The state of the first run: the fixture has the prompt `a slime`.
  await quickExpect(generator(page).getByText('a frog', { exact: true })).toBeVisible()
  expect(factsOf(tasks.folder)?.[C]).toEqual(fact)
})
