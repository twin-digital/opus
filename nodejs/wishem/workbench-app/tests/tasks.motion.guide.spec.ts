/**
 * Steps 2 to 7 of "The test guide" of the change 1556-draw-between-ticks: the stage draws a smooth value between two
 * ticks. Each read of the drawn values is one `page.evaluate` with its own frame loop. It starts before the action
 * that it observes.
 * Limits (see `tasks-support.ts`): each read lasts 1 s, with a limit of 5 s; the reads of steps 2, 5, and 6 end early on their condition, so the sum of
 * the waits is about 56 s; the
 * timeout of the test is 300 s.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, inspect, open, QUICK_MS, TEST_MS, test } from './tasks-support.js'

test.use({ actionTimeout: QUICK_MS })

const READ_MS = 1000
const READ_LIMIT_MS = 5000
// Expected: the file watcher applies a hand edit in 1 s. Each wait is at least 3 times its expected time.
const EDIT_EXPECTED_MS = 1000
const SETTLE_MS = 3 * EDIT_EXPECTED_MS
const EDIT_MS = 6 * EDIT_EXPECTED_MS
// The field `x` of `Ball` in the fixture `motion`.
const X_FIELD = 'fld_b597e73c-a192-4313-b72f-39d0b6981cf5'

/**
 * The end condition of a read. `moving`: more values than ticks and one value that is not a multiple of 3. `smooth`:
 * more values than ticks. `see`: the read sees the value, and then reads `thenMs` more.
 */
type Until = 'moving' | 'smooth' | { see: string; thenMs: number }

interface Drawn {
  /**
   * The different values of `data-x`, in the order of the first sight. `null` is no ball.
   */
  values: (string | null)[]
  /**
   * The changes of the tick readout that the read sees. The readout can appear during the read.
   */
  ticks: number
}

/**
 * Reads the drawn values with a frame loop in the page for `ms` (hard limit 5 s). With `until`, the read ends at the
 * first frame where the condition is true. Call it before the action.
 */
const read = (page: Page, ms = READ_MS, until?: Until): Promise<Drawn> =>
  page.evaluate(
    ({ ms, limit, until }) =>
      new Promise<Drawn>((resolve) => {
        const tick = () => /Tick (\d+)/i.exec(document.body.innerText)?.[1] ?? null
        const seen: (string | null)[] = []
        let ticks = 0
        let last = tick()
        let seenAt: number | null = null
        const start = performance.now()
        const done = (elapsed: number) => {
          if (until === 'moving') {
            return ticks > 0 && seen.length > ticks && seen.some((value) => !Number.isInteger(Number(value) / 3))
          }
          if (until === 'smooth') {
            return ticks > 0 && seen.length > ticks
          }
          if (until !== undefined) {
            if (seenAt === null && seen.includes(until.see)) {
              seenAt = elapsed
            }
            return seenAt !== null && elapsed - seenAt >= until.thenMs
          }
          return false
        }
        const frame = () => {
          const value = document.querySelector('[data-ball]')?.getAttribute('data-x') ?? null
          if (!seen.includes(value)) {
            seen.push(value)
          }
          const now = tick()
          if (now !== null && last !== null && now !== last) {
            ticks += 1
          }
          last = now ?? last
          const elapsed = performance.now() - start
          if (elapsed < ms && elapsed < limit && !done(elapsed)) {
            requestAnimationFrame(frame)
          } else {
            resolve({ values: seen, ticks })
          }
        }
        requestAnimationFrame(frame)
      }),
    { ms, limit: READ_LIMIT_MS, until },
  )

const multipleOf3 = (value: string | null) => Number.isInteger(Number(value) / 3)
const tickNumber = (text: string | null) => Number(/\d+/.exec(text ?? '')?.[0])

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    state: area.getByRole('status', { name: 'Run state' }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    tick: area.getByText(/^Tick \d+$/),
    ball: page.locator('[data-ball]'),
  }
}

