/**
 * Step 4 of "The test guide" of the change 2314-workbench-tabs: the tabs of the left column, on the server
 * `--tool-tabs`. The wish runs first, before a test writes a view by hand.
 * Expected times: the first load 5 s, the wish with its reload 5 s, each other wait 2 s. Limits: READY_MS (40 s) for a
 * load, WISH_MS (40 s) for the wish, and WAIT_MS (20 s) for each other wait and action. The test timeout is 600 s: the
 * test of the narrow page clicks each control of fourteen tabs.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { selectTab } from './select-tab.js'
import { surviveReload } from './survive-reload.js'
import { writeOnce } from './write-script.js'

const WAIT_MS = 20_000
const READY_MS = 40_000
const WISH_MS = 40_000
test.setTimeout(600_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: READY_MS, viewport: { width: 1440, height: 900 } })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const LAYOUT_KEY = 'wishem.workbench.layout'
const FOLDER = join(import.meta.dirname, '..', '.e2e-tool-tabs-wb-views')
const BAR_VIEW = join(FOLDER, 'AppBar.tsx')
const BAR_SIDECAR = join(FOLDER, 'AppBar.view.json')

/**
 * The tools of the fixture `tool-tabs`, in the order of the entities.
 */
const TOOLS = [
  'Mirror',
  'Tall',
  'Float',
  'Broken',
  'Generator',
  'Resize',
  'Recolor',
  'Crop',
  'Rotate',
  'Merge',
  'Split',
]

const BAR_SIDE = `{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": {}
}
`

// A project view of `AppBar` with a `fixed` element, an `absolute` element, and an element of 2000 pixels.
const FLOATING_BAR = `const cover = { top: 0, left: 0, width: '100vw', height: '100vh', zIndex: 2147483647 }

const AppBar = () => (
  <div style={{ height: 2000 }}>
    <div data-cover style={{ ...cover, position: 'fixed' }} />
    <div data-cover style={{ ...cover, position: 'absolute' }} />
  </div>
)

export default AppBar
`

const list = (page: Page) => page.getByRole('tablist', { name: 'Workbench' })
const tab = (page: Page, name: string) => list(page).getByRole('tab', { name, exact: true })
const more = (page: Page) => list(page).locator('xpath=..').getByRole('button', { name: 'More', exact: true })
const panel = (page: Page, name: string) => page.getByRole('tabpanel', { name, exact: true })
const column = (page: Page) => page.locator('[data-column=left]')
const appBarLine = (page: Page) => page.locator('#root > div:first-child > div:first-child')
const entities = (page: Page) => panel(page, 'Game').getByRole('navigation', { name: 'Entities' })
const inspector = (page: Page) =>
  panel(page, 'Game').locator('section[aria-label]:not([data-assets]):has(> div > div > h2)')
const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const wishes = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const wishBox = (page: Page) => wishes(page).getByRole('textbox', { name: 'Wish' })
const dockButton = (page: Page, name: 'Fold dock' | 'Open dock') => page.getByRole('button', { name, exact: true })

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox()
  if (box === null) {
    throw new Error('The element has no box.')
  }
  return box
}

/**
 * Waits until the tab of the first tool shows: the project views loaded.
 */
const ready = async (page: Page) => {
  await expect(tab(page, 'Mirror')).toBeVisible({ timeout: READY_MS })
}

const open = async (page: Page) => {
  await page.goto('/')
  await ready(page)
}

/**
 * The names of the tabs in the tab list, and of the items of the menu `More`.
 */
const tabNames = async (page: Page) => {
  const tabs = (await list(page).getByRole('tab').allInnerTexts()).map((text) => text.trim())
  let menu: string[] = []
  if (await more(page).isVisible()) {
    await more(page).click()
    await expect(page.getByRole('menuitem').first()).toBeVisible()
    menu = (await page.getByRole('menuitem').allInnerTexts()).map((text) => text.trim())
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
  }
  return { tabs, menu }
}

/**
 * `Game`, then tools, then `Packages` and `Settings` in the tab list; with the menu, each tool one time, in the order of
 * the entities.
 */
