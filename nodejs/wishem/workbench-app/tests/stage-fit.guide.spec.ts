import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

// A game in the stage, in a window of 1500 by 950 pixels: taller than the stage after long replies, short, and with no focus.
// The server `--stage-fit` runs a scripted adapter. Each test writes a view over the view `Count`, and restores it.
// 6 waits of 20 seconds, 3 wishes, and the wait for the Run area (the limit READY_MS, expected under 2 seconds): the timeout is 220 seconds.
test.setTimeout(220_000)
const WAIT_MS = 20_000
const READY_MS = 40_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS, viewport: { width: 1500, height: 950 } })

const BASE = e2eUrl('stage-fit')
const GAME_HEIGHT = 480
const GAME_WIDTH = 900
const SHORT_HEIGHT = 150
const SHORT_WIDTH = 400
// The padding (16 px) and the border (1 px) of the frame, on each side.
const FRAME_EXTRA = 34
// `--dock-max-height` at the window height 950: `min(26rem, 50vh)`.
const DOCK_MAX = 416
const STAGE_MIN = 240

interface GameShape {
  height: number
  width: number
  /**
   * With true, the game takes the focus and handles keys.
   */
  focusable: boolean
}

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

test('a game that is taller than the stage stays reachable after long replies', async ({ page }) => {
  await withView(async () => {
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
    const sizes = await area.evaluate((node) => ({
      overflow: [getComputedStyle(node).overflowX, getComputedStyle(node).overflowY],
      high: node.scrollHeight > node.clientHeight,
      wide: node.scrollWidth > node.clientWidth,
    }))
    expect(sizes).toEqual({ overflow: ['auto', 'auto'], high: true, wide: true })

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
    await openWith(page, { height: SHORT_HEIGHT, width: SHORT_WIDTH, focusable: true })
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
