import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { within } from './bytes-support.js'
import { selectedTab, selectTab } from './select-tab.js'

/**
 * The selection on the stage (change `1670-stage-click-selects-entity`): the steps 1 to 7 of the test guide of the
 * milestone `manual-game-creation-r1`. The server `--stage-select` runs the fixture `stage-select`: the entity Player
 * (`Player` with the button `Jump`, and `Badge`) and the entity Coin (`Coin` and `Position` at 200, 120). Each test
 * starts its own run, so the count of `Jump` starts at 0 in each test.
 *
 * Each wait has its own limit of 10 seconds, with 5 times the expected time (under 2 seconds) or more.
 */
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 10_000
// The longest test has about 35 waits. 40 waits of 10 seconds and 60 seconds more give 460 seconds.
const MAX_WAITS = 40
test.setTimeout(MAX_WAITS * WAIT_MS + 60_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const COIN_SIZE = 40
const COIN_X = 200
const MOVED_X = 260
// The limit of a difference of two measures of a box, in pixels.
const TOLERANCE = 0.5
const RING_TOLERANCE = 1.5
const PLAYER_ROW = /^Player, Badge/
const COIN_ROW = /^Coin, Position/

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const toggle = (page: Page) => run(page).getByRole('button', { name: 'Selection outline', exact: true })
const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const wishBox = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })
const row = (page: Page, name: RegExp) =>
  page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name })
const coin = (page: Page) => stage(page).locator('[data-coin]')
const jump = (page: Page) => stage(page).getByRole('button', { name: 'Jump', exact: true })
const jumps = (page: Page) => stage(page).locator('p', { hasText: /^Jumps \d+$/ })
const badge = (page: Page) => stage(page).locator('p', { hasText: /^Hero$/ })
const picture = (page: Page) => stage(page).locator('> div > div:not([data-stage-outline])')
const rings = (page: Page) => stage(page).locator('[data-stage-outline] [data-outline-ring]')
const field = (page: Page, group: string, name: string) =>
  page.getByRole('group', { name: new RegExp(`^${group} c_`) }).getByRole('textbox', { name, exact: true })

interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const boxOf = async (locator: Locator, name: string): Promise<Box> => {
  const box = await within(`the box of ${name}`, locator.boundingBox(), WAIT_MS)
  if (box === null) {
    throw new Error(`${name} has no box.`)
  }
  return box
}

/**
 * Waits for two animation frames, so that a ring that must not show has had its frames.
 */
const frames = (page: Page) =>
  within(
    'two animation frames',
    page.evaluate(
      () =>
        new Promise<void>((done) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              done()
            })
          })
        }),
    ),
    WAIT_MS,
  )

/**
 * True when `outer` holds `inner`, with a slack of `RING_TOLERANCE` pixels.
 */
const holds = (outer: Box, inner: Box) =>
  inner.x >= outer.x - RING_TOLERANCE &&
  inner.y >= outer.y - RING_TOLERANCE &&
  inner.x + inner.width <= outer.x + outer.width + RING_TOLERANCE &&
  inner.y + inner.height <= outer.y + outer.height + RING_TOLERANCE

const altClick = (target: Locator, position?: { x: number; y: number }) =>
  target.click({ modifiers: ['Alt'], ...(position && { position }) })

const start = async (page: Page) => {
  await page.goto('/')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true')
  await control(page, 'Run').click()
  await expect(status(page)).toHaveText('Running')
  await expect(coin(page)).toBeVisible()
  await expect(jumps(page)).toHaveText('Jumps 0')
}

test.afterEach(async ({ page }) => {
  // The stop is for a test that failed while the product runs.
  const stop = control(page, 'Stop')
  if ((await stop.count()) > 0) {
    await stop.click({ timeout: WAIT_MS }).catch(() => undefined)
  }
})

test('steps 1 to 3: Alt+click selects the coin and the player with no input for the game, and the rings follow', async ({
  page,
}) => {
  await start(page)

  // Step 1: Alt+click on the coin.
  await altClick(coin(page))
  await expect(row(page, COIN_ROW)).toHaveAttribute('aria-current', 'true')
  await expect(field(page, 'Coin', 'value')).toBeVisible()
  await expect(rings(page)).toHaveCount(1)
  const ring = await boxOf(rings(page).first(), 'the ring of the coin')
  expect(holds(ring, await boxOf(coin(page), 'the coin'))).toBe(true)

  // Step 2: Alt+click on the button `Jump` sends no event and keeps the focus. A click with no key sends one.
  await wishBox(page).click()
  await expect(wishBox(page)).toBeFocused()
  await altClick(jump(page))
  await expect(row(page, PLAYER_ROW)).toHaveAttribute('aria-current', 'true')
  await expect(field(page, 'Player', 'jumps')).toBeVisible()
  await expect(wishBox(page)).toBeFocused()
  await expect(jumps(page)).toHaveText('Jumps 0')
  await jump(page).click()
  // The inputs of `play` keep their order: an event of the Alt+click would give `Jumps 2`.
  await expect(jumps(page)).toHaveText('Jumps 1')
  await expect(row(page, PLAYER_ROW)).toHaveAttribute('aria-current', 'true')

  // Step 3: one ring around each view of the player, and none around the coin.
  await expect(rings(page)).toHaveCount(2)
  const found = [await boxOf(rings(page).nth(0), 'the first ring'), await boxOf(rings(page).nth(1), 'the second ring')]
  const text = await boxOf(jumps(page), 'the text Jumps')
  const button = await boxOf(jump(page), 'the button Jump')
  const hero = await boxOf(badge(page), 'the text of the badge')
  const around = (inner: readonly Box[]) => found.findIndex((outer) => inner.every((box) => holds(outer, box)))
  const playerRing = around([text, button])
  const badgeRing = around([hero])
  expect(playerRing).toBeGreaterThanOrEqual(0)
  expect(badgeRing).toBeGreaterThanOrEqual(0)
  expect(playerRing).not.toBe(badgeRing)
  const coinBox = await boxOf(coin(page), 'the coin')
  expect(found.some((outer) => holds(outer, coinBox))).toBe(false)
})

