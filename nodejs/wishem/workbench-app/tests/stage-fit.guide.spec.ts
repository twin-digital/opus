import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

// A game in the stage, in a window of 1500 by 950 pixels: wide, tall after long replies, short, and with no focus.
// Also the closed area of the stage: positioned elements of the views.
// The server `--stage-fit` runs a scripted adapter. Each test writes a view over the view `Count`, or over the views `Count` and `ClearColor`, and restores them.
// 6 waits of 20 seconds, 3 wishes, and the wait for the Run area (the limit READY_MS, expected under 2 seconds), in the longest test: the timeout is 220 seconds.
test.setTimeout(220_000)
const WAIT_MS = 20_000
const READY_MS = 40_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS, viewport: { width: 1500, height: 950 } })

const BASE = e2eUrl('stage-fit')
const GAME_HEIGHT = 480
const GAME_WIDTH = 900
const SHORT_HEIGHT = 150
const SHORT_WIDTH = 400
const WIDE_WIDTH = 960
const MIN_SCALE = 0.5
const CLICK = { x: 700, y: 300 }
// The padding (16 px) and the border (1 px) of the frame, on each side.
const FRAME_EXTRA = 34
// `--dock-max-height` at a window height of 850 pixels or more: `min(26rem, 50vh)`.
const DOCK_MAX = 416
// The minimum height of the stage (openspec/specs/wishem/workbench/stage/spec.md).
const STAGE_MIN = 212

interface GameShape {
  height: number
  width: number
  /**
   * With true, the game takes the focus and handles keys.
   */
  focusable: boolean
}

const CLICK_HANDLER =
  'onClick={(event) => { event.currentTarget.dataset.at = [event.nativeEvent.offsetX, event.nativeEvent.offsetY].join() }}'

const KEY_HANDLER =
  'onKeyDown={(event) => { event.preventDefault(); event.currentTarget.dataset.keys = String(Number(event.currentTarget.dataset.keys ?? 0) + 1) }}'

const viewOf = ({
  height,
  width,
  focusable,
}: GameShape) => `import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  count: number | undefined
  wishem: ViewTools
}

const Count = ({ count }: Props) =>
  count === undefined ? null : (
    <div
      data-game
      ${focusable ? 'tabIndex={0}' : ''}
      style={{ position: 'relative', width: ${String(width)}, height: ${String(height)}, background: '#223' }}
      ${focusable ? KEY_HANDLER : ''}
      ${CLICK_HANDLER}
    >
      <span data-game-bottom style={{ position: 'absolute', bottom: 0, right: 0, color: '#fff' }}>
        Bottom {count}
      </span>
    </div>
  )

export default Count
`

const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const turns = (page: Page) => dock(page).getByRole('log', { name: 'Conversation' }).locator('> div')

const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })

const folderOfViews = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { views: string }
    }
  ).folders.views

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox()
  if (box === null) {
    throw new Error('The element has no box.')
  }
  return box
}

/**
 * Writes the view of the game, opens the page, and runs the product when it does not run.
 */
const openWith = async (page: Page, shape: GameShape) => {
  await writeFile(join(await folderOfViews(), 'Count.tsx'), viewOf(shape))
  await page.goto('/')
  await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
  if ((await control(page, 'Run').count()) > 0) {
    await control(page, 'Run').click()
  }
  const game = stage(page).locator('[data-game]')
  await expect(game).toBeVisible()
  return game
}

/**
 * The factor of the picture on the screen: the width of the game on the screen to its width in game pixels.
 */
const scaleOf = (game: Locator) =>
  game.evaluate((node: HTMLElement) => node.getBoundingClientRect().width / node.offsetWidth)

const overflowOf = (area: Locator) =>
  area.evaluate((node) => ({
    high: node.scrollHeight > node.clientHeight,
    wide: node.scrollWidth > node.clientWidth,
  }))

/**
 * Runs the body, and restores the original view of `Count`.
 */
