// Steps 2 to 8 of the test guide of the change 1231: the start control of the page of the extracted build in a browser.
import AxeBuilder from '@axe-core/playwright'
import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { PLAYER_LINE } from '../src/run/product-process.ts'
import {
  addresses,
  buildSample,
  cleanup,
  extract,
  openClient,
  sleep,
  SCRIPTS,
  start,
  tempFolder,
  waitFor,
  within,
} from './support.ts'
import type { Client, Proc } from './support.ts'

// Expected times: a start of run.mjs about 1 s, a tick 0.5 s, a pause after a close under 100 ms, a page picture about 1 s.
// Each wait has its own limit, and the sum of the limits of a test is less than its timeout.
const WAIT_MS = 10_000
const TICK_MS = 5_000
const PAUSE_MS = 5_000
const SHOW_MS = 30_000
const QUIET_MS = 1_500
const BUILD_MS = 90_000

const FAULT_TEXT = 'The game stopped because a script failed. See the terminal of run.mjs.'
const PAUSED_LINE = 'wishem: the time of the product starts paused'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

let root = ''
let faultRoot = ''

const extractBuild = async (out: string, name: string) => {
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  return join(run, name)
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  const out = join(await tempFolder(), 'sample-product')
  const built = await buildSample(out, 'page', BUILD_MS)
  expect(built.code, built.stderr.join('\n')).toBe(0)
  root = await extractBuild(out, 'sample-product')

  // A product whose script Count throws at time/advance.
  const scripts = join(await tempFolder(), 'scripts')
  cpSync(SCRIPTS, scripts, { recursive: true })
  writeFileSync(
    join(scripts, 'Count.ts'),
    "import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': () => {\n    throw new Error('boom')\n  },\n} satisfies Handlers\n",
  )
  const faultOut = join(await tempFolder(), 'fault-product')
  const faultBuilt = await buildSample(faultOut, 'page', BUILD_MS, scripts)
  expect(faultBuilt.code, faultBuilt.stderr.join('\n')).toBe(0)
  faultRoot = await extractBuild(faultOut, 'fault-product')
})

test.afterAll(cleanup)

interface Run {
  proc: Proc
  page: string
  link: string
}

/**
 * Starts run.mjs of a build on a free port and waits for its addresses.
 */
const launch = async (folder: string, ...flags: string[]): Promise<Run> => {
  const proc = start(process.execPath, ['run.mjs', '--port', '0', ...flags], folder)
  const found = await waitFor('the link line', () => addresses(proc.lines), WAIT_MS)
  return { proc, ...found }
}

const stop = async (run: Run) => {
  run.proc.kill('SIGINT')
  expect(await within('the stop', run.proc.exit, WAIT_MS)).toBe(0)
}

const isPause = (event: { type: string; source: string; payload: unknown }) =>
  event.type === 'time/set-running' &&
  event.source === 'product-process' &&
  (event.payload as { running?: boolean } | null)?.running === false

/**
 * The count that a page shows, as a number.
 */
const countOf = async (page: Page) => {
  const text = (await page.getByText(/^Count \d+$/).textContent({ timeout: SHOW_MS })) ?? ''
  return Number(text.replace('Count ', ''))
}

/**
 * Resolves when the page shows a count above `n`.
 */
const countAbove = (page: Page, n: number) =>
  expect.poll(() => countOf(page), { timeout: TICK_MS, message: `the count is above ${String(n)}` }).toBeGreaterThan(n)

/**
 * Expects no new tick for the quiet time. It is a check of a time window.
 */
const expectNoTick = async (client: Client) => {
  const before = client.picture().ticks
  await sleep(QUIET_MS)
  expect(client.picture().ticks).toBe(before)
}

const openClients: Client[] = []
test.afterEach(() => {
  openClients.splice(0).forEach((client) => {
    client.close()
  })
})

const connect = async (run: Run) => {
  const client = await within('the link client', openClient(run.link), WAIT_MS)
  openClients.push(client)
  return client
}

