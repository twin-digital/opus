import { expect as baseExpect, test, type Page } from '@playwright/test'
import { within } from './bytes-support.js'
import { e2eUrl } from './e2e-urls.js'

/**
 * The keys of the run controls (change `1669-run-keys`): the acceptance criteria 1 to 7 of the issue and the scenarios
 * of the spec `wishem/workbench/run-controls` that a browser shows. The server `--run-keys` runs a scripted adapter and
 * the sample product with the fixture `input-map`. The first test sends the wish that writes the input map, presses
 * Ctrl+P, Ctrl+Shift+P, F10, and Ctrl+F10 at each place of the page, and holds the arrow keys while the stage has the
 * focus. The second test reads the `title` and `aria-keyshortcuts` of each button.
 *
 * Each wait has its own limit of 10 seconds, with 3 times the expected time or more.
 * Time from Run to the status `Running`: 225 to 240 ms (3 runs).
 * Time from the key down of ArrowRight to the first growth of `x`: 114 to 120 ms (3 runs).
 *
 * A quiet window (`steady`) reads a value every 50 ms for `HOLD_MS` (750 ms). This is more than 3 times the 240 ms from
 * a control key to its outcome and more than 3 times the 120 ms to the first growth of `x`, so a late effect shows.
 */
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 10_000
const HOLD_MS = 750
// The first test has 76 waits, the longer one. 73 waits of 10 seconds, 3 quiet windows of 10.75 seconds, and 30 seconds more give 793 seconds.
test.setTimeout(793_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const BASE = e2eUrl('run-keys')
const WISH = 'add the keys of the runner'
const REPLY = 'The runner takes the arrow keys and Space.'

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const ready = (page: Page, name: string) => expect(control(page, name)).not.toHaveAttribute('aria-disabled', 'true')
const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const wishBox = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })
const shown = (page: Page) => stage(page).locator('p', { hasText: /^x / })

const tickOf = async (page: Page) =>
  Number(
    /Tick (\d+)/.exec(
      (await run(page)
        .getByText(/^Tick \d+$/)
        .textContent()) ?? '',
    )?.[1],
  )
const xOf = async (page: Page) => Number(/^x (\S+) ·/.exec(await shown(page).innerText())?.[1])

/**
 * Reads the value every 50 ms for `HOLD_MS` and fails on the first read that is not `value`.
 */
const steady = (label: string, read: () => Promise<number>, value: number) =>
  within(
    label,
    (async () => {
      const end = Date.now() + HOLD_MS
      do {
        const got = await read()
        if (got !== value) {
          throw new Error(`${label}: expected ${String(value)}, read ${String(got)}`)
        }
        // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
        await new Promise((resolve) => setTimeout(resolve, 50))
      } while (Date.now() < end)
    })(),
    HOLD_MS + WAIT_MS,
  )

const keyPress = (page: Page, key: string) => within(`the key press of ${key}`, page.keyboard.press(key), WAIT_MS)
const keyDown = (page: Page, key: string) => within(`the key down of ${key}`, page.keyboard.down(key), WAIT_MS)
const keyUp = (page: Page, key: string) => within(`the key up of ${key}`, page.keyboard.up(key), WAIT_MS)

interface KeyRecord {
  key: string
  ctrl: boolean
  shift: boolean
  prevented: boolean
}

/**
 * Records each key of the page in the bubble phase, with the value of `defaultPrevented` that the page left.
 */
const record = (page: Page) =>
  within(
    'the recorder of the keys',
    page.evaluate(() => {
      const log: KeyRecord[] = []
      ;(globalThis as unknown as { keyLog: KeyRecord[] }).keyLog = log
      window.addEventListener('keydown', (event) => {
        log.push({ key: event.key, ctrl: event.ctrlKey, shift: event.shiftKey, prevented: event.defaultPrevented })
      })
    }),
    WAIT_MS,
  )