test('step 4: a selection from the entity list gives the ring, and the ring follows the coin', async ({ page }) => {
  await start(page)
  await row(page, COIN_ROW).click()
  await expect(rings(page)).toHaveCount(1)
  const before = await boxOf(coin(page), 'the coin')
  const factor = before.width / COIN_SIZE

  await field(page, 'Position', 'x').fill(String(MOVED_X))
  await field(page, 'Position', 'x').press('Enter')
  try {
    const moved = before.x + (MOVED_X - COIN_X) * factor
    await expect.poll(async () => (await boxOf(coin(page), 'the coin')).x).toBeGreaterThan(moved - RING_TOLERANCE)
    const after = await boxOf(coin(page), 'the coin')
    expect(Math.abs(after.x - moved)).toBeLessThanOrEqual(RING_TOLERANCE)
    // The ring has its frame of animation to follow.
    await expect.poll(async () => holds(await boxOf(rings(page).first(), 'the ring'), after)).toBe(true)
  } finally {
    await field(page, 'Position', 'x').fill(String(COIN_X))
    await field(page, 'Position', 'x').press('Enter')
    await expect.poll(async () => (await boxOf(coin(page), 'the coin')).x).toBeLessThan(before.x + RING_TOLERANCE)
  }
})

test('step 5: Selection outline hides the rings, keeps the picture, still selects, and survives a reload', async ({
  page,
}) => {
  await start(page)
  await row(page, COIN_ROW).click()
  await expect(rings(page)).toHaveCount(1)
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  const coinOn = await boxOf(coin(page), 'the coin')
  const pictureOn = await boxOf(picture(page), 'the picture')

  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(rings(page)).toHaveCount(0)
  const coinOff = await boxOf(coin(page), 'the coin')
  const pictureOff = await boxOf(picture(page), 'the picture')
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(coinOff[key] - coinOn[key])).toBeLessThanOrEqual(TOLERANCE)
    expect(Math.abs(pictureOff[key] - pictureOn[key])).toBeLessThanOrEqual(TOLERANCE)
  }

  // Alt+click still selects.
  await altClick(jump(page))
  await expect(row(page, PLAYER_ROW)).toHaveAttribute('aria-current', 'true')
  await frames(page)
  await expect(rings(page)).toHaveCount(0)

  // The product stops, so that the page starts from the stopped state after the reload.
  await control(page, 'Stop').click()
  await expect(status(page)).toHaveText('Stopped')
  await page.reload()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true')
  await control(page, 'Run').click()
  await expect(coin(page)).toBeVisible()
  await altClick(coin(page))
  await expect(row(page, COIN_ROW)).toHaveAttribute('aria-current', 'true')
  await frames(page)
  await expect(rings(page)).toHaveCount(0)

  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(rings(page)).toHaveCount(1)
})

test('step 6: Alt+click selects while play is paused, and a click with no key still sends', async ({ page }) => {
  await start(page)
  await control(page, 'Pause').click()
  await expect(status(page)).toHaveText('Paused')
  await altClick(coin(page))
  await expect(row(page, COIN_ROW)).toHaveAttribute('aria-current', 'true')
  await jump(page).click()
  await expect(jumps(page)).toHaveText('Jumps 1')
  await expect(row(page, COIN_ROW)).toHaveAttribute('aria-current', 'true')
  await expect(row(page, PLAYER_ROW)).not.toHaveAttribute('aria-current', 'true')
})

test('step 7: Alt+click on the coin shows the tab Game, and a free place changes nothing', async ({ page }) => {
  await start(page)
  await selectTab(page, 'Packages')
  expect(await selectedTab(page)).toBe('Packages')
  await altClick(coin(page))
  await expect.poll(() => selectedTab(page)).toBe('Game')
  await expect(row(page, COIN_ROW)).toHaveAttribute('aria-current', 'true')
  await expect(field(page, 'Coin', 'value')).toBeVisible()

  // A place of the picture that no view covers.
  const area = await boxOf(picture(page), 'the picture')
  await wishBox(page).click()
  await expect(wishBox(page)).toBeFocused()
  await altClick(picture(page), { x: area.width - 8, y: area.height - 8 })
  await frames(page)
  await expect(row(page, COIN_ROW)).toHaveAttribute('aria-current', 'true')
  await expect(wishBox(page)).toBeFocused()
})
