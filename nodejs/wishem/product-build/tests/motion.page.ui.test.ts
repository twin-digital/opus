/**
 * Steps 8 and 9 of the test guide of the change 1556-draw-between-ticks: the page of a build draws a smooth value
 * between two ticks, and shows the model value after a restart.
 */
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { addresses, buildFixture, cleanup, extract, start, tempFolder, waitFor, within } from './support.ts'
import type { Proc } from './support.ts'

// Expected: a build 10 s, a start 1 s, a stop under 1 s, a read 1 s. Each limit is at least 3 times that.
const BUILD_MS = 90_000
const WAIT_MS = 10_000
const SHOW_MS = 30_000
const READ_MS = 1000
const READ_LIMIT_MS = 5000
// The limit of the read that ends at the first value of the new start (expected 3.5-8 s with the backoff of the link).
const RESTART_LIMIT_MS = 30_000
const STEP_MS = 50
// The ball is past this value when the test stops the product process.
const FAR = 15
const FIXTURE = join(import.meta.dirname, 'fixtures', 'motion')

let root = ''

test.beforeAll(async () => {
  test.setTimeout(150_000)
  const out = join(await tempFolder(), 'motion')
  const built = await buildFixture(out, FIXTURE, STEP_MS, BUILD_MS)
  expect(built.code, built.stderr.join('\n')).toBe(0)
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  root = join(run, 'motion')
})

test.afterAll(cleanup)

/**
 * Starts run.mjs of the build and waits for its addresses.
 */
const launch = async (...flags: string[]) => {
  const proc = start(process.execPath, ['run.mjs', '--port', '0', ...flags], root)
  const found = await waitFor('the link line', () => addresses(proc.lines), WAIT_MS)
  return { proc, ...found }
}

/**
 * Starts run.mjs again on the port of the first start.
 */
const launchAgain = async (port: string) => {
  const proc = start(process.execPath, ['run.mjs', '--port', port], root)
  await waitFor('the link line', () => addresses(proc.lines), WAIT_MS)
  return proc
}

const stop = async (proc: Proc) => {
  proc.kill('SIGINT')
  expect(await within('the stop', proc.exit, WAIT_MS)).toBe(0)
}

/**
 * The different values of `data-x`, in the order of the first sight. `null` is no ball.
 */
type Values = (string | null)[]

/**
 * Reads the drawn values with a frame loop in the page. It ends after `ms`, or at the first `until` after another
 * value, and at the limit in any case. Call it before the action that it observes.
 */
const read = (page: Page, ms: number, limit: number, until?: string): Promise<Values> =>
  page.evaluate(
    ({ ms, limit, until }) =>
      new Promise<Values>((resolve) => {
        const seen: Values = []
        const begin = performance.now()
        const frame = () => {
          const value = document.querySelector('[data-ball]')?.getAttribute('data-x') ?? null
          if (!seen.includes(value)) {
            seen.push(value)
          }
          const elapsed = performance.now() - begin
          const reached = until !== undefined && value === until && seen.length > 1
          if (!reached && elapsed < limit && (until !== undefined || elapsed < ms)) {
            requestAnimationFrame(frame)
          } else {
            resolve(seen)
          }
        }
        requestAnimationFrame(frame)
      }),
    { ms, limit, until },
  )

const multipleOf3 = (value: string | null) => Number.isInteger(Number(value) / 3)

/**
 * Expects some values that are not a multiple of 3: each tick gives a multiple of 3, and a blend gives the others.
 */
const expectSmooth = (values: Values) => {
  const between = values.filter((value) => value !== null && !multipleOf3(value))
  expect(between.length).toBeGreaterThanOrEqual(3)
}

test('steps 8 and 9: the page draws a smooth value, and shows 0 and Start after a restart', async ({ page }) => {
  test.setTimeout(300_000)
  const first = await launch()
  const port = new URL(first.page).port
  let second: Proc | undefined
  try {
    await page.goto(first.page, { timeout: WAIT_MS })
    const ball = page.locator('[data-ball]')
    await expect(ball).toHaveAttribute('data-x', '0', { timeout: SHOW_MS })
    const start = page.locator('#start')
    await expect(start).toBeVisible({ timeout: SHOW_MS })

    // Step 8: at least 3 values that are not a multiple of 3.
    const running = within('the read', read(page, READ_MS, READ_LIMIT_MS), READ_LIMIT_MS + WAIT_MS)
    await start.click({ timeout: WAIT_MS })
    expectSmooth(await running)

    // Step 9: a restart shows 0 and Start (no-blend at a rewind: unit and Renderer.motion tests only).
    await expect
      .poll(async () => Number(await ball.getAttribute('data-x')), { timeout: WAIT_MS, message: 'the ball moved' })
      .toBeGreaterThan(FAR)
    const restart = read(page, READ_MS, RESTART_LIMIT_MS, '0')
    restart.catch(() => undefined)
    await stop(first.proc)
    const next = await launchAgain(port)
    second = next
    const values = (await within('the read', restart, RESTART_LIMIT_MS + WAIT_MS)).filter((value) => value !== null)
    expect(values.at(-1)).toBe('0')
    const before = values.slice(0, -1).map(Number)
    // The read may see one value before the stop; a value below FAR is a blend toward 0.
    expect(before.length).toBeGreaterThan(0)
    expect(before.every((value) => value > FAR)).toBe(true)
    await expect(start).toBeVisible({ timeout: SHOW_MS })
    await expect(ball).toHaveAttribute('data-x', '0', { timeout: WAIT_MS })

    const again = within('the read', read(page, READ_MS, READ_LIMIT_MS), READ_LIMIT_MS + WAIT_MS)
    await start.click({ timeout: WAIT_MS })
    expectSmooth(await again)
  } finally {
    await stop(first.proc).catch(() => undefined)
    if (second !== undefined) {
      await stop(second).catch(() => undefined)
    }
  }
})