const expectEachTool = async (page: Page) => {
  const { tabs, menu } = await tabNames(page)
  expect(tabs[0]).toBe('Game')
  expect(tabs.slice(-2)).toEqual(['Packages', 'Settings'])
  expect([...tabs.slice(1, -2), ...menu]).toEqual(TOOLS)
}

/**
 * Presses `Run` and waits for `Stop`, then presses `Stop`: the click reaches the control.
 */
const pressRun = async (page: Page) => {
  await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  // An earlier test of the server can leave the product running.
  if ((await control(page, 'Stop').count()) > 0) {
    await control(page, 'Stop').click()
  }
  await control(page, 'Run').click()
  await expect(control(page, 'Stop')).toBeVisible()
  await control(page, 'Stop').click()
  await expect(control(page, 'Run')).toBeVisible()
}

/**
 * True when the element at the centre of the area is a cover: the check of the points finds a cover.
 */
const coveredInside = (area: Locator) =>
  area.evaluate((node) => {
    const rect = node.getBoundingClientRect()
    const found = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    return found?.closest('[data-cover]') != null
  })

/**
 * The number of the points of a grid outside the area where an element `data-cover` is on top.
 */
const coveredOutside = (area: Locator) =>
  area.evaluate((node) => {
    const rect = node.getBoundingClientRect()
    let points = 0
    for (let x = 5; x < window.innerWidth; x += 20) {
      for (let y = 5; y < window.innerHeight; y += 20) {
        const inside = x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom
        if (!inside && document.elementFromPoint(x, y)?.closest('[data-cover]')) {
          points += 1
        }
      }
    }
    return points
  })

/**
 * No point outside the area is covered, and the tab list, `Run`, the field `Wish`, and `Open dock` take a click, with the
 * dock open and folded.
 */
const expectContained = async (page: Page, area: Locator, selected: string) => {
  expect(await coveredInside(area)).toBe(true)
  expect(await coveredOutside(area)).toBe(0)
  await selectTab(page, 'Game')
  await selectTab(page, selected)
  await wishBox(page).click()
  await wishBox(page).fill('A blue door')
  await pressRun(page)

  await dockButton(page, 'Fold dock').click()
  await expect(dockButton(page, 'Open dock')).toBeVisible()
  expect(await coveredOutside(area)).toBe(0)
  await dockButton(page, 'Open dock').click()
  await expect(dockButton(page, 'Fold dock')).toBeVisible()
  await wishBox(page).fill('')
}

test.describe('the first page and the wish', () => {
  test('shows Game first, one tab for each tool, and the app bar above them', async ({ page }) => {
    await open(page)
    await expect(tab(page, 'Game')).toHaveAttribute('aria-selected', 'true')
    await expect(entities(page)).toBeVisible()
    await expectEachTool(page)
    await expect(page.getByRole('group', { name: 'Workbench views' })).toHaveCount(0)

    const title = page.getByRole('banner').getByRole('heading', { name: 'Wishem' })
    await expect(title).toBeVisible()
    const titleBox = await boxOf(title)
    expect(titleBox.y + titleBox.height).toBeLessThanOrEqual((await boxOf(page.getByRole('main'))).y)
  })

  test('selects the tool that a wish makes, and Game when the undo removes it', async ({ page }) => {
    await open(page)
    // The stored tab is `game`, so it differs from the tab that the page selects after the reload.
    await selectTab(page, 'Mirror')
    await selectTab(page, 'Game')
    await page.evaluate(() => {
      ;(window as { beforeWish?: boolean }).beforeWish = true
    })

    await wishBox(page).fill('make a lens')
    await wishBox(page).press('Enter')
    // The write of the view reloads the page.
    await expect
      .poll(() => surviveReload(() => page.evaluate(() => 'beforeWish' in window)), { timeout: WISH_MS })
      .toBe(false)
    await expect(tab(page, 'Lens')).toHaveAttribute('aria-selected', 'true', { timeout: READY_MS })
    await expect(panel(page, 'Lens').getByRole('heading', { name: 'Lens' })).toBeVisible()
    await expect(wishes(page).getByRole('log', { name: 'Conversation' })).toContainText('The tool Lens is ready.')

    const undo = wishes(page).getByRole('button', { name: 'Undo last wish' })
    await expect(undo).toBeEnabled()
    await undo.click()
    await expect(tab(page, 'Game')).toHaveAttribute('aria-selected', 'true', { timeout: WISH_MS })
    await expect(tab(page, 'Lens')).toHaveCount(0)
    await expect(entities(page)).toBeVisible()
    // A new load shows that no tab `Lens` is in the menu.
    await page.reload()
    await ready(page)
    await expectEachTool(page)
  })
})

