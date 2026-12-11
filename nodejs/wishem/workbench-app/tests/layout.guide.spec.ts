// Steps 2, 3, and 4 of the layout guide of 1658-panel-sizes on the server `--stage-fit`; the longest test takes about 15 s.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

test.setTimeout(120_000)
const WAIT_MS = 20_000
const READY_MS = 40_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS, viewport: { width: 1440, height: 900 } })

const BASE = e2eUrl('stage-fit')
const LAYOUT_KEY = 'wishem.workbench.layout'
const STEP = 16
const PANEL_MIN = 320
const MAIN_RESERVE = 360
const VIEW = { width: 1280, height: 720 }

const dockFrame = (page: Page) => page.getByRole('tablist', { name: 'Dock' }).locator('xpath=../../..')
const dockButton = (page: Page, name: 'Fold dock' | 'Open dock') => page.getByRole('button', { name, exact: true })
const dockTab = (page: Page, name: 'Wishes' | 'Problems') => page.getByRole('tab', { name: new RegExp(`^${name}`) })
const wish = (page: Page) => page.getByRole('textbox', { name: 'Wish' })
const main = (page: Page) => page.getByRole('main')
const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const left = (page: Page) => page.locator('[data-column=left]')
const handle = (page: Page, name: 'Panel width' | 'Dock height') => page.getByRole('separator', { name })
const larger = (page: Page) => page.getByRole('button', { name: 'Larger stage', exact: true })
const entityButton = (page: Page) => page.getByRole('button', { name: /Counter, Color/ })
const inspector = (page: Page) => main(page).locator('section[aria-label]:not([data-assets]):has(> div > div > h2)')

const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox()
  if (box === null) {
    throw new Error('The element has no box.')
  }
  return box
}

const valueOf = async (separator: Locator) => Number(await separator.getAttribute('aria-valuenow'))

const folderOfViews = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { views: string }
    }
  ).folders.views

const clearLayout = (page: Page) =>
  page.evaluate((key) => {
    localStorage.removeItem(key)
  }, LAYOUT_KEY)

/**
 * Opens the page with no layout record, runs the body, and clears the record at the end, also on a failure.
 */
const withLayout = async (page: Page, body: () => Promise<void>) => {
  await page.goto('/')
  await clearLayout(page)
  try {
    await page.reload()
    await body()
  } finally {
    await clearLayout(page).catch(() => undefined)
  }
}

/**
 * Drags the separator by the pixels on one axis, in small steps.
 */
const drag = async (page: Page, separator: Locator, axis: 'x' | 'y', pixels: number) => {
  const box = await boxOf(separator)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(axis === 'x' ? x + pixels : x, axis === 'y' ? y + pixels : y, { steps: 10 })
  await page.mouse.up()
}

/**
 * Gives the focus to the last element of the scope that Tab reaches.
 */
const focusLastTabbable = (scope: Locator) =>
  scope.evaluate((node) => {
    const found = Array.from(
      node.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex="0"]'),
    ).filter((element) => !element.hasAttribute('disabled') && element.getClientRects().length > 0)
    found.at(-1)?.focus()
  })

/**
 * True while each tabpanel of the folded dock is not visible.
 */
const expectPanelsHidden = async (page: Page) => {
  const panels = page.locator('[data-folded] [role=tabpanel]')
  const count = await panels.count()
  expect(count).toBeGreaterThan(0)
  for (let index = 0; index < count; index += 1) {
    await expect(panels.nth(index)).toBeHidden()
  }
}

const EMPTY_VIEW = `const ClearColor = () => null\n\nexport default ClearColor\n`

const viewOf = () => `import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  count: number | undefined
  wishem: ViewTools
}

const Count = ({ count }: Props) =>
  count === undefined ? null : (
    <div data-game style={{ position: 'relative', width: ${String(VIEW.width)}, height: ${String(VIEW.height)}, background: '#223' }}>
      Count {count}
    </div>
  )

export default Count
`

/**
 * Runs the body with a picture of one view: `Count` of 1280 by 720 pixels, and `ClearColor` with no drawing. Restores
 * both views at the end, also on a failure.
 */
