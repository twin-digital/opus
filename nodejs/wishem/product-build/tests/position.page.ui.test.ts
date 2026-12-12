/**
 * The page of a build places an entity that has a position: each placed box is at its offset from the top left corner
 * of `#root-views`, a script moves the first box, and the later box is on top where the boxes overlap.
 */
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { addresses, buildFixture, cleanup, extract, start, tempFolder, waitFor, within } from './support.ts'

// Expected: a build 10 s, a start 1 s, a stop under 1 s, a move 2 s. Each limit is at least 3 times that.
const BUILD_MS = 180_000
const WAIT_MS = 10_000
const SHOW_MS = 30_000
// The test has 8 waits: link line 10, goto 10, first box 30, Start 30, click 10, cover 10, move 10, stop 10 s.
const TEST_MS = 150_000
const STEP_MS = 100
const TOLERANCE = 1
const FIRST = 'e_313c2cb1-2e9d-44b8-814f-553af8fa1b8c'
const SECOND = 'e_f6c674b0-409b-4fe4-9524-781210f973c1'
const FIXTURE = join(import.meta.dirname, 'fixtures', 'position')

let root = ''

test.beforeAll(async () => {
  test.setTimeout(BUILD_MS + WAIT_MS)
  const out = join(await tempFolder(), 'position')
  const built = await buildFixture(out, FIXTURE, STEP_MS, BUILD_MS)
  expect(built.code, built.stderr.join('\n')).toBe(0)
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  root = join(run, 'position')
})

test.afterAll(cleanup)

interface Offset {
  readonly left: number
  readonly top: number
}

/**
 * The offset of an element from the top left corner of `#root-views`.
 */
const offset = (page: Page, selector: string): Promise<Offset> =>
  page.evaluate((selector) => {
    const origin = document.querySelector('#root-views')?.getBoundingClientRect()
    const box = document.querySelector(selector)?.getBoundingClientRect()
    if (origin === undefined || box === undefined) {
      throw new Error(`No element for ${selector}`)
    }
    return { left: box.left - origin.left, top: box.top - origin.top }
  }, selector)

/**
 * The id of the offset parent of an element. A placed box has `#root-views` as its offset parent.
 */
const offsetParentId = (page: Page, selector: string): Promise<string | undefined> =>
  page.evaluate((selector) => {
    const box = document.querySelector<HTMLElement>(selector)
    if (box === null) {
      throw new Error(`No element for ${selector}`)
    }
    return box.offsetParent?.id
  }, selector)

const expectOffset = (actual: Offset, left: number, top: number) => {
  expect(Math.abs(actual.left - left)).toBeLessThanOrEqual(TOLERANCE)
  expect(Math.abs(actual.top - top)).toBeLessThanOrEqual(TOLERANCE)
}

/**
 * Looks at the point in the middle of the overlap of the two boxes, with one read. Gives the entity of the box that
 * holds the top element there, or `undefined` when the boxes do not overlap.
 */
const topAtOverlap = (page: Page): Promise<string | undefined> =>
  page.evaluate(
    ({ first, second }) => {
      const a = document.querySelector(`[data-wishem-position="${first}"]`)?.getBoundingClientRect()
      const b = document.querySelector(`[data-wishem-position="${second}"]`)?.getBoundingClientRect()
      if (a === undefined || b === undefined) {
        throw new Error('No box')
      }
      const left = Math.max(a.left, b.left)
      const right = Math.min(a.right, b.right)
      const top = Math.max(a.top, b.top)
      const bottom = Math.min(a.bottom, b.bottom)
      if (left >= right || top >= bottom) {
        return undefined
      }
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
      return hit?.closest('[data-wishem-position]')?.getAttribute('data-wishem-position') ?? undefined
    },
    { first: FIRST, second: SECOND },
  )

test('the page places two views, moves the first, and paints the later view on top', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const proc = start(process.execPath, ['run.mjs', '--port', '0'], root)
  try {
    const found = await waitFor('the link line', () => addresses(proc.lines), WAIT_MS)
    await page.goto(found.page, { timeout: WAIT_MS })
    await expect(page.locator(`[data-wishem-position="${FIRST}"]`)).toBeVisible({ timeout: SHOW_MS })
    const startButton = page.locator('#start')
    await expect(startButton).toBeVisible({ timeout: SHOW_MS })

    expect(await offsetParentId(page, `[data-wishem-position="${FIRST}"]`)).toBe('root-views')
    expect(await offsetParentId(page, `[data-wishem-position="${SECOND}"]`)).toBe('root-views')
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#root-views') as Element).position)).toBe(
      'relative',
    )
    expectOffset(await offset(page, `[data-wishem-position="${FIRST}"]`), 200, 120)
    expectOffset(await offset(page, `[data-wishem-position="${SECOND}"]`), 210, 130)
    expectOffset(await offset(page, '[data-coin="3"]'), 0, 0)
    await expect(page.locator('[data-wishem-position] [data-coin="3"]')).toHaveCount(0)

    await startButton.click({ timeout: WAIT_MS })
    await expect(startButton).toBeHidden({ timeout: WAIT_MS })
    await expect
      .poll(async () => (await offset(page, `[data-wishem-position="${FIRST}"]`)).left, {
        timeout: WAIT_MS,
        message: 'the first box moved right',
      })
      .toBeGreaterThan(200 + TOLERANCE)
    expect((await offset(page, `[data-wishem-position="${FIRST}"]`)).top).toBeCloseTo(120, 0)
    expect((await offset(page, `[data-wishem-position="${SECOND}"]`)).left).toBeCloseTo(210, 0)
    expect(await topAtOverlap(page)).toBe(SECOND)
  } finally {
    proc.kill('SIGINT')
    expect(await within('the stop', proc.exit, WAIT_MS)).toBe(0)
  }
})
