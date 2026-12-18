/**
 * Steps 5 and 6 of "The test guide" of the change 2057-trial-game-3x-scale, on a fresh copy of the project of
 * `@thrashplay/wishem-trial-game`. The server `--tasks` runs the copy. The window is 3000 x 1800 pixels, so the
 * workbench does not scale the stage down.
 *
 * Limits: the start of the server is expected under 10 s, and each other wait under 1 s. The timeout of a wait is 3 times
 * its expected time or more. The longest test has fewer than 30 waits of 10 s.
 */
import { cp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import type { Page } from '@playwright/test'
import { within } from './bytes-support.js'
import { expect, test, type Tasks } from './tasks-support.js'

const WAIT_MS = 10_000
const MOVE_MS = 20_000
// The step of the formation is expected within 30 s: 9 steps to the edge, 10 ticks each, at 50 ms.
const DROP_MS = 90_000
const TEST_MS = 300_000
// The stage of the game in pixels of the art, at the scale 1.
const STAGE_SIZE = { width: 608, height: 688 }

test.use({ viewport: { width: 3000, height: 1800 }, actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })

const project = join(import.meta.dirname, '..', '..', 'trial-game', 'project')

interface Slot {
  name: string
  width: number
  height: number
}

/**
 * Copies the project of the trial game to the folder of the test. The server of the workbench takes the views from
 * `product/views`, and the project keeps its React views in `product/views/react`.
 */
const copyProject = async (tasks: Tasks) => {
  await cp(project, tasks.folder, {
    recursive: true,
    filter: (path) => !/[\\/](\.wishem|node_modules|build)$/.test(path),
  })
  const views = join(tasks.folder, 'product', 'views')
  const react = join(views, 'react')
  await rename(react, join(tasks.folder, 'product', 'react-views'))
  await rm(views, { recursive: true, force: true })
  await rename(join(tasks.folder, 'product', 'react-views'), views)
}

const slotsOf = async (): Promise<Slot[]> =>
  (JSON.parse(await readFile(join(project, 'asset-slots.json'), 'utf8')) as { slots: Slot[] }).slots

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })

interface Sprite {
  left: number
  top: number
  width: number
  height: number
  /**
   * The size on the screen.
   */
  screen: { width: number; height: number }
  src: string
  /**
   * The color of the center pixel, as `r,g,b,a`.
   */
  color: string
}

/**
 * Each image of the stage with its place in pixels of the art, its size on the screen, and its center color.
 */
const spritesOf = (page: Page): Promise<Sprite[]> =>
  within(
    'the images of the stage',
    stage(page).evaluate((node) =>
      [...node.querySelectorAll('img')].map((image) => {
        const rect = image.getBoundingClientRect()
        // Only the pieces of 64 by 64 pixels need a color: the floor has hundreds of tiles.
        let pixel: number[] = []
        if (image.naturalWidth >= 64) {
          const canvas = document.createElement('canvas')
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const context = canvas.getContext('2d')
          context?.drawImage(image, 0, 0)
          pixel = [...(context?.getImageData(image.naturalWidth >> 1, image.naturalHeight >> 1, 1, 1).data ?? [])]
        }
        return {
          left: parseFloat(image.style.left),
          top: parseFloat(image.style.top),
          width: parseFloat(image.style.width),
          height: parseFloat(image.style.height),
          screen: { width: rect.width, height: rect.height },
          src: image.getAttribute('src') ?? '',
          color: [...pixel].join(','),
        }
      }),
    ),
    WAIT_MS,
  )

const size = (sprite: Sprite, width: number, height: number) => sprite.width === width && sprite.height === height

/**
 * The pieces of the stage, by the size of their art slot.
 */
const piecesOf = (sprites: Sprite[], slots: Slot[]) => {
  const of = (name: string) => {
    const slot = slots.find((entry) => entry.name === name)
    if (slot === undefined) {
      throw new Error(`No slot ${name}`)
    }
    return sprites.filter((sprite) => size(sprite, slot.width, slot.height))
  }
  const big = of('player-ship')
  const player = big.reduce<Sprite | undefined>(
    (best, sprite) => (best && best.top > sprite.top ? best : sprite),
    undefined,
  )
  return {
    player,
    // The enemies and the explosion have the size of the ship. An enemy is above the ship.
    enemies: big.filter((sprite) => player !== undefined && sprite.top < player.top - 2),
    playerShots: of('player-shot'),
    blocks: of('shield-block'),
  }
}

const startGame = async (page: Page, tasks: Tasks) => {
  await copyProject(tasks)
  await tasks.start()
  await page.goto('/')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true')
  await control(page, 'Run').click()
  await expect(status(page)).toHaveText('Running')
  await expect(stage(page).locator('img').first()).toBeVisible()
}

/**
 * Moves the player ship until its center (in pixels of the art) is within `tolerance` of the target. The game reads a key
 * at a tick and the ship keeps moving for some ticks after a key release, so a far move holds the key until the ship is
 * near, and a near move nudges the key for one step. After each move the test waits until the ship is still.
 */