test('a change of tab keeps a typed value and the selection of Game', async ({ page }) => {
  await open(page)
  const entity = entities(page).getByRole('button', { name: /^Counter, Color/ })
  await entity.click()
  await expect(inspector(page)).toBeVisible()

  await selectTab(page, 'Mirror')
  await expect(panel(page, 'Mirror').getByRole('heading', { name: 'Preview' })).toBeVisible()
  await expect(tab(page, 'Preview')).toHaveCount(0)
  const size = panel(page, 'Mirror').getByRole('textbox', { name: 'Size' })
  await size.fill('12')

  await selectTab(page, 'Game')
  await expect(entity).toHaveAttribute('aria-current', 'true')
  await expect(inspector(page)).toBeVisible()
  await selectTab(page, 'Mirror')
  await expect(size).toHaveValue('12')
})

test('a tall tool scrolls in its panel, and the stage keeps its box', async ({ page }) => {
  await open(page)
  await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  await selectTab(page, 'Tall')
  const area = panel(page, 'Tall')
  const end = area.getByText('End of Tall')
  await expect(end).not.toBeInViewport()
  const stage = run(page).getByRole('region', { name: 'Stage' })
  const before = await boxOf(stage)

  await area.evaluate((node) => {
    node.scrollTop = node.scrollHeight
  })
  // A fraction of a pixel of the line can stay outside the panel.
  await expect(end).toBeInViewport({ ratio: 0.9 })
  expect(await area.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  await expect(list(page)).toBeInViewport({ ratio: 1 })
  expect(await boxOf(stage)).toEqual(before)
  await pressRun(page)
})

test('a floating element of a tool stays in the panel of its tab', async ({ page }) => {
  await open(page)
  await selectTab(page, 'Float')
  const area = panel(page, 'Float')
  await expect(area.locator('[data-cover]').first()).toBeAttached()
  expect((await boxOf(area)).height).toBeGreaterThan(100)
  await expectContained(page, area, 'Float')
})

test.describe('a project view of the app bar', () => {
  test.afterEach(async () => {
    await rm(BAR_VIEW, { force: true })
    await rm(BAR_SIDECAR, { force: true })
  })

  test('that floats and is tall stays in the app bar line', async ({ page }) => {
    await open(page)
    await writeOnce(BAR_SIDECAR, BAR_SIDE)
    await writeOnce(BAR_VIEW, FLOATING_BAR)
    const line = appBarLine(page)
    await expect(line.locator('[data-cover]').first()).toBeAttached({ timeout: READY_MS })
    await ready(page)

    const height = (await boxOf(line)).height
    expect(height).toBeGreaterThan(100)
    expect(height).toBeLessThanOrEqual(900 * 0.3 + 1)
    const scrolled = await line.evaluate((node) => {
      node.scrollTop = 400
      const top = node.scrollTop
      node.scrollTop = 0
      return top
    })
    expect(scrolled).toBeGreaterThan(0)
    await selectTab(page, 'Mirror')
    await expectContained(page, line, 'Mirror')
    await expectEachTool(page)
  })
})

test('a tool that throws shows its error in its tab, and the other tabs work', async ({ page }) => {
  await open(page)
  await selectTab(page, 'Broken')
  await expect(panel(page, 'Broken').getByRole('group', { name: 'The view Broken.tsx cannot be drawn.' })).toBeVisible()
  await selectTab(page, 'Game')
  await expect(entities(page)).toBeVisible()
  await selectTab(page, 'Mirror')
  await expect(panel(page, 'Mirror').getByRole('heading', { name: 'Mirror' })).toBeVisible()
  await expect(panel(page, 'Mirror').getByRole('textbox', { name: 'Size' })).toBeVisible()
})

test('the menu More selects a tool with the mouse and with the keyboard', async ({ page }) => {
  await page.goto('/')
  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ version: 1, dockFolded: false, largerStage: false, panelWidth: 520 }))
  }, LAYOUT_KEY)
  await page.reload()
  await ready(page)
  await expect.poll(async () => (await boxOf(column(page))).width).toBeCloseTo(520, 0)
  await expect(more(page)).toBeVisible()
  await expectEachTool(page)

  const [first] = (await tabNames(page)).menu
  await more(page).click()
  await page.getByRole('menuitem', { name: first, exact: true }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(tab(page, first)).toHaveAttribute('aria-selected', 'true')
  await expect(tab(page, first)).toBeFocused()

  const { menu } = await tabNames(page)
  expect(menu.length).toBeGreaterThan(1)
  const items = page.getByRole('menuitem')
  await page.mouse.move(0, 0)
  await more(page).focus()
  await page.keyboard.press('Enter')
  await expect(items.nth(0)).toHaveAttribute('data-highlighted', '')
  await page.keyboard.press('ArrowDown')
  await expect(items.nth(1)).toHaveAttribute('data-highlighted', '')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(tab(page, menu[1])).toHaveAttribute('aria-selected', 'true')
  await expect(tab(page, menu[1])).toBeFocused()
})

