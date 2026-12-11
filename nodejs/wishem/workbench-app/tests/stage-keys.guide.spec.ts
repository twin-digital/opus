import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { within } from './bytes-support.js'
import { e2eUrl } from './e2e-urls.js'

/**
 * The stage with no input map (change `1643-stage-click-keys`): the scenarios of the spec `wishem/workbench/stage`
 * that a browser shows. The server `--stage-keys` runs the sample product with the fixture `input-map` and no input
 * map. Product A is the view `RunnerA.tsx` (a button `Move` that reads the arrow keys, and a button `Jump`). Product B
 * is the view `RunnerB.tsx` (text only). The tests run in serial mode, and the test of product B is the last one.
 *
 * Each wait has its own limit of 10 seconds, with 3 times the expected time or more.
 * The limit stays at 3 times the time for the stage to follow a view file, or more.
 */
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 10_000
// The longest test has about 30 waits. 30 waits of 10 seconds and 30 seconds more give 330 seconds.
test.setTimeout(330_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const BASE = e2eUrl('stage-keys')
const TAB_LIMIT = 8
// The text of `KEYLESS_NOTE` of `src/components/StageFrame.tsx`.
const NOTE = 'No part of the game takes the keys. An input map gives the keys to the game.'
// A place of the frame that is not in the picture: inside the padding of the frame.
const FREE = { x: 6, y: 6 }
const VIEW = 'Runner.tsx'

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const wishBox = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })
const move = (page: Page) => stage(page).getByRole('button', { name: 'Move', exact: true })
const jump = (page: Page) => stage(page).getByRole('button', { name: 'Jump', exact: true })
const shown = (page: Page) => stage(page).locator('p', { hasText: /^x / })

const keyPress = (page: Page, key: string) => within(`the key press of ${key}`, page.keyboard.press(key), WAIT_MS)
const keyDown = (page: Page, key: string) => within(`the key down of ${key}`, page.keyboard.down(key), WAIT_MS)
const keyUp = (page: Page, key: string) => within(`the key up of ${key}`, page.keyboard.up(key), WAIT_MS)

const viewsFolder = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { views: string }
    }
  ).folders.views

/**
 * True while the stage shows the focus look of a text control: the border and the inset line of the maker color.
 */
const looks = (area: Locator) =>
  within(
    'the look of the stage',
    area.evaluate((node) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--maker-text)'
      node.parentElement?.append(probe)
      const maker = getComputedStyle(probe).color
      probe.remove()
      const { borderTopColor, boxShadow } = getComputedStyle(node)
      return borderTopColor === maker && boxShadow.includes(`${maker} 0px 0px 0px 1px inset`)
    }),
    WAIT_MS,
  )

const inside = (area: Locator) =>
  within(
    'the focus in the stage',
    area.evaluate((node) => node.contains(document.activeElement)),
    WAIT_MS,
  )

const start = async (page: Page) => {
  await page.goto('/')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true')
  await control(page, 'Run').click()
  await expect(status(page)).toHaveText('Running')
  await expect(move(page)).toBeVisible()
}

test.afterEach(async ({ page }) => {
  // The stop is for a test that failed while the product runs.
  const stop = control(page, 'Stop')
  if ((await stop.count()) > 0) {
    await stop.click({ timeout: WAIT_MS }).catch(() => undefined)
  }
})

/**
 * Writes a text over the view `Runner.tsx` and restores the text of product A at the end.
 */
const withRunnerView = async (page: Page, change: (view: string) => string, body: () => Promise<void>) => {
  const path = join(await viewsFolder(), VIEW)
  const original = await readFile(path, 'utf8')
  const changed = change(original)
  expect(changed).not.toBe(original)
  await writeFile(path, changed)
  try {
    await body()
  } finally {
    await writeFile(path, original)
    try {
      await expect(move(page)).toBeVisible()
    } catch (error) {
      // A throw here replaces the error of the test.
      console.warn(error)
    }
  }
}

test('a click on a free place of the stage gives the keys to the button of the view', async ({ page }) => {
  await start(page)
  await expect(stage(page)).not.toBeFocused()
  expect(await looks(stage(page))).toBe(false)

  await stage(page).click({ position: FREE })
  await expect(move(page)).toBeFocused()
  expect(await looks(stage(page))).toBe(true)
  await expect(stage(page)).not.toContainText(NOTE)

  // The button reads the key, so the value of the game changes as after a click on the button.
  await keyDown(page, 'ArrowRight')
  await expect(shown(page)).toContainText('move 1,0')
  await keyUp(page, 'ArrowRight')
  await expect(shown(page)).toContainText('move 0,0')
})

test('a click on a button of the view keeps its behavior', async ({ page }) => {
  await start(page)
  await move(page).click()
  await expect(move(page)).toBeFocused()
  await expect(shown(page)).toContainText('swings 1')
  await jump(page).click()
  await expect(jump(page)).toBeFocused()
})