const withView = async (body: () => Promise<void>) => {
  const folder = await folderOfViews()
  const count = join(folder, 'Count.tsx')
  const color = join(folder, 'ClearColor.tsx')
  const originals = [await readFile(count, 'utf8'), await readFile(color, 'utf8')]
  try {
    await writeFile(count, viewOf())
    await writeFile(color, EMPTY_VIEW)
    await body()
  } finally {
    await writeFile(count, originals[0])
    await writeFile(color, originals[1])
  }
}

/**
 * Runs the product when it does not run, and waits for the game of the view.
 */
const startProduct = async (page: Page) => {
  await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  if ((await control(page, 'Run').count()) > 0) {
    await control(page, 'Run').click()
  }
  const game = stage(page).locator('[data-game]')
  await expect(game).toBeVisible()
  return game
}

const stopProduct = async (page: Page) => {
  await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  if ((await control(page, 'Stop').count()) > 0) {
    await control(page, 'Stop').click()
  }
  await expect(control(page, 'Run')).toBeVisible()
}

const scaleOf = (game: Locator) =>
  game.evaluate((node: HTMLElement) => node.getBoundingClientRect().width / node.offsetWidth)

test('step 2: the dock folds, keeps its height, and has handles for the keyboard', async ({ page }) => {
  await withLayout(page, async () => {
    await expect(dockButton(page, 'Fold dock')).toBeVisible({ timeout: READY_MS })
    const box = wish(page)
    await box.fill('abc')

    // 1. Fold the dock.
    const mainOpen = await boxOf(main(page))
    await dockButton(page, 'Fold dock').click()
    await expect(dockButton(page, 'Open dock')).toBeVisible()
    await expectPanelsHidden(page)
    await expect(box).toBeHidden()
    await expect(dockTab(page, 'Wishes')).toBeVisible()
    await expect(dockTab(page, 'Problems')).toBeVisible()
    expect((await boxOf(dockFrame(page))).height).toBeLessThanOrEqual(64)
    await expect.poll(async () => (await boxOf(main(page))).height).toBeGreaterThanOrEqual(mainOpen.height + 100)

    // 2. A click on a tab opens the dock and keeps the text of the prompt box.
    await dockTab(page, 'Wishes').click()
    await expect(dockButton(page, 'Fold dock')).toBeVisible()
    await expect(dockTab(page, 'Wishes')).toHaveAttribute('aria-selected', 'true')
    await expect(box).toHaveValue('abc')

    // 3. The handle `Dock height`.
    const separator = handle(page, 'Dock height')
    const start = (await boxOf(dockFrame(page))).height
    // A drag starts at the value of the handle, which is at least the least height.
    await drag(page, separator, 'y', -100)
    await expect.poll(async () => (await boxOf(dockFrame(page))).height).toBeCloseTo(Math.max(start, 256) + 100, 0)
    await drag(page, separator, 'y', -2000)
    await expect.poll(async () => (await boxOf(dockFrame(page))).height).toBeCloseTo(630, 0)
    await drag(page, separator, 'y', 2000)
    await expect.poll(() => valueOf(separator)).toBe(256)
    await expect.poll(async () => (await boxOf(dockFrame(page))).height).toBeCloseTo(256, 0)
    await expect(page.getByRole('group', { name: 'Wish' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('textbox', { name: 'Wish' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Make a wish' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Undo last wish' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByText('No wishes yet. Type a wish below.')).toBeInViewport({ ratio: 1 })
    await separator.dblclick()
    await expect.poll(async () => (await boxOf(dockFrame(page))).height).toBeCloseTo(start, 0)

    // 4. The keys.
    await focusLastTabbable(main(page))
    await page.keyboard.press('Tab')
    await expect(separator).toBeFocused()
    const before = await valueOf(separator)
    await page.keyboard.press('ArrowUp')
    await expect.poll(() => valueOf(separator)).toBe(before + STEP)
    await expect(separator).toHaveAttribute('aria-valuetext', `${String(before + STEP)} pixels`)
    await dockTab(page, 'Wishes').focus()
    let reached = false
    for (let count = 0; count < 40 && !reached; count += 1) {
      await page.keyboard.press('Tab')
      reached = await dockButton(page, 'Fold dock').evaluate((node) => node === document.activeElement)
    }
    expect(reached).toBe(true)
  })
})

test('step 2: the layout survives a reload', async ({ page }) => {
  await withLayout(page, async () => {
    await expect(dockButton(page, 'Fold dock')).toBeVisible({ timeout: READY_MS })
    // 5. Set each part of the layout.
    const dockHandle = handle(page, 'Dock height')
    await drag(page, dockHandle, 'y', Math.max((await boxOf(dockFrame(page))).height, 256) - 300)
    await expect.poll(async () => (await boxOf(dockFrame(page))).height).toBeCloseTo(300, 0)
    const widthHandle = handle(page, 'Panel width')
    await drag(page, widthHandle, 'x', 500 - (await valueOf(widthHandle)))
    await expect.poll(() => valueOf(widthHandle)).toBe(500)
    // The server `--stage-fit` has no Packages panel.
    for (const name of ['Settings']) {
      const fold = page.getByRole('button', { name: `Fold ${name}`, exact: true })
      const body = fold.getAttribute('aria-controls')
      await fold.click()
      await expect(page.getByRole('button', { name: `Open ${name}`, exact: true })).toBeVisible()
      // The body of the folded panel is not visible.
      await expect(page.locator(`[id="${String(await body)}"]`)).toBeHidden()
    }
    await larger(page).click()
    await expect(larger(page)).toHaveAttribute('aria-pressed', 'true')
    await dockButton(page, 'Fold dock').click()
    await expect(dockButton(page, 'Open dock')).toBeVisible()

    await page.reload()
    await expect(dockButton(page, 'Open dock')).toBeVisible({ timeout: READY_MS })
    await expectPanelsHidden(page)
    await expect(larger(page)).toHaveAttribute('aria-pressed', 'true')
    await dockButton(page, 'Open dock').click()
    await expect.poll(async () => (await boxOf(dockFrame(page))).height).toBeCloseTo(300, 0)
    await larger(page).click()
    await expect(larger(page)).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(async () => (await boxOf(left(page))).width).toBeCloseTo(500, 0)
    await expect(page.getByRole('button', { name: 'Open Settings', exact: true })).toBeVisible()
  })
})

test('step 3: the panel width and the larger stage', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await withView(async () => {
    await withLayout(page, async () => {
      const game = await startProduct(page)

      // 1. A drag to the left makes the run area wider and the factor larger.
      const widthHandle = handle(page, 'Panel width')
      const runBefore = (await boxOf(run(page))).width
      const factorBefore = await scaleOf(game)
      const valueBefore = await valueOf(widthHandle)
      await drag(page, widthHandle, 'x', -400)
      await expect.poll(() => valueOf(widthHandle)).toBe(valueBefore - 400)
      await expect.poll(async () => (await boxOf(run(page))).width).toBeCloseTo(runBefore + 400, 0)
      await expect.poll(() => scaleOf(game)).toBeGreaterThan(factorBefore)

      // 2. End and Home.
      await widthHandle.focus()
      await page.keyboard.press('End')
      const mainWidth = (await boxOf(main(page))).width
      await expect.poll(async () => (await boxOf(left(page))).width).toBeCloseTo(mainWidth - MAIN_RESERVE, 0)
      await page.keyboard.press('Home')
      await expect.poll(async () => (await boxOf(left(page))).width).toBeCloseTo(PANEL_MIN, 0)

      // 3. Tab from the last control of the left column.
      await focusLastTabbable(left(page))
      await page.keyboard.press('Tab')
      await expect(widthHandle).toBeFocused()
      const value = await valueOf(widthHandle)
      await expect(widthHandle).toHaveAttribute('aria-valuetext', `${String(value)} pixels`)
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => valueOf(widthHandle)).toBe(value + STEP)
      await page.keyboard.press('Tab')
      await expect(larger(page)).toBeFocused()

      // 4. The larger stage with an entity selected.
      await entityButton(page).click()
      await expect(inspector(page)).toBeVisible()
      await larger(page).click()
      await expect(larger(page)).toHaveAttribute('aria-pressed', 'true')
      await expect(left(page)).toBeHidden()
      await expect(widthHandle).toHaveCount(0)
      await expect
        .poll(async () => Math.abs((await boxOf(run(page))).width - (await boxOf(main(page))).width))
        .toBeLessThanOrEqual(2)
      await dockButton(page, 'Fold dock').click()
      await expect(dockButton(page, 'Open dock')).toBeVisible()
      await expect.poll(() => scaleOf(game)).toBeCloseTo(1, 2)
      const overflow = await stage(page).evaluate((node) => ({
        high: node.scrollHeight > node.clientHeight,
        wide: node.scrollWidth > node.clientWidth,
      }))
      expect(overflow).toEqual({ high: false, wide: false })

      // 5. A second press shows the left column with the same entity.
      await larger(page).click()
      await expect(larger(page)).toHaveAttribute('aria-pressed', 'false')
      await expect(left(page)).toBeVisible()
      await expect(inspector(page)).toBeVisible()

      // 6. A narrow window has one column and no handle.
      await page.setViewportSize({ width: 1024, height: 700 })
      await expect(widthHandle).toHaveCount(0)
      await expect(larger(page)).toHaveCount(0)
      await expect(page.getByRole('navigation', { name: 'Entities' })).toBeVisible()
    })
  })
})

const SIZES = [
  { width: 1024, height: 700 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const

for (const { width, height } of SIZES) {
  for (const dockState of ['open', 'folded'] as const) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`step 4: the page at ${String(width)} by ${String(height)} with the dock ${dockState} in ${colorScheme} mode`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height })
        await page.emulateMedia({ colorScheme })
        await withLayout(page, async () => {
          await stopProduct(page)
          await page.evaluate(
            ([key, folded]) => {
              localStorage.setItem(
                key,
                JSON.stringify({
                  version: 1,
                  dockFolded: folded,
                  largerStage: false,
                  packagesFolded: false,
                  settingsFolded: false,
                }),
              )
            },
            [LAYOUT_KEY, dockState === 'folded'] as const,
          )
          await page.reload()
          await expect(dockButton(page, dockState === 'folded' ? 'Open dock' : 'Fold dock')).toBeVisible({
            timeout: READY_MS,
          })
          await expect(control(page, 'Run')).toBeVisible()
          await page.evaluate(async () => document.fonts.ready)
          // The pointer would show a hover state.
          await page.mouse.move(0, 0)
          await expect(page).toHaveScreenshot(
            `layout-${String(width)}x${String(height)}-${dockState}-${colorScheme}.png`,
            // The secrets file path has a random folder name.
            { mask: [page.getByText(/\.e2e-stage-fit-secrets-/)] },
          )
          const results = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
          expect(results.violations).toEqual([])
        })
      })
    }
  }
}