test('steps 2 to 7: the stage draws a smooth value between two ticks', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  await tasks.start('motion')
  const productFolder = join(tasks.folder, 'product', 'model')
  const definitions = join(productFolder, 'definitions')
  const definitionFile = join(definitions, readdirSync(definitions)[0] ?? '')
  const stateFile = join(productFolder, 'state.json')
  const setSmooth = (smooth: boolean) => {
    const definition = JSON.parse(readFileSync(definitionFile, 'utf8')) as {
      fields: { label: string; smooth?: boolean }[]
    }
    const field = definition.fields.find(({ label }) => label === 'x')
    if (field === undefined) {
      throw new Error('The definition has no field x')
    }
    if (smooth) {
      field.smooth = true
    } else {
      delete field.smooth
    }
    writeFileSync(definitionFile, `${JSON.stringify(definition, null, 2)}\n`)
  }
  // Step 1: the definition of `Ball` has `"smooth": true`.
  expect(readFileSync(definitionFile, 'utf8')).toContain('"smooth": true')

  await open(page)
  await inspect(page, 'Game', 'Ball')
  const { state, control, tick, ball } = parts(page)
  await page.evaluate(() => {
    ;(window as unknown as { mark: number }).mark = 1
  })
  const sameDocument = () => page.evaluate(() => (window as unknown as { mark?: number }).mark === 1)

  // Step 2: more values than ticks, and some are not a multiple of 3.
  const running = read(page, READ_MS, 'moving')
  await control('Run').click()
  const run = await running
  expect(run.ticks).toBeGreaterThan(0)
  expect(run.values.length).toBeGreaterThan(run.ticks)
  expect(run.values.some((value) => !multipleOf3(value))).toBe(true)

  // Step 3: after `Pause`, the stage draws one value (the run's value, a multiple of 3).
  await control('Pause').click()
  await expect(state).toHaveText('Paused')
  await expect.poll(async () => (await read(page, 300)).values.length, { timeout: SETTLE_MS * 3 }).toBe(1)
  const paused = await read(page)
  expect(paused.values).toHaveLength(1)
  expect(paused.ticks).toBe(0)
  const before = Number(paused.values[0])
  expect(multipleOf3(paused.values[0])).toBe(true)

  // Step 4: a step back draws the value before, with no value between the two.
  const back = read(page)
  await control('Step back').click()
  const stepped = await back
  expect(stepped.values).toHaveLength(2)
  expect(stepped.values[0]).toBe(String(before))
  const restored = Number(stepped.values[1])
  expect(Math.abs(restored - before)).toBe(3)

  // Step 5: without the key `smooth`, the stage draws only multiples of 3, with no new start.
  await control('Resume').click()
  await expect(state).toHaveText('Running')
  const tickBefore = await tick.textContent()
  setSmooth(false)
  await expect.poll(async () => (await read(page, 300)).values.every(multipleOf3), { timeout: EDIT_MS }).toBe(true)
  const plain = await read(page)
  expect(plain.values.length).toBeLessThanOrEqual(plain.ticks + 1)
  expect(plain.values.every(multipleOf3)).toBe(true)
  expect(await sameDocument()).toBe(true)
  expect(tickNumber(await tick.textContent())).toBeGreaterThan(tickNumber(tickBefore))
  setSmooth(true)
  await expect
    .poll(async () => (await read(page, 300)).values.some((value) => !multipleOf3(value)), { timeout: EDIT_MS })
    .toBe(true)
  const smooth = await read(page, READ_MS, 'smooth')
  expect(smooth.values.length).toBeGreaterThan(smooth.ticks)
  expect(await sameDocument()).toBe(true)

  // Step 6: a hand edit of `x` while paused draws the edit value, with no value between.
  await control('Pause').click()
  await expect(state).toHaveText('Paused')
  await expect.poll(async () => (await read(page, 300)).values.length, { timeout: SETTLE_MS * 3 }).toBe(1)
  const oldValue = (await read(page)).values[0]
  // Differs from the paused x by construction; both are multiples of 3 in range.
  const editValue = oldValue === '150' ? 60 : 150
  const editText = String(editValue)
  const edit = read(page, SETTLE_MS, { see: editText, thenMs: READ_MS })
  const file = JSON.parse(readFileSync(stateFile, 'utf8')) as {
    entities: { components: { fields: Record<string, number> }[] }[]
  }
  const fields = file.entities[0].components[0].fields
  fields[X_FIELD] = editValue
  writeFileSync(stateFile, `${JSON.stringify(file, null, 2)}\n`)
  const edited = await edit
  expect(edited.values).toEqual([oldValue, editText])
  await expect(ball).toHaveAttribute('data-x', editText, { timeout: EDIT_MS })
  const held = await read(page)
  expect(held.values).toEqual([editText])

  // Step 7: after `Stop` and `Run`, the first picture is the value of the model.
  await control('Resume').click()
  await expect(state).toHaveText('Running')
  // The ball moves away from the edit value (expected 1 s).
  await expect
    .poll(async () => (await ball.getAttribute('data-x')) ?? editText, { timeout: EDIT_MS })
    .not.toBe(editText)
  await control('Stop').click()
  await expect(state).toHaveText('Stopped')
  const again = read(page)
  await control('Run').click()
  const start = await again
  expect(start.values.find((value) => value !== null)).toBe(editText)
})
