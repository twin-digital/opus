import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
  colorOf,
  COLOR_PATH,
  countOf,
  COUNT_PATH,
  ORIGINAL_COLOR,
  ORIGINAL_COUNT,
  parts,
  RELOAD,
  reloadWith,
  reset,
  versionOf,
  WAIT,
} from './reload-support.js'
import { writeOnce } from './write-script.js'

// Steps 4 and 5 of "The test guide" of the change 844-script-reload.
// Each wait has its own limit (WAIT: 3 seconds, RELOAD: 10 seconds). The timeout of each test is larger than the sum
// of its limits, and the sum of the timeouts of this file is less than 150 seconds.
test.use({ actionTimeout: 3_000, navigationTimeout: 4_000 })

/**
 * The script `Color` throws at each tick.
 */
const THROWING = `import type { Handlers } from './Color.script.gen.js'

export default {
  'time/advance': () => {
    throw new Error('boom')
  },
} satisfies Handlers
`

const FAILED_START = 'The scripts cannot be loaded again: Count.ts: the code file cannot be loaded:'
const FAILED_END = 'The construct runs the earlier code.'
const FAULT = 'The script Color failed at the event time/advance: boom.'

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

// goto 4, run 3, count 3, pause 3, status 3, failed reload 10, end of the line 3, version 3, step 3, count 3,
// line gone 10, version 3, beforeEach 8, afterEach 8: 67 seconds.
test('step 4: a file with an error shows a failed reload, and the construct runs the earlier code', async ({
  page,
}) => {
  test.setTimeout(70_000)
  const original = await readFile(ORIGINAL_COUNT, 'utf8')
  try {
    await page.goto('/')
    const { stage, status, control, line, bar } = parts(page)
    await control('Run').click()
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(3)
    await control('Pause').click()
    await expect(status).toHaveText('Paused', WAIT)
    const before = await countOf(stage)

    await writeOnce(COUNT_PATH, `${original}}\n`)
    await expect(line).toContainText(FAILED_START, RELOAD)
    await expect(line).toContainText(FAILED_END, WAIT)
    await expect(bar).toHaveAttribute('data-scripts-version', '1', WAIT)

    // The construct runs the code of the version 1.
    await control('Step').click()
    await expect.poll(() => countOf(stage), WAIT).toBe(before + 1)

    // The same content as the version 1 gives no new version, and the line goes.
    await writeOnce(COUNT_PATH, original)
    await expect(line).toHaveCount(0, RELOAD)
    expect(await versionOf(page)).toBe(1)
  } finally {
    await writeOnce(COUNT_PATH, original)
  }
})

// goto 4, run 3, count 3, 2 times (version 3, reload 10), line 3 twice, resume 3, line 3, status 3, color 3, count 3,
// beforeEach 8, afterEach 8: 73 seconds.
test('step 5: a script of a fault that the construct loads again runs after Resume', async ({ page }) => {
  test.setTimeout(75_000)
  try {
    await page.goto('/')
    const { stage, status, control, line } = parts(page)
    await control('Run').click()
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(3)

    await reloadWith(page, async () => {
      await writeOnce(COLOR_PATH, THROWING)
    })
    await expect(line).toHaveText(`${FAULT} Correct the script, then press Resume.`, WAIT)
    const held = await countOf(stage)
    expect(held).toBeGreaterThanOrEqual(3)

    await reloadWith(page, async () => {
      await writeOnce(COLOR_PATH, await readFile(ORIGINAL_COLOR, 'utf8'))
    })
    await expect(line).toHaveText(`${FAULT} The construct has the new code. Press Resume to continue.`, WAIT)

    await control('Resume').click()
    await expect(line).toHaveCount(0, WAIT)
    await expect(status).toHaveText('Running', WAIT)
    const colors = new Set<string | undefined>()
    await expect.poll(async () => colors.add(await colorOf(page)).size, WAIT).toBeGreaterThan(1)
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThan(held)
  } finally {
    await writeOnce(COLOR_PATH, await readFile(ORIGINAL_COLOR, 'utf8'))
    await writeOnce(COUNT_PATH, await readFile(ORIGINAL_COUNT, 'utf8'))
  }
})