const moveTo = async (page: Page, slots: Slot[], target: () => Promise<number>, tolerance = 14) => {
  const deadline = Date.now() + MOVE_MS
  const trail: string[] = []
  const centerOf = async () => {
    const { player } = piecesOf(await spritesOf(page), slots)
    if (player === undefined) {
      throw new Error('No player ship on the stage')
    }
    return player.left + player.width / 2
  }
  while (Date.now() < deadline) {
    const start = await centerOf()
    const delta = (await target()) - start
    trail.push(`${String(start)}>${String(delta)}`)
    if (Math.abs(delta) <= tolerance) {
      return
    }
    const key = delta > 0 ? 'ArrowRight' : 'ArrowLeft'
    if (Math.abs(delta) > 120) {
      // A far move ends 60 pixels before the target: the ship keeps moving after the release.
      await page.keyboard.down(key)
      try {
        while (Date.now() < deadline && Math.abs((await target()) - (await centerOf())) >= 60) {
          // The loop reads the ship again.
        }
      } finally {
        await page.keyboard.up(key)
      }
      await afterTicks(page, 8)
      continue
    }
    // A near move runs one tick for each step of the ship (10 pixels) while the game is paused.
    await page.keyboard.press('Control+p')
    await expect(status(page)).toHaveText('Paused')
    await page.keyboard.down(key)
    try {
      for (let step = 0; step < Math.round(Math.abs(delta) / 10); step += 1) {
        const tick = await tickOf(page)
        await expect(control(page, 'Step')).not.toHaveAttribute('aria-disabled', 'true')
        await page.keyboard.press('F10')
        await expect.poll(() => tickOf(page), { timeout: WAIT_MS, intervals: [10] }).toBeGreaterThan(tick)
      }
    } finally {
      await page.keyboard.up(key)
    }
    await control(page, 'Resume').click()
    await expect(status(page)).toHaveText('Running')
    await stage(page).click({ position: { x: 4, y: 4 } })
  }
  throw new Error(`The ship did not reach its place: ${trail.join(' ')}`)
}

const tickOf = async (page: Page) =>
  Number(/TICK (\d+)/i.exec(await within('the tick readout', run(page).innerText(), WAIT_MS))?.[1])

/**
 * Waits for `count` more ticks of the game (a tick is 50 ms).
 */
const afterTicks = async (page: Page, count: number) => {
  const start = await tickOf(page)
  await expect.poll(() => tickOf(page), { timeout: WAIT_MS, intervals: [10] }).toBeGreaterThanOrEqual(start + count)
}

// The game reads the key at a tick (50 ms): the key stays down for 3 ticks.
const tapSpace = async (page: Page) => {
  await page.keyboard.down('Space')
  try {
    await afterTicks(page, 3)
  } finally {
    await page.keyboard.up('Space')
  }
}

/**
 * Holds Space for 3 ticks and waits until the shot of the player leaves the stage. A near target takes the shot in 3 ticks.
 */
const fire = async (page: Page, slots: Slot[]) => {
  await tapSpace(page)
  await expect.poll(async () => piecesOf(await spritesOf(page), slots).playerShots.length, { timeout: MOVE_MS }).toBe(0)
}