const CONTROLS = ['button', 'link', 'textbox', 'combobox', 'checkbox', 'spinbutton', 'searchbox', 'switch'] as const

test('each tab is usable at 800 by 700', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 })
  await open(page)
  for (const name of ['Game', ...TOOLS, 'Packages', 'Settings']) {
    await test.step(name, async () => {
      await selectTab(page, name)
      const area = panel(page, name)
      await expect(area).toBeVisible()
      // The product panel draws after its part arrives: wait, so that its controls are in the check.
      if (name === 'Game') {
        await expect(entities(page)).toBeVisible()
      }
      expect(Math.abs((await boxOf(area)).width - (await boxOf(column(page))).width)).toBeLessThanOrEqual(2)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(800)
      // Below 1200 pixels `main` scrolls, so wide content does not widen the document.
      const inMain = await page
        .getByRole('main')
        .evaluate((node) => node.scrollWidth - node.clientWidth, undefined, { timeout: WAIT_MS })
      expect(inMain).toBeLessThanOrEqual(0)
      for (const role of CONTROLS) {
        for (const item of await area.getByRole(role).all()) {
          if (await item.isEnabled()) {
            // A trial click checks that the control takes a click, and does not click it.
            await item.click({ trial: true })
          }
        }
      }
    })
  }
})

const LONG_NAME = 'Tool with a very long name'

const storeLayout = async (page: Page, panelWidth: number) => {
  await page.goto('/')
  await page.evaluate(
    ([key, width]) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, dockFolded: false, largerStage: false, panelWidth: width }),
      )
    },
    [LAYOUT_KEY, panelWidth] as const,
  )
  await page.reload()
  // At a narrow width the first tool is in the menu: the menu shows after the views load.
  await expect(more(page)).toBeVisible({ timeout: READY_MS })
}