const recorded = (page: Page) =>
  within(
    'the read of the key records',
    page.evaluate(() => (globalThis as unknown as { keyLog: KeyRecord[] }).keyLog),
    WAIT_MS,
  )

const leaveFocus = (page: Page) =>
  within(
    'the blur of the focus',
    page.evaluate(() => {
      ;(document.activeElement as HTMLElement | null)?.blur()
    }),
    WAIT_MS,
  )

test.afterEach(async ({ page }) => {
  // The key Ctrl+Shift+P of the test stops the product. This stop is for a test that failed before it.
  const stop = control(page, 'Stop')
  if ((await stop.count()) > 0) {
    await stop.click({ timeout: WAIT_MS }).catch(() => undefined)
  }
})

test('the keys press the run controls at each place of the page', async ({ page }) => {
  await page.goto(`${BASE}/`)
  await record(page)
  let presses = 0
  const ctrlP = async () => {
    presses += 1
    // The control that Ctrl+P presses depends on the status.
    const label = { Stopped: 'Run', Running: 'Pause', Paused: 'Resume' }[(await status(page).textContent()) ?? '']
    expect(label).toBeDefined()
    await ready(page, label ?? 'Run')
    await keyPress(page, 'Control+p')
  }

  // The wish writes the input map, so the stage takes the keys of the game.
  await wishBox(page).fill(WISH)
  await wishBox(page).press('Enter')
  await expect(dock(page)).toContainText(REPLY)
  await leaveFocus(page)

  // AC 1: Ctrl+P runs, pauses, and resumes the product, each time after the status changes.
  await expect(status(page)).toHaveText('Stopped')
  await ctrlP()
  await expect(status(page)).toHaveText('Running')
  await expect(stage(page)).toHaveAttribute('tabindex', '0')
  await ctrlP()
  await expect(status(page)).toHaveText('Paused')
  await ctrlP()
  await expect(status(page)).toHaveText('Running')

  // AC 6: F10 while the product runs does nothing, and the ticks go on.
  await expect.poll(() => tickOf(page)).toBeGreaterThan(0)
  const running = await tickOf(page)
  await keyPress(page, 'F10')
  await expect(control(page, 'Step')).toHaveAttribute('aria-disabled', 'true')
  await expect(status(page)).toHaveText('Running')
  await expect.poll(() => tickOf(page)).toBeGreaterThan(running)

  // AC 2: Ctrl+Shift+P stops the product.
  await ready(page, 'Stop')
  await keyPress(page, 'Control+Shift+P')
  await expect(status(page)).toHaveText('Stopped')
  await expect(control(page, 'Run')).toBeVisible()

  // AC 3: F10 steps one tick, and Ctrl+F10 steps back.
  await ctrlP()
  await expect(status(page)).toHaveText('Running')
  await expect.poll(() => tickOf(page)).toBeGreaterThan(0)
  await ctrlP()
  await expect(status(page)).toHaveText('Paused')
  const paused = await tickOf(page)
  await ready(page, 'Step')
  await keyPress(page, 'F10')
  await expect.poll(() => tickOf(page)).toBe(paused + 1)
  await ready(page, 'Step back')
  await keyPress(page, 'Control+F10')
  await expect.poll(() => tickOf(page)).toBe(paused)

  // AC 4: the stage keeps the focus, and the arrow keys still go to the game after the pause and the resume.
  await stage(page).click()
  await expect(stage(page)).toBeFocused()
  await ctrlP()
  await expect(status(page)).toHaveText('Running')
  await expect(stage(page)).toBeFocused()
  await ctrlP()
  await expect(status(page)).toHaveText('Paused')
  await expect(stage(page)).toBeFocused()
  const before = await shown(page).innerText()
  const x0 = await xOf(page)
  const tick0 = await tickOf(page)
  await keyDown(page, 'ArrowRight')
  await expect(shown(page)).toHaveText(before.replace('move 0,0', 'move 1,0'))
  await steady('x while paused', () => xOf(page), x0)
  await steady('the tick while paused', () => tickOf(page), tick0)
  await keyUp(page, 'ArrowRight')
  await expect(shown(page)).toHaveText(before)
  await ctrlP()
  await expect(status(page)).toHaveText('Running')
  await expect(stage(page)).toBeFocused()
  const startX = await xOf(page)
  await keyDown(page, 'ArrowRight')
  await expect.poll(() => xOf(page)).toBeGreaterThan(startX)
  await keyUp(page, 'ArrowRight')
  await expect(shown(page)).toContainText('move 0,0')

  // Space is no run key: it goes to the game, and the product runs on.
  await keyPress(page, 'Space')
  await expect(shown(page)).toContainText('swings 1')
  await expect(status(page)).toHaveText('Running')

  // A text box: Ctrl+P acts, F10 and Ctrl+Shift+P press no control, and the focus stays.
  await wishBox(page).click()
  await ctrlP()
  await expect(status(page)).toHaveText('Paused')
  await expect(wishBox(page)).toBeFocused()
  const boxTick = await tickOf(page)
  await keyPress(page, 'F10')
  await keyPress(page, 'Control+Shift+P')
  await expect(status(page)).toHaveText('Paused')
  await expect(wishBox(page)).toBeFocused()
  await steady('the tick after F10 in the wish box', () => tickOf(page), boxTick)

  // A free place: Ctrl+Shift+P stops the product.
  await leaveFocus(page)
  await ready(page, 'Stop')
  await keyPress(page, 'Control+Shift+P')
  await expect(status(page)).toHaveText('Stopped')

  // AC 5: the page prevents each Ctrl+P and each run key outside a text box, and keeps F10 in a text box.
  const log = await recorded(page)
  const named = (key: string, ctrl: boolean, shift: boolean) =>
    log.filter((entry) => entry.key.toLowerCase() === key && entry.ctrl === ctrl && entry.shift === shift)
  expect(named('p', true, false).map((entry) => entry.prevented)).toEqual(Array.from({ length: presses }, () => true))
  expect(named('p', true, true).map((entry) => entry.prevented)).toEqual([true, true, true])
  expect(named('f10', false, false).map((entry) => entry.prevented)).toEqual([true, true, false])
  expect(named('f10', true, false).map((entry) => entry.prevented)).toEqual([true])
})