test('step 5: the stage is as large as the art, and the game plays', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const slots = await slotsOf()
  await startGame(page, tasks)
  await run(page).getByRole('button', { name: 'Larger stage', exact: true }).click()
  await stage(page).click({ position: { x: 4, y: 4 } })

  // The stage is as large as its art, in screen pixels: the first box around the images that has a size.
  const first = await spritesOf(page)
  const container = await within(
    'the size of the stage',
    stage(page).evaluate((node) => {
      let box = node.querySelector('img')?.parentElement
      while (box?.getBoundingClientRect().width === 0) {
        box = box.parentElement
      }
      const rect = box?.getBoundingClientRect()
      return { width: rect?.width ?? 0, height: rect?.height ?? 0 }
    }),
    WAIT_MS,
  )
  expect(container).toEqual(STAGE_SIZE)
  expect(piecesOf(first, slots).enemies).toHaveLength(21)
  const blocks = piecesOf(first, slots).blocks.length
  expect(blocks).toBe(18)

  // The formation steps and drops.
  const topOf = async () => {
    const { enemies } = piecesOf(await spritesOf(page), slots)
    return {
      left: Math.min(...enemies.map((enemy) => enemy.left)),
      top: Math.min(...enemies.map((enemy) => enemy.top)),
    }
  }
  const seen = await topOf()
  await expect.poll(async () => (await topOf()).left !== seen.left, { timeout: WAIT_MS }).toBe(true)
  await expect.poll(async () => (await topOf()).top > seen.top, { timeout: DROP_MS }).toBe(true)

  // The ship moves.
  const start = piecesOf(first, slots).player
  await page.keyboard.down('ArrowLeft')
  await expect
    .poll(async () => (piecesOf(await spritesOf(page), slots).player?.left ?? 0) < (start?.left ?? 0) - 40, {
      timeout: WAIT_MS,
    })
    .toBe(true)
  await page.keyboard.up('ArrowLeft')

  // A shot rises, from a place between two shields, so that no block stops it in the first ticks.
  const lefts = piecesOf(await spritesOf(page), slots)
    .blocks.map((block) => [block.left, block.left + block.width] as const)
    .toSorted((a, b) => a[0] - b[0])
  const gapAt = lefts.findIndex((block, index) => index > 0 && block[0] - (lefts[index - 1]?.[1] ?? 0) > 20)
  const gap = ((lefts[gapAt - 1]?.[1] ?? 0) + (lefts[gapAt]?.[0] ?? 0)) / 2
  expect(gapAt).toBeGreaterThan(0)
  await moveTo(page, slots, () => Promise.resolve(gap), 5)
  await tapSpace(page)
  const tops: number[] = []
  await expect
    .poll(
      async () => {
        const top = piecesOf(await spritesOf(page), slots).playerShots.at(0)?.top
        if (top !== undefined && top !== tops.at(-1)) {
          tops.push(top)
        }
        return tops.length >= 2 && (tops.at(-1) ?? 0) < (tops[0] ?? 0)
      },
      { timeout: WAIT_MS, intervals: [10] },
    )
    .toBe(true)
  await expect.poll(async () => piecesOf(await spritesOf(page), slots).playerShots.length).toBe(0)

  // A shot hits a shield block: the third hit removes it.
  const target = piecesOf(await spritesOf(page), slots).blocks.reduce((best, block) =>
    best.top > block.top ? best : block,
  )
  const hitsOn = async () =>
    piecesOf(await spritesOf(page), slots).blocks.find(
      (block) => block.left === target.left && block.top === target.top,
    )
  // A tap can fire two shots, and a block takes 3 hits: a few taps remove it. A slow run can fire 3 shots in one tap.
  let taps = 0
  while (taps < 8 && (await hitsOn()) !== undefined) {
    await moveTo(page, slots, () => Promise.resolve(target.left + target.width / 2), 5)
    await fire(page, slots)
    taps += 1
  }
  await expect.poll(async () => (await hitsOn()) === undefined, { timeout: WAIT_MS }).toBe(true)

  // A shot removes an enemy, from a place that has no shield block.
  const clear = async () => {
    const pieces = piecesOf(await spritesOf(page), slots)
    const free = pieces.enemies.filter(
      (enemy) =>
        !pieces.blocks.some(
          (block) =>
            block.left < enemy.left + enemy.width / 2 + 6 &&
            block.left + block.width > enemy.left + enemy.width / 2 - 6,
        ),
    )
    return free.at(0)
  }
  const enemiesBefore = piecesOf(await spritesOf(page), slots).enemies.length
  await moveTo(page, slots, async () => {
    const enemy = await clear()
    return enemy === undefined ? 300 : enemy.left + enemy.width / 2
  })
  await fire(page, slots)
  await expect
    .poll(async () => piecesOf(await spritesOf(page), slots).enemies.length, { timeout: MOVE_MS })
    .toBeLessThan(enemiesBefore)
})

test('step 6: a new PNG file of enemy-b changes only the enemies of the middle row', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const slots = await slotsOf()
  const slot = slots.find((entry) => entry.name === 'enemy-b')
  if (slot === undefined) {
    throw new Error('The manifest has no slot enemy-b')
  }
  await startGame(page, tasks)

  // The enemies of each row, from the top: their colors. The frame of the formation changes the colors of a row.
  const rows = async () => {
    const { enemies } = piecesOf(await spritesOf(page), slots)
    const tops = [...new Set(enemies.map((enemy) => enemy.top))].toSorted((a, b) => a - b)
    return tops.map((top) => [...new Set(enemies.filter((enemy) => enemy.top === top).map((enemy) => enemy.color))])
  }
  const before = await rows()
  expect(before).toHaveLength(3)
  const color = [12, 200, 34, 255]
  expect(before.flat()).not.toContain(color.join(','))
  for (const name of ['enemy-b', 'enemy-b-2', 'enemy-b-3', 'enemy-b-4']) {
    await writeFile(
      join(tasks.folder, 'product', 'model', 'assets', `${name}.png`),
      png(slot.width, slot.height, color),
    )
  }
  await expect.poll(async () => (await rows())[1]?.join(';'), { timeout: WAIT_MS }).toBe(color.join(','))
  const after = await rows()
  expect(after[0]).not.toContain(color.join(','))
  expect(after[2]).not.toContain(color.join(','))
})

/**
 * A PNG file of one color.
 */
const png = (width: number, height: number, color: number[]) => {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 6, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => color).flat())])
  const raw = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