const withView = async (body: () => Promise<void>) => {
  const path = join(await folderOfViews(), 'Count.tsx')
  const original = await readFile(path, 'utf8')
  try {
    await body()
  } finally {
    await writeFile(path, original)
  }
}

test('a game that is wider than the stage is scaled down to fit', async ({ page }) => {
  await withView(async () => {
    const game = await openWith(page, { height: GAME_HEIGHT, width: WIDE_WIDTH, focusable: true })
    const area = stage(page)
    await expect.poll(() => overflowOf(area)).toEqual({ high: false, wide: false })
    const factor = await scaleOf(game)
    expect(factor).toBeGreaterThanOrEqual(MIN_SCALE)
    expect(factor).toBeLessThan(1)
    const stageBox = await boxOf(area)
    const gameBox = await boxOf(game)
    expect(gameBox.x + gameBox.width).toBeLessThanOrEqual(stageBox.x + stageBox.width)
    expect(gameBox.y + gameBox.height).toBeLessThanOrEqual(stageBox.y + stageBox.height)

    // A click at a game position reads that position in game pixels.
    await page.mouse.click(gameBox.x + CLICK.x * factor, gameBox.y + CLICK.y * factor)
    await expect(game).toHaveAttribute('data-at', /,/)
    const [x, y] = ((await game.getAttribute('data-at')) ?? '').split(',').map(Number)
    expect(Math.abs(x - CLICK.x)).toBeLessThanOrEqual(2)
    expect(Math.abs(y - CLICK.y)).toBeLessThanOrEqual(2)
  })
})

test('a game that is taller than the stage stays reachable after long replies', async ({ page }) => {
  await withView(async () => {
    // A window of this height gives a stage that is lower than the picture at the minimum factor.
    await page.setViewportSize({ width: 1500, height: 850 })
    const game = await openWith(page, { height: GAME_HEIGHT, width: GAME_WIDTH, focusable: true })
    await control(page, 'Pause').click()
    await expect(run(page).getByRole('status', { name: 'Run state' })).toHaveText('Paused')

    const earlier = await turns(page).count()
    for (let index = 1; index <= 3; index += 1) {
      const box = dock(page).getByRole('textbox', { name: 'Wish' })
      await box.fill('make a long reply')
      await box.press('Enter')
      await expect(turns(page)).toHaveCount(earlier + index)
      await expect(turns(page).last()).toContainText('The wish did not say')
    }

    // The dock keeps its limit.
    const dockBox = await boxOf(dock(page))
    expect(dockBox.height).toBeLessThanOrEqual(DOCK_MAX)

    // The stage is the scroll area of the game, it keeps a usable height, and it ends above the dock.
    const area = stage(page)
    const stageBox = await boxOf(area)
    expect(stageBox.height).toBeGreaterThanOrEqual(STAGE_MIN)
    expect(stageBox.y + stageBox.height).toBeLessThanOrEqual(dockBox.y)
    // The stage shows the picture at the minimum factor, so that it scrolls down only.
    await expect.poll(() => scaleOf(game)).toBeCloseTo(MIN_SCALE, 2)
    expect(await overflowOf(area)).toEqual({ high: true, wide: false })
    const overflow = await area.evaluate((node) => [getComputedStyle(node).overflowX, getComputedStyle(node).overflowY])
    expect(overflow).toEqual(['auto', 'auto'])

    // The bottom and the right edge of the game are reachable by scroll.
    await area.evaluate((node) => {
      node.scrollTop = node.scrollHeight
      node.scrollLeft = node.scrollWidth
    })
    const bottom = await boxOf(area.locator('[data-game-bottom]'))
    expect(bottom.y + bottom.height).toBeLessThanOrEqual(stageBox.y + stageBox.height)
    expect(bottom.x + bottom.width).toBeLessThanOrEqual(stageBox.x + stageBox.width)
    expect(bottom.y).toBeGreaterThanOrEqual(stageBox.y)

    // The keys of the game reach the game, and they do not scroll the stage.
    await game.focus()
    const scrolled = await area.evaluate((node) => node.scrollTop)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowUp')
    await expect(game).toHaveAttribute('data-keys', '2')
    expect(await area.evaluate((node) => node.scrollTop)).toBe(scrolled)

    // A game with a focusable element keeps the stage out of the tab order.
    await expect(area).not.toHaveAttribute('tabindex')
  })
})

