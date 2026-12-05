import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// A game that is taller than the stage, after long replies, in a window of 1500 by 950 pixels.
// The server `--wish-box` runs a scripted adapter. The test writes a tall view over the view `Count`, and restores it.
// 6 waits of 20 seconds, and 3 wishes: the timeout is 180 seconds.
test.setTimeout(180_000)
const WAIT_MS = 20_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS, viewport: { width: 1500, height: 950 } })

const BASE = 'http://127.0.0.1:4198'
const GAME_HEIGHT = 480
const GAME_WIDTH = 900
// `--dock-max-height` at the window height 950: `min(26rem, 50vh)`.
const DOCK_MAX = 416
const STAGE_MIN = 240

const TALL_VIEW = `import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  count: number | undefined
  wishem: ViewTools
}

const Count = ({ count }: Props) =>
  count === undefined ? null : (
    <div
      data-game
      tabIndex={0}
      style={{ position: 'relative', width: ${String(GAME_WIDTH)}, height: ${String(GAME_HEIGHT)}, background: '#223' }}
      onKeyDown={(event) => {
        event.preventDefault()
        event.currentTarget.dataset.keys = String(Number(event.currentTarget.dataset.keys ?? 0) + 1)
      }}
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

test('a game that is taller than the stage stays reachable after long replies', async ({ page }) => {
  const path = join(await folderOfViews(), 'Count.tsx')
  const original = await readFile(path, 'utf8')
  try {
    await writeFile(path, TALL_VIEW)
    await page.goto('/')
    await control(page, 'Run').click()
    await expect(run(page).getByRole('status')).toHaveText('Running')
    await control(page, 'Pause').click()
    await expect(run(page).getByRole('status')).toHaveText('Paused')
    const game = stage(page).locator('[data-game]')
    await expect(game).toBeVisible()

    for (let index = 1; index <= 3; index += 1) {
      const box = dock(page).getByRole('textbox', { name: 'Wish' })
      await box.fill('make a long reply')
      await box.press('Enter')
      await expect(turns(page)).toHaveCount(index)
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
    const before = await area.evaluate((node) => node.scrollTop)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowUp')
    await expect(game).toHaveAttribute('data-keys', '2')
    expect(await area.evaluate((node) => node.scrollTop)).toBe(before)
  } finally {
    await writeFile(path, original)
  }
})