test('each button names its key', async ({ page }) => {
  await page.goto(`${BASE}/`)
  const names = async (name: string, title: string, keys: string) => {
    await expect(control(page, name)).toHaveAttribute('title', title)
    await expect(control(page, name)).toHaveAttribute('aria-keyshortcuts', keys)
  }

  await expect(status(page)).toHaveText('Stopped')
  await names('Run', 'Run (Ctrl+P)', 'Control+P')
  await ready(page, 'Run')
  await keyPress(page, 'Control+p')
  await expect(status(page)).toHaveText('Running')
  await names('Pause', 'Pause (Ctrl+P)', 'Control+P')
  await names('Stop', 'Stop (Ctrl+Shift+P)', 'Control+Shift+P')
  await expect(control(page, 'Step')).toHaveAttribute('aria-disabled', 'true')
  await names('Step', 'Step (F10)', 'F10')
  await names('Step back', 'Step back (Ctrl+F10)', 'Control+F10')
  await ready(page, 'Pause')
  await keyPress(page, 'Control+p')
  await expect(status(page)).toHaveText('Paused')
  await expect(control(page, 'Step')).not.toHaveAttribute('aria-disabled', 'true')
  await names('Resume', 'Resume (Ctrl+P)', 'Control+P')
  await names('Stop', 'Stop (Ctrl+Shift+P)', 'Control+Shift+P')
  await names('Step', 'Step (F10)', 'F10')
  await names('Step back', 'Step back (Ctrl+F10)', 'Control+F10')
  await ready(page, 'Stop')
  await keyPress(page, 'Control+Shift+P')
  await expect(status(page)).toHaveText('Stopped')
})
