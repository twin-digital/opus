/**
 * Steps 9 and 10 of "The test guide" of the change 951-task-status: a stop and a step back in the stage.
 * The step back goes back one tick, so the product is paused and one tick passes while the task works.
 * Limits (see `tasks-support.ts`): the sum of the waits is 252 s, with the changes of the tab; the timeout of the test is 300 s.
 */
import type { Page } from '@playwright/test'
import {
  BACK_MS,
  expect,
  inspect,
  open,
  PLAY_MS,
  requestOf,
  setField,
  QUICK_MS,
  quickExpect,
  TEST_MS,
  test,
} from './tasks-support.js'

test.use({ actionTimeout: QUICK_MS })

const REFUSAL = 'The stage takes only custom events and the stop of a task.'

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    area,
    stage: area.getByRole('region', { name: 'Stage' }),
    state: area.getByRole('status', { name: 'Run state' }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    tick: area.getByText(/^Tick \d+$/),
  }
}

test('steps 9 and 10: the stage stops a task, and a step back shows it interrupted', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const { service, url } = await tasks.startService()
  await tasks.start()
  await open(page)
  const { area, stage, state, control, tick } = parts(page)
  const generate = stage.getByRole('button', { name: 'Generate' })

  // Step 9.
  await control('Run').click()
  await expect(generate).toBeVisible({ timeout: PLAY_MS })
  await inspect(page, 'Game', 'Shot')
  await setField(page, 'Shot', 'service', url)
  service.hold()
  const held = requestOf(service)
  await generate.click()
  await held()
  await expect(stage.getByText('working', { exact: true })).toBeVisible()
  await stage.getByRole('button', { name: 'Stop' }).click()
  await expect(stage.getByText('failed', { exact: true })).toBeVisible()
  await quickExpect(stage.getByText('The task was stopped.')).toBeVisible()
  await quickExpect(area.getByText(REFUSAL)).toHaveCount(0)
  service.release()

  // Step 10.
  await control('Pause').click()
  await expect(state).toHaveText('Paused')
  service.hold()
  const sent = requestOf(service)
  await generate.click()
  await sent()
  await expect(stage.getByText('working', { exact: true })).toBeVisible()
  const pausedAt = (await tick.textContent()) ?? ''
  await control('Step').click()
  await expect(tick).not.toHaveText(pausedAt)
  service.release()
  await expect(stage.getByText('idle', { exact: true })).toBeVisible()
  const requests = service.requests().length
  await control('Step back').click()
  await expect(stage.getByText('interrupted', { exact: true })).toBeVisible({ timeout: BACK_MS })
  await quickExpect(stage.getByText('The task was interrupted.')).toBeVisible()
  expect(service.requests()).toHaveLength(requests)
})
