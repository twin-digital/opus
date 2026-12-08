import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { countOf, COUNT_PATH, ORIGINAL_COUNT, parts, RELOAD, reloadWith, reset, WAIT } from './reload-support.js'
import { writeOnce } from './write-script.js'

// Steps 2 and 3 of "The test guide" of the change 844-script-reload.
// Each wait has its own limit (WAIT: 3 seconds, RELOAD: 10 seconds). The timeout of each test is larger than the sum
// of its limits, and the sum of the timeouts of this file is less than 150 seconds.
test.use({ actionTimeout: 3_000, navigationTimeout: 4_000 })

/**
 * The text of `Count.ts` that adds `step` at each tick.
 */
const adding = async (step: number) =>
  (await readFile(ORIGINAL_COUNT, 'utf8')).replace('count + 1 }', `count + ${step} }`)

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

// goto 4, run 3, count 3, pause 3, status 3, version 3, reload 10, step 3, count 3, resume 3, growth 3,
// beforeEach 8, afterEach 8: 57 seconds.
test('step 2: a changed script runs in the running construct, and the count does not go back', async ({ page }) => {
  test.setTimeout(60_000)
  try {
    await page.goto('/')
    const { stage, status, control } = parts(page)
    await control('Run').click()
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(5)
    await control('Pause').click()
    await expect(status).toHaveText('Paused', WAIT)
    const before = await countOf(stage)
    expect(before).toBeGreaterThanOrEqual(5)

    await reloadWith(page, async () => {
      await writeOnce(COUNT_PATH, await adding(10))
    })
    await control('Step').click()
    await expect.poll(() => countOf(stage), WAIT).toBe(before + 10)

    // The code of the version 2 adds 10 at each tick: the count is the count of the pause and a multiple of 10.
    await control('Resume').click()
    await expect
      .poll(async () => {
        const count = await countOf(stage)
        return count >= before + 30 ? (count - before) % 10 : -1
      }, WAIT)
      .toBe(0)
  } finally {
    await writeOnce(COUNT_PATH, await readFile(ORIGINAL_COUNT, 'utf8'))
  }
})

// goto 4, run 3, count 3, pause 3, status 3, 2 times (version 3, reload 10, step 3, count 3),
// step back 3, count 3, step 3, count 3, beforeEach 8, afterEach 8: 82 seconds.
test('step 3: a step back and a step run the code of the version at the tick', async ({ page }) => {
  test.setTimeout(84_000)
  try {
    await page.goto('/')
    const { stage, status, control } = parts(page)
    await control('Run').click()
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(3)
    await control('Pause').click()
    await expect(status).toHaveText('Paused', WAIT)
    const before = await countOf(stage)

    await reloadWith(page, async () => {
      await writeOnce(COUNT_PATH, await adding(10))
    })
    await control('Step').click()
    await expect.poll(() => countOf(stage), WAIT).toBe(before + 10)

    await reloadWith(page, async () => {
      await writeOnce(COUNT_PATH, await adding(100))
    })
    // A step back restores the count of the earlier tick, and the next step runs the new code.
    await control('Step back').click()
    await expect.poll(() => countOf(stage), WAIT).toBe(before)
    await control('Step').click()
    await expect.poll(() => countOf(stage), WAIT).toBe(before + 100)
  } finally {
    await writeOnce(COUNT_PATH, await readFile(ORIGINAL_COUNT, 'utf8'))
  }
})