test('the page shows the first picture and the focused Start, and Enter starts the time', async ({ page }) => {
  test.setTimeout(180_000)
  const run = await launch(root)
  try {
    expect(run.proc.lines).toContain(PLAYER_LINE)
    await page.goto(run.page, { timeout: WAIT_MS })
    await expect(page.getByRole('img', { name: 'Color #1d4ed8' })).toBeVisible({ timeout: SHOW_MS })
    await expect(page.getByText('Count 0')).toBeVisible({ timeout: SHOW_MS })
    const button = page.getByRole('button', { name: 'Start' })
    await expect(button).toBeFocused({ timeout: WAIT_MS })
    const outline = await button.evaluate((element) => {
      const style = getComputedStyle(element)
      return { width: parseFloat(style.outlineWidth), style: style.outlineStyle }
    })
    expect(outline.style).not.toBe('none')
    expect(outline.width).toBeGreaterThanOrEqual(2)

    interface Box {
      x: number
      y: number
      width: number
      height: number
    }
    const boxes = await page.evaluate(() => {
      // Views that are narrower than the page.
      document.querySelector<HTMLElement>('#root-views')?.style.setProperty('width', '300px')
      const box = (selector: string) => {
        const { x, y, width, height } = (document.querySelector(selector) as Element).getBoundingClientRect()
        return { x, y, width, height }
      }
      return { start: box('#start'), cover: box('.start-cover'), views: box('#root-views') }
    })
    const { start: startBox, cover: coverBox, views: viewsBox }: Record<'start' | 'cover' | 'views', Box> = boxes
    expect(startBox.x + startBox.width / 2).toBeGreaterThanOrEqual(viewsBox.x)
    expect(startBox.x + startBox.width / 2).toBeLessThanOrEqual(viewsBox.x + viewsBox.width)
    expect(startBox.y + startBox.height / 2).toBeGreaterThanOrEqual(viewsBox.y)
    expect(startBox.y + startBox.height / 2).toBeLessThanOrEqual(viewsBox.y + viewsBox.height)
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(coverBox[key] - viewsBox[key])).toBeLessThanOrEqual(1)
    }

    await page.keyboard.press('Enter')

    await expect(button).toBeHidden({ timeout: WAIT_MS })
    await expect(page.locator('#root-views')).toBeFocused({ timeout: WAIT_MS })
    await countAbove(page, 0)
  } finally {
    await stop(run)
  }
})

test('two pages before Start: Enter in the first removes the cover in the second, and a close keeps the count', async ({
  browser,
}) => {
  test.setTimeout(240_000)
  const run = await launch(root)
  const context = await browser.newContext()
  try {
    const first = await context.newPage()
    const second = await context.newPage()
    for (const page of [first, second]) {
      await page.goto(run.page, { timeout: WAIT_MS })
      await expect(page.getByRole('button', { name: 'Start' })).toBeFocused({ timeout: SHOW_MS })
    }

    await first.keyboard.press('Enter')

    await expect(second.getByRole('button', { name: /Start|Resume/ })).toBeHidden({ timeout: WAIT_MS })
    await countAbove(first, 0)
    await expect.poll(async () => (await countOf(first)) === (await countOf(second)), { timeout: TICK_MS }).toBe(true)
    await first.close()
    const count = await countOf(second)
    await countAbove(second, count)
  } finally {
    await context.close()
    await stop(run)
  }
})

test('a reload pauses the time and shows Resume with the count of the hub, a click resumes, a close pauses', async ({
  page,
}) => {
  test.setTimeout(240_000)
  const run = await launch(root)
  try {
    const client = await connect(run)
    await page.goto(run.page, { timeout: WAIT_MS })
    await page.getByRole('button', { name: 'Start' }).click({ timeout: SHOW_MS })
    await countAbove(page, 1)

    // Step 5: the reload.
    const mark = client.mark()
    await page.reload({ timeout: WAIT_MS })
    await client.applied(isPause, mark, PAUSE_MS)
    const held = client.picture()
    const button = page.getByRole('button', { name: 'Resume' })
    await expect(button).toBeVisible({ timeout: SHOW_MS })
    expect(held.count).toBeGreaterThan(1)
    await expect(page.getByText(`Count ${String(held.count)}`)).toBeVisible({ timeout: SHOW_MS })
    await expectNoTick(client)

    // Step 6: Resume, then the close of the page.
    await button.click({ timeout: WAIT_MS })
    await expect(button).toBeHidden({ timeout: WAIT_MS })
    await countAbove(page, held.count)
    const closed = client.mark()
    await page.close()
    await client.applied(isPause, closed, PAUSE_MS)
    await expectNoTick(client)
  } finally {
    await stop(run)
  }
})