test.describe('a tool with a long name', () => {
  test.afterEach(async ({ page }) => {
    // The wish stays in the model of the server: the undo removes the tool.
    const undo = wishes(page).getByRole('button', { name: 'Undo last wish' })
    if (await undo.isEnabled()) {
      await undo.click()
      await expect(tab(page, LONG_NAME)).toHaveCount(0, { timeout: WISH_MS })
    }
  })

  test('the tab row stays in the left column at 320 pixels, and More takes the keyboard', async ({ page }) => {
    await storeLayout(page, 320)
    await expect.poll(async () => (await boxOf(column(page))).width).toBeCloseTo(320, 0)
    await wishBox(page).fill('make a long tool')
    await wishBox(page).press('Enter')
    // The write of the view reloads the page, and the tool takes the selection.
    await expect(tab(page, LONG_NAME)).toHaveAttribute('aria-selected', 'true', { timeout: WISH_MS })
    await expect(more(page)).toBeVisible()

    // The scroll area of the row is the parent of the row with the tabs and More.
    const row = more(page).locator('xpath=../..')
    const handle = page.getByRole('separator', { name: 'Panel width' })
    expect((await boxOf(row)).x + (await boxOf(row)).width).toBeLessThanOrEqual((await boxOf(handle)).x + 0.5)

    const hits = await page.evaluate(() => {
      const separator = document.querySelector('[role=separator][aria-label="Panel width"]')
      const area = document.querySelector('[aria-label=Run]')
      if (!separator || !area) {
        return undefined
      }
      const h = separator.getBoundingClientRect()
      const a = area.getBoundingClientRect()
      const onHandle = document.elementFromPoint(h.left + h.width / 2, h.top + h.height / 2)
      const inRun = document.elementFromPoint(a.left + 4, a.top + a.height / 2)
      return { handle: separator.contains(onHandle), run: area.contains(inRun) }
    })
    expect(hits).toEqual({ handle: true, run: true })

    await tab(page, LONG_NAME).focus()
    await page.keyboard.press('Tab')
    await expect(more(page)).toBeFocused()
    const rowBox = await boxOf(row)
    const moreBox = await boxOf(more(page))
    expect(moreBox.x).toBeGreaterThanOrEqual(rowBox.x - 0.5)
    expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 0.5)
    // The scroll area leaves room for the focus ring (2 pixels and an offset of 2 pixels) above and below a tab.
    const tabBox = await boxOf(tab(page, LONG_NAME))
    expect(tabBox.y - rowBox.y).toBeGreaterThanOrEqual(4)
    expect(rowBox.y + rowBox.height - (tabBox.y + tabBox.height)).toBeGreaterThanOrEqual(4)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('Escape')
    expect(await row.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0)
  })
})

test('a menu with more items than the window shows scrolls, and takes its last item', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 400 })
  await storeLayout(page, 320)
  await expect(more(page)).toBeVisible()
  await more(page).click()
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  const items = page.getByRole('menuitem')
  const count = await items.count()
  const popup = await menu.evaluate((node) => ({ scroll: node.scrollHeight, client: node.clientHeight }))
  expect(popup.scroll).toBeGreaterThan(popup.client)
  const box = await boxOf(menu)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(400)

  await page.mouse.move(0, 0)
  await page.keyboard.press('End')
  const last = items.nth(count - 1)
  await expect(last).toHaveAttribute('data-highlighted', '')
  await expect(last).toBeInViewport({ ratio: 0.9 })
  const name = (await last.innerText()).trim()
  await last.click()
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
})

test.describe('a scroll area with no control', () => {
  test.afterEach(async () => {
    await rm(BAR_VIEW, { force: true })
    await rm(BAR_SIDECAR, { force: true })
  })

  const axe = async (page: Page) => {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations).toEqual([])
  }

  test('a tall tool panel takes the focus and scrolls with the keys', async ({ page }) => {
    await open(page)
    await selectTab(page, 'Tall')
    const area = panel(page, 'Tall')
    await expect(area).toHaveAttribute('tabindex', '0')
    await tab(page, 'Tall').focus()
    await page.keyboard.press('Tab')
    // The button More is after the selected tab when tabs do not fit.
    if (await more(page).evaluate((node) => node === document.activeElement)) {
      await page.keyboard.press('Tab')
    }
    await expect(area).toBeFocused()
    await page.keyboard.press('End')
    await expect
      .poll(() => area.evaluate((node) => node.scrollHeight - node.scrollTop - node.clientHeight))
      .toBeLessThanOrEqual(1)
    await axe(page)
  })

  test('a tall app bar line takes the focus and scrolls with the keys', async ({ page }) => {
    await open(page)
    await writeOnce(BAR_SIDECAR, BAR_SIDE)
    await writeOnce(BAR_VIEW, FLOATING_BAR)
    const line = appBarLine(page)
    await expect(line.locator('[data-cover]').first()).toBeAttached({ timeout: READY_MS })
    await ready(page)
    // Chromium focuses a scroll area by itself: the attribute keeps the same order in a browser that does not.
    await expect(line).toHaveAttribute('tabindex', '0')
    await page.keyboard.press('Tab')
    await expect(line).toBeFocused()
    await page.keyboard.press('End')
    await expect
      .poll(() => line.evaluate((node) => node.scrollHeight - node.scrollTop - node.clientHeight))
      .toBeLessThanOrEqual(1)
    await axe(page)
  })
})
