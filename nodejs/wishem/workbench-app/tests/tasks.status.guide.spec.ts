/**
 * Steps 2 to 5 of "The test guide" of the change 951-task-status: the status of a task in a view of the workbench.
 * Limits (see `tasks-support.ts`): the sum of the waits is 307 s, with the changes of
 * the tab; the timeout of the test is 360 s.
 */
import { FAKE_PNG_HASH } from '@thrashplay/wishem-fake-image-service'
import {
  C,
  expect,
  factsOf,
  factWritten,
  generate,
  generator,
  inspect,
  open,
  requestOf,
  setField,
  status,
  QUICK_MS,
  quickExpect,
  test,
} from './tasks-support.js'

const STATUS_TEST_MS = 360_000

test.use({ actionTimeout: QUICK_MS })

test('steps 2 to 5: idle, a stop with the keyboard, a result, and out of date', async ({ page, tasks }) => {
  test.setTimeout(STATUS_TEST_MS)
  const { service, url } = await tasks.startService()
  await tasks.start()

  // Step 2.
  await open(page)
  await expect(status(page)).toHaveText('Idle')
  const stop = generator(page).getByRole('button', { name: 'Stop the task generate' })
  await quickExpect(stop).toHaveCount(0)
  const image = generator(page).getByRole('img', { name: 'image' })
  const before = (await image.getAttribute('src')) ?? ''
  expect(before).toContain('sha256-')

  // Step 3: the service holds its answer, and the stop is sent with the keyboard.
  await inspect(page, 'Workbench (tools)', 'Generator')
  await setField(page, 'Generator', 'service', url)
  service.hold()
  const held = requestOf(service)
  await generate(page)
  await held()
  await expect(status(page)).toHaveText('Working')
  await expect(generator(page)).toContainText('generate · Asking the service')
  await page.keyboard.press('Tab')
  await quickExpect(stop).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(status(page)).toHaveText('FailedThe task was stopped.')
  await quickExpect(generator(page).locator('[data-task-status]')).toBeFocused()
  await quickExpect(image).toHaveAttribute('src', before)
  service.release()

  // Step 4: a result.
  service.hold()
  const sent = requestOf(service)
  await generate(page)
  await sent()
  await expect(status(page)).toHaveText('Working')
  service.release()
  await expect(status(page)).toHaveText('Idle')
  await quickExpect(image).toHaveAttribute('src', new RegExp(FAKE_PNG_HASH))
  await factWritten(tasks.folder)
  expect(Object.keys(factsOf(tasks.folder) ?? {})).toEqual([C])

  // Step 5: the mark follows the value of `prompt`.
  await setField(page, 'Generator', 'prompt', 'a frog')
  await expect(status(page)).toHaveText('IdleOut of date')
  await setField(page, 'Generator', 'prompt', 'a slime')
  await expect(status(page)).toHaveText('Idle')
  await setField(page, 'Generator', 'prompt', 'a frog')
  await expect(status(page)).toHaveText('IdleOut of date')
})
