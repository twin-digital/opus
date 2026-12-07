// Steps 4 to 6 of "The test guide" of the change 951-task-status: the mark `Out of date` after a restart.
// Limits (see `tasks-support.ts`): the sum of the waits is 210 s; the timeout of the test is 300 s.
import {
  C,
  expect,
  factsOf,
  factWritten,
  generate,
  inspect,
  open,
  setField,
  status,
  STATUS_MS,
  TEST_MS,
  test,
} from './tasks-support.js'

test.use({ actionTimeout: STATUS_MS })

test('steps 4 to 6: the facts of the last result come back with the workbench', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const { url } = await tasks.startService()
  const first = await tasks.start()
  await open(page)

  await inspect(page, 'Workbench', 'Generator')
  await setField(page, 'Generator', 'service', url)
  await generate(page)
  await factWritten(tasks.folder)
  await expect(status(page)).toHaveText('Idle')
  const fact = factsOf(tasks.folder)?.[C]

  await setField(page, 'Generator', 'prompt', 'a frog')
  await expect(status(page)).toHaveText('IdleOut of date')

  await first.stop()
  const second = await tasks.start()
  expect(second.lines().filter((line) => line.includes('tasks.json'))).toEqual([])
  await open(page)
  await expect(status(page)).toHaveText('IdleOut of date')
  expect(factsOf(tasks.folder)?.[C]).toEqual(fact)
})