test('a short game keeps the height of the game and does not stretch the stage', async ({ page }) => {
  await withView(async () => {
    // A tall window gives the run area much free room.
    await page.setViewportSize({ width: 1500, height: 1300 })
    const game = await openWith(page, { height: SHORT_HEIGHT, width: SHORT_WIDTH, focusable: true })
    expect(await scaleOf(game)).toBe(1)
    const stageBox = await boxOf(stage(page))
    const asideBox = await boxOf(run(page))
    // The stage ends at its content: the game and the other views of the sample product.
    const contentBox = await boxOf(stage(page).locator('> div').first())
    expect(Math.abs(stageBox.height - (contentBox.height + FRAME_EXTRA))).toBeLessThanOrEqual(2)
    // The free room below the stage stays free.
    expect(asideBox.y + asideBox.height - (stageBox.y + stageBox.height)).toBeGreaterThan(100)
    const sizes = await stage(page).evaluate((node) => ({
      high: node.scrollHeight > node.clientHeight,
      wide: node.scrollWidth > node.clientWidth,
    }))
    expect(sizes).toEqual({ high: false, wide: false })
  })
})

test('a game with no focusable element is reachable by keyboard to scroll', async ({ page }) => {
  await withView(async () => {
    await openWith(page, { height: 1500, width: 2000, focusable: false })
    const area = stage(page)
    await expect(area).toHaveAttribute('tabindex', '0')
    await area.focus()
    await expect(area).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => area.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => area.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0)
  })
})

const PLACE = { x: 200, y: 120 }
const OTHER_PLACE = { x: 360, y: 150 }
const FAR = 3000

/**
 * A view of the product that draws one element with the style.
 */
const placedView = (name: string, style: string) =>
  `const ${name} = () => <div data-placed='${name}' style={{ ${style} }}>${name}</div>

export default ${name}
`

const absoluteAt = ({ x, y }: { x: number; y: number }) => `position: 'absolute', left: ${String(x)}, top: ${String(y)}`

const placed = (page: Page, name: string) => stage(page).locator(`[data-placed='${name}']`)

const picture = (page: Page) => stage(page).locator('> div > div:not([data-stage-outline])')

/**
 * Writes the views `Count` and `ClearColor` with the styles, runs the body, and restores both views.
 */
const withPlaced = async (page: Page, styles: { Count: string; ClearColor: string }, body: () => Promise<void>) => {
  const folder = await folderOfViews()
  const files = Object.entries(styles).map(([name, style]) => ({
    name,
    path: join(folder, `${name}.tsx`),
    view: placedView(name, style),
  }))
  const originals = await Promise.all(files.map(({ path }) => readFile(path, 'utf8')))
  try {
    await Promise.all(files.map(({ path, view }) => writeFile(path, view)))
    await page.goto('/')
    await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
    if ((await control(page, 'Run').count()) > 0) {
      await control(page, 'Run').click()
    }
    for (const { name } of files) {
      await expect(placed(page, name).first()).toBeAttached()
    }
    await body()
  } finally {
    await Promise.all(files.map(({ path }, index) => writeFile(path, originals[index])))
  }
}

const expectInside = async (inner: Locator, outer: Locator) => {
  const a = await boxOf(inner)
  const b = await boxOf(outer)
  expect(a.x).toBeGreaterThanOrEqual(b.x)
  expect(a.y).toBeGreaterThanOrEqual(b.y)
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width)
  expect(a.y + a.height).toBeLessThanOrEqual(b.y + b.height)
}

const offsetOf = async (inner: Locator, outer: Locator) => {
  const a = await boxOf(inner)
  const b = await boxOf(outer)
  return { x: Math.round(a.x - b.x), y: Math.round(a.y - b.y) }
}