test('step 4: the entity list and the inspector have room at 1024 by 700 with the dock folded', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 })
  await withLayout(page, async () => {
    await expect(dockButton(page, 'Fold dock')).toBeVisible({ timeout: READY_MS })
    const mainOpen = (await boxOf(main(page))).height
    await dockButton(page, 'Fold dock').click()
    await expect(dockButton(page, 'Open dock')).toBeVisible()
    await expect.poll(async () => (await boxOf(main(page))).height).toBeGreaterThanOrEqual(mainOpen + 100)
    await entityButton(page).click()
    await expect(inspector(page)).toBeVisible()
    const list = page.getByRole('navigation', { name: 'Entities' })
    await list.evaluate((node) => {
      node.scrollIntoView({ block: 'start' })
    })
    const room = () =>
      page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
        const area = rect('main')
        const nav = rect('nav[aria-label="Entities"]')
        const detail = rect('main section[aria-label]:not([data-assets]):has(> div > div > h2)')
        if (!area || !nav || !detail) {
          return 0
        }
        const clipped = (box: DOMRect) => Math.max(0, Math.min(area.bottom, box.bottom) - Math.max(area.top, box.top))
        return clipped(nav) + clipped(detail)
      })
    await expect.poll(room).toBeGreaterThanOrEqual(400)
  })
})
