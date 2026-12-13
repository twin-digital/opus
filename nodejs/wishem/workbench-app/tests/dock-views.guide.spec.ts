/**
 * A project view that is larger than the page or floats over it, on the server `--stage-fit`; the longest test takes
 * about 5 s.
 * Limits: the first load READY_MS (40 s, expected 5 s); each wait WAIT_MS (20 s, expected 2 s). The timeout of the test
 * is 120 s. The file name sorts before `stage-fit.guide.spec.ts`, whose last test leaves a product script that fails.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { writeOnce } from './write-script.js'

test.setTimeout(120_000)
const WAIT_MS = 20_000
const READY_MS = 40_000
const slow = expect.configure({ timeout: WAIT_MS })
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })

const LAYOUT_KEY = 'wishem.workbench.layout'
const FOLDER = join(import.meta.dirname, '..', '.e2e-stage-fit-wb-views')
const VIEW = join(FOLDER, 'AppBar.tsx')
const SIDECAR = join(FOLDER, 'AppBar.view.json')
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1024, height: 700 },
] as const

// A view over the built-in `AppBar`: 30 panels of 448 by 512 pixels in a block of 2000 by 2400 pixels.
const TALL = `const AppBar = () => (
  <div data-tall style={{ width: 2000, height: 2400 }}>
    {Array.from({ length: 30 }, (_, index) => (
      <div key={index} style={{ display: 'inline-block', width: 448, height: 512 }}>
        Panel {index}
      </div>
    ))}
  </div>
)

export default AppBar
`

const SIDE = `{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": {}
}
`

// A view with elements as large as the window: one `fixed`, as a floating preview, and one `absolute`.
const FLOATING = `const cover = { top: 0, left: 0, width: '100vw', height: '100vh', zIndex: 2147483647 }

const AppBar = () => (
  <div style={{ height: 2400 }}>
    <div data-cover style={{ ...cover, position: 'fixed' }} />
    <div data-cover style={{ ...cover, position: 'absolute' }} />
  </div>
)

export default AppBar
`

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const views = (page: Page) => page.getByRole('group', { name: 'Workbench views' })
const dockButton = (page: Page, name: 'Fold dock' | 'Open dock') => page.getByRole('button', { name, exact: true })
const handle = (page: Page) => page.getByRole('separator', { name: 'Dock height' })

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox()
  if (box === null) {
    throw new Error('The element has no box.')
  }
  return box
}

const clearLayout = (page: Page) =>
  page.evaluate((key) => {
    localStorage.removeItem(key)
  }, LAYOUT_KEY)

const restore = async () => {
  await rm(VIEW, { force: true })
  await rm(SIDECAR, { force: true })
}

test.afterEach(restore)

/**
 * The number of the points of a grid outside the area of the views where an element `data-cover` is on top.
 */
const coveredOutside = (page: Page) =>
  views(page).evaluate((area) => {
    const rect = area.getBoundingClientRect()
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
 * Loads the page with the default layout and the product stopped.
 */
const openStopped = async (page: Page) => {
  await page.goto('/')
  await clearLayout(page)
  await page.reload()
  await slow(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  // An earlier test of the server can leave the product running.
  if ((await control(page, 'Stop').count()) > 0) {
    await control(page, 'Stop').click()
  }
  await slow(control(page, 'Run')).toBeVisible()
}

/**
 * Presses `Run` and waits for `Stop`, then presses `Stop`: the click reaches the control.
 */
const pressRun = async (page: Page) => {
  await slow(control(page, 'Run')).toBeInViewport({ ratio: 1 })
  await control(page, 'Run').click()
  await slow(control(page, 'Stop')).toBeVisible()
  expect((await boxOf(run(page).getByRole('region', { name: 'Stage' }))).height).toBeGreaterThanOrEqual(100)
  await control(page, 'Stop').click()
  await slow(control(page, 'Run')).toBeVisible()
}

for (const size of SIZES) {
  test(`a view taller and wider than the page leaves the stage and Run reachable at ${String(size.width)} by ${String(size.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await openStopped(page)
    await writeOnce(SIDECAR, SIDE)
    await writeOnce(VIEW, TALL)
    await slow(page.locator('[data-tall]')).toBeAttached()

    // The main area and the stage keep their height, and a click reaches `Run`, with the dock open.
    expect((await boxOf(page.getByRole('main'))).height).toBeGreaterThanOrEqual(150)
    await pressRun(page)

    // The area of the views is as wide as the page, at most a third of its height, and scrolls both ways.
    const area = views(page)
    const box = await boxOf(area)
    expect(box.width).toBeLessThanOrEqual(size.width)
    expect(box.height).toBeLessThanOrEqual(size.height / 3)
    const scrolled = await area.evaluate((node) => {
      node.scrollTop = 400
      node.scrollLeft = 400
      return { top: node.scrollTop, left: node.scrollLeft }
    })
    expect(scrolled.top).toBeGreaterThan(0)
    expect(scrolled.left).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width)

    // The dock at its highest height.
    await handle(page).focus()
    await page.keyboard.press('End')
    expect((await boxOf(page.getByRole('main'))).height).toBeGreaterThanOrEqual(150)
    await pressRun(page)

    // The dock folded.
    await dockButton(page, 'Fold dock').click()
    await slow(dockButton(page, 'Open dock')).toBeVisible()
    expect((await boxOf(page.getByRole('main'))).height).toBeGreaterThanOrEqual(150)
    expect((await boxOf(views(page))).height).toBeLessThanOrEqual(size.height * 0.3 + 1)
    await pressRun(page)
    await clearLayout(page)
  })
}

test('a floating element of a view stays in the area of the views', async ({ page }) => {
  await page.setViewportSize(SIZES[0])
  await openStopped(page)
  await writeOnce(SIDECAR, SIDE)
  await writeOnce(VIEW, FLOATING)
  await slow(page.locator('[data-cover]').first()).toBeAttached()
  expect((await boxOf(views(page))).height).toBeGreaterThan(100)

  // The dock open: no point outside the area has a cover, and the wish field takes a text.
  expect(await coveredOutside(page)).toBe(0)
  const wish = page.getByRole('textbox', { name: 'Wish' })
  await wish.click()
  await wish.fill('A blue door')
  await pressRun(page)

  // The dock folded: `Open dock` receives the click.
  await dockButton(page, 'Fold dock').click()
  await slow(dockButton(page, 'Open dock')).toBeVisible()
  expect(await coveredOutside(page)).toBe(0)
  await dockButton(page, 'Open dock').click()
  await slow(dockButton(page, 'Fold dock')).toBeVisible()
  await wish.fill('')
  await clearLayout(page)
})