/**
 * True when the element is the top element at its own center.
 */
const onTop = (target: Locator) =>
  target.evaluate((node) => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  })

test('positioned elements of two views share the origin of the picture', async ({ page }) => {
  await withPlaced(page, { Count: absoluteAt(PLACE), ClearColor: absoluteAt(OTHER_PLACE) }, async () => {
    const first = placed(page, 'Count').first()
    const second = placed(page, 'ClearColor').first()
    await expect.poll(() => offsetOf(first, picture(page))).toEqual(PLACE)
    expect(await offsetOf(second, picture(page))).toEqual(OTHER_PLACE)
    await expectInside(first, stage(page))
    await expectInside(second, stage(page))
    await expect.poll(() => overflowOf(stage(page))).toEqual({ high: false, wide: false })
  })
})

test('a fixed element stays in the stage', async ({ page }) => {
  const style = "position: 'fixed', top: 0, left: 0"
  await withPlaced(page, { Count: style, ClearColor: absoluteAt(PLACE) }, async () => {
    const fixed = placed(page, 'Count').first()
    await expect.poll(() => offsetOf(fixed, picture(page))).toEqual({ x: 0, y: 0 })
    await expectInside(fixed, stage(page))
  })
})

test('an element far outside the picture does not scroll the page, and the stage scrolls to it', async ({ page }) => {
  await withPlaced(page, { Count: absoluteAt({ x: FAR, y: FAR }), ClearColor: absoluteAt(PLACE) }, async () => {
    const area = stage(page)
    await expect.poll(() => overflowOf(area)).toEqual({ high: true, wide: true })
    expect(
      await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth > window.innerWidth,
        high: document.documentElement.scrollHeight > window.innerHeight,
      })),
    ).toEqual({ wide: false, high: false })
    await area.evaluate((node) => {
      node.scrollTop = node.scrollHeight
      node.scrollLeft = node.scrollWidth
    })
    await expectInside(placed(page, 'Count').first(), area)
  })
})

// The last test: its wish changes the product of the server.
test('an element with a high z-index covers no control of the workbench', async ({ page }) => {
  const cover =
    "position: 'fixed', left: -2000, top: -2000, width: 6000, height: 6000, zIndex: 9999, background: '#a00'"
  await withPlaced(page, { Count: cover, ClearColor: absoluteAt(PLACE) }, async () => {
    const pause = control(page, 'Pause').or(control(page, 'Resume'))
    await expect(pause).toBeEnabled()
    expect(await onTop(pause), 'Pause or Resume').toBe(true)
    expect(await onTop(control(page, 'Stop')), 'Stop').toBe(true)
    expect(await onTop(page.getByRole('banner').getByRole('heading')), 'app bar').toBe(true)

    // The undo check of the wish dock.
    const { folders } = (await (
      await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })
    ).json()) as { folders: { scripts: string } }
    const wish = dock(page).getByRole('textbox', { name: 'Wish' })
    await wish.fill('make the color fill flicker')
    await wish.press('Enter')
    await expect(turns(page).last()).toContainText('The color fill flickers.')
    const undo = dock(page).getByRole('button', { name: 'Undo last wish' })
    await expect(undo).toBeEnabled()
    // A hand edit is a later change when the code storage took it.
    const syncs = async (count: number) =>
      (
        (await (
          await fetch(`${BASE}/__wish-box-syncs?path=scripts%2FCount.ts&count=${String(count)}`, {
            signal: AbortSignal.timeout(WAIT_MS),
          })
        ).json()) as { count: number }
      ).count
    const before = await syncs(0)
    await writeFile(join(folders.scripts, 'Count.ts'), '// hand edit\n')
    await syncs(before + 1)
    const check = dock(page).getByText('The undo also removes later changes')
    await undo.click()
    await expect(check).toBeVisible()
    expect(await onTop(check), 'undo check').toBe(true)
    expect(await onTop(dock(page).getByRole('button', { name: 'Undo all' })), 'Undo all').toBe(true)
  })
})