test('a click on a free place gives the focus to the element that had it last, and the look follows the focus', async ({
  page,
}) => {
  await start(page)
  await jump(page).focus()
  await expect(jump(page)).toBeFocused()
  await wishBox(page).click()
  await expect(wishBox(page)).toBeFocused()
  expect(await looks(stage(page))).toBe(false)

  await stage(page).click({ position: FREE })
  await expect(jump(page)).toBeFocused()
  await expect(move(page)).not.toBeFocused()
  expect(await looks(stage(page))).toBe(true)

  await wishBox(page).click()
  await expect(wishBox(page)).toBeFocused()
  expect(await looks(stage(page))).toBe(false)
})

test('Run does not move the focus', async ({ page }) => {
  await page.goto('/')
  await expect(status(page)).toHaveText('Stopped')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true')
  await wishBox(page).click()
  await expect(wishBox(page)).toBeFocused()
  await keyPress(page, 'Control+p')
  await expect(status(page)).toHaveText('Running')
  await expect(move(page)).toBeVisible()
  await expect(wishBox(page)).toBeFocused()
})

test('Tab reaches the button of the view and leaves the stage', async ({ page }) => {
  await start(page)
  await control(page, 'Stop').focus()
  for (
    let press = 0;
    press < TAB_LIMIT && !(await move(page).evaluate((node) => node === document.activeElement));
    press += 1
  ) {
    await keyPress(page, 'Tab')
  }
  await expect(move(page)).toBeFocused()
  await keyPress(page, 'Tab')
  await expect(jump(page)).toBeFocused()
  await keyPress(page, 'Tab')
  expect(await inside(stage(page))).toBe(false)
})

test('a key that the view prevents does not scroll the page or the stage', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 520 })
  await withRunnerView(
    page,
    (view) => view.replace('<div>', '<div style={{ height: 1200 }}>'),
    async () => {
      await start(page)
      await page.evaluate(() => {
        const log: boolean[] = []
        ;(globalThis as unknown as { downs: boolean[] }).downs = log
        window.addEventListener('keydown', (event) => {
          if (event.key === 'ArrowDown') {
            log.push(event.defaultPrevented)
          }
        })
      })
      const overflow = () => stage(page).evaluate((node) => node.scrollHeight - node.clientHeight)
      await expect.poll(overflow).toBeGreaterThan(0)

      await stage(page).evaluate((node) => {
        node.scrollTop = 10
      })
      await stage(page).click({ position: FREE })
      await expect(move(page)).toBeFocused()
      // The page gets its own room to scroll, so the guard does not depend on the layout.
      await page.evaluate(() => {
        const spacer = document.createElement('div')
        spacer.id = 'ac8-spacer'
        spacer.style.cssText = `height:${String(window.innerHeight * 2)}px;width:1px`
        document.body.append(spacer)
      })
      const room = () => page.evaluate(() => (document.scrollingElement?.scrollHeight ?? 0) - window.innerHeight)
      await expect.poll(room).toBeGreaterThan(100)
      // Scroll the page by a known amount outside the click.
      await page.evaluate(() => {
        window.scrollTo(0, 50)
      })
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(50)
      // Read after the click and the scroll: the click can scroll.
      const before = await page.evaluate(() => ({
        page: window.scrollY,
        stage: document.querySelector('[aria-label="Stage"]')?.scrollTop,
      }))
      await keyPress(page, 'ArrowDown')
      // Two frames: a scroll that the key made would have happened.
      await page.evaluate(
        () =>
          new Promise((done) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                done(undefined)
              })
            })
          }),
      )
      const after = await page.evaluate(() => ({
        page: window.scrollY,
        stage: document.querySelector('[aria-label="Stage"]')?.scrollTop,
        downs: (globalThis as unknown as { downs: boolean[] }).downs,
      }))
      expect(after.downs).toEqual([true])
      expect({ page: after.page, stage: after.stage }).toEqual(before)
      await page.evaluate(() => {
        document.getElementById('ac8-spacer')?.remove()
      })
    },
  )
})

test('product B: a click on the stage gives the focus to the frame and shows the note', async ({ page }) => {
  const original = await readFile(join(await viewsFolder(), VIEW), 'utf8')
  const bare = await readFile(join(import.meta.dirname, 'fixtures', 'stage-keys', 'RunnerB.tsx'), 'utf8')
  await withRunnerView(
    page,
    () => bare,
    async () => {
      await page.goto('/')
      await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true')
      await control(page, 'Run').click()
      await expect(status(page)).toHaveText('Running')
      await expect(shown(page)).toBeVisible()
      await expect(move(page)).toHaveCount(0)
      await expect(stage(page)).not.toContainText(NOTE)

      await stage(page).click({ position: FREE })
      await expect(stage(page)).toBeFocused()
      await expect(stage(page)).toContainText(NOTE)
      expect(await looks(stage(page))).toBe(true)

      const builder = new AxeBuilder({ page })
        .include('[aria-label="Stage"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      const axe = await within('the axe scan', builder.analyze(), WAIT_MS)
      expect(axe.violations).toEqual([])
    },
  )
  expect(await readFile(join(await viewsFolder(), VIEW), 'utf8')).toBe(original)
})