test('a reload where the new link opens first keeps the time running and shows no cover', async ({ browser }) => {
  test.setTimeout(180_000)
  const run = await launch(root)
  const context = await browser.newContext()
  try {
    const client = await connect(run)
    const old = await context.newPage()
    await old.goto(run.page, { timeout: WAIT_MS })
    await old.getByRole('button', { name: 'Start' }).click({ timeout: SHOW_MS })
    await countAbove(old, 1)

    const fresh = await context.newPage()
    await fresh.goto(run.page, { timeout: WAIT_MS })
    await expect(fresh.getByRole('button', { name: /Start|Resume/ })).toHaveCount(0, { timeout: WAIT_MS })
    const count = await countOf(fresh)
    expect(count).toBeGreaterThan(1)
    const mark = client.mark()
    await old.close()

    await countAbove(fresh, count)
    await expect(fresh.getByRole('button', { name: /Start|Resume/ })).toHaveCount(0)
    // A check of a time window: no pause comes after the close.
    await expect(client.applied(isPause, mark, QUIET_MS)).rejects.toThrow()
  } finally {
    await context.close()
    await stop(run)
  }
})

test('--paused prints both lines, shows Start, and a click starts the time', async ({ page }) => {
  test.setTimeout(120_000)
  const run = await launch(root, '--paused')
  try {
    const lines = run.proc.lines
    expect(lines.indexOf(PAUSED_LINE)).toBeGreaterThanOrEqual(0)
    expect(lines.indexOf(PLAYER_LINE)).toBeGreaterThan(lines.indexOf(PAUSED_LINE))
    await page.goto(run.page, { timeout: WAIT_MS })
    const button = page.getByRole('button', { name: 'Start' })
    await expect(button).toBeVisible({ timeout: SHOW_MS })

    await button.click({ timeout: WAIT_MS })

    await expect(button).toBeHidden({ timeout: WAIT_MS })
    await countAbove(page, 0)
  } finally {
    await stop(run)
  }
})

test('a script that throws shows the fault text and no cover', async ({ page }) => {
  test.setTimeout(90_000)
  const run = await launch(faultRoot)
  try {
    await page.goto(run.page, { timeout: WAIT_MS })
    const button = page.getByRole('button', { name: 'Start' })
    await expect(button).toBeVisible({ timeout: SHOW_MS })

    await button.click({ timeout: WAIT_MS })

    await expect(page.locator('#status')).toHaveText(FAULT_TEXT, { timeout: TICK_MS })
    await expect(page.locator('.start-cover')).toHaveCount(0)
  } finally {
    await stop(run)
  }
})

test('a click on the cover outside the button reaches no view and keeps the time paused', async ({ page }) => {
  test.setTimeout(120_000)
  const run = await launch(root)
  try {
    const client = await connect(run)
    await page.goto(run.page, { timeout: WAIT_MS })
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible({ timeout: SHOW_MS })
    await page.evaluate(() => {
      const w = window as unknown as { viewClicks: number }
      w.viewClicks = 0
      document.querySelector('#root-views')?.addEventListener('click', () => {
        w.viewClicks += 1
      })
    })
    await page.evaluate(() => {
      const w = window as unknown as { keysSeen: string[] }
      w.keysSeen = []
      window.addEventListener('keydown', (event) => {
        w.keysSeen.push(event.key)
      })
    })

    await page.locator('.start-cover').click({ position: { x: 4, y: 4 }, timeout: WAIT_MS })

    await page.keyboard.press('ArrowLeft')

    expect(await page.evaluate(() => (window as unknown as { keysSeen: string[] }).keysSeen)).toEqual([])
    await expect(page.getByRole('button', { name: 'Start' })).toBeFocused()
    expect(await page.evaluate(() => (window as unknown as { viewClicks: number }).viewClicks)).toBe(0)
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()
    await expect(page.getByText('Count 0')).toBeVisible()
    await expectNoTick(client)
  } finally {
    await stop(run)
  }
})

for (const scheme of ['light', 'dark'] as const) {
  test(`axe finds no violation on the page with the cover in the ${scheme} scheme`, async ({ page }) => {
    test.setTimeout(120_000)
    const run = await launch(root)
    try {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(run.page, { timeout: WAIT_MS })
      await expect(page.getByRole('button', { name: 'Start' })).toBeVisible({ timeout: SHOW_MS })
      await expect(page.getByText('Count 0')).toBeVisible({ timeout: SHOW_MS })

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()

      expect(results.violations).toEqual([])
    } finally {
      await stop(run)
    }
  })
}

test('the button is in view with its full text at 320 pixels wide', async ({ page }) => {
  test.setTimeout(90_000)
  const run = await launch(root)
  try {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto(run.page, { timeout: WAIT_MS })
    const button = page.getByRole('button', { name: 'Start' })
    await expect(button).toBeVisible({ timeout: SHOW_MS })

    await expect(button).toBeInViewport({ ratio: 1 })
    await expect(button).toHaveText('Start')
    const box = await button.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  } finally {
    await stop(run)
  }
})
