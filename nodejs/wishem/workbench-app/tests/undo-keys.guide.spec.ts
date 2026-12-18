import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import type { ChangesPart } from '@thrashplay/wishem-agent/changes/change-list'
import type { Model } from '@thrashplay/wishem-core'
import { webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { within } from './bytes-support.js'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

/**
 * Step 5 of "The test guide" of the change 1655-undo-redo: the keys of undo and redo on the page. The server
 * `--stage-select` runs the entity Coin with `Position` at 200, 120. Each test sets `x` to 10 and to 20, so each
 * restored value differs from the value before it (200) and from the value after it (20).
 *
 * Expected times: the open of the link 1 s, the load of the page 3 s, and each other wait under 3 s. Limits: LINK_MS
 * (10 s) for the link, READY_MS (30 s) for the page and the run, and WAIT_MS (10 s) for each other wait. The longest
 * test has about 40 waits: its limit is 600 seconds, more than the sum of the waits.
 */
test.describe.configure({ mode: 'serial' })
const LINK_MS = 10_000
const READY_MS = 30_000
const WAIT_MS = 10_000
test.setTimeout(600_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: READY_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const LINK = e2eLink('stage-select')
const X_FIELD = 'fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88'
const Y_FIELD = 'fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5'
const COIN_X = 200
const COIN_SIZE = 40
const COIN_ROW = /^Coin, Position/
const TOLERANCE = 1

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const coin = (page: Page) => stage(page).locator('[data-coin]')
const bar = (page: Page) => page.getByRole('region', { name: 'Changes' })
const undoButton = (page: Page) => bar(page).getByRole('button', { name: /^Undo/ })
const redoButton = (page: Page) => bar(page).getByRole('button', { name: /^Redo/ })
const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' }).getByRole('button')
const field = (page: Page, name: string) =>
  page.getByRole('group', { name: /^Position c_/ }).getByRole('textbox', { name, exact: true })

let link: RemoteLink
let port: RemoteLink['ports'][string]

const changes = () => port.read().changes as ChangesPart
const coinOf = () => (port.read().product as Model).entities[1].components[1]
const partX = () => coinOf().fields[X_FIELD]
const partY = () => coinOf().fields[Y_FIELD]

/**
 * The left edge of the drawn coin, relative to the left edge of the drawn Coin at 200.
 */
const drawnX = async (page: Page): Promise<number> => {
  const box = await within('the box of the coin', coin(page).boundingBox(), WAIT_MS)
  if (box === null) {
    throw new Error('The coin has no box.')
  }
  return box.x
}

/**
 * Sets the box with Enter, takes the focus away from it, and waits until the hub has the new step.
 */
const setField = async (page: Page, name: string, value: number) => {
  const before = changes().last?.seq
  await field(page, name).fill(String(value))
  await field(page, name).press('Enter')
  await field(page, name).blur()
  await expect.poll(() => changes().last?.seq).not.toBe(before)
  const seq = changes().last?.seq as number
  await expect(page.locator('[data-last-seq]')).toHaveAttribute('data-last-seq', String(seq))
  await expect(undoButton(page)).toHaveText('Undo: set ' + name)
  await expect(undoButton(page)).toBeEnabled()
}

const press = async (page: Page, keys: string, done: string) => {
  await page.keyboard.press(keys)
  await expect(bar(page)).toContainText(done)
}

test.beforeAll(async () => {
  const opening = webSocketChannel(new WebSocket(LINK)).then((channel) =>
    openTestLink(channel, [{ id: 'undo-keys', kind: 'input' }]),
  )
  link = await within('open of the link', opening, LINK_MS)
  port = link.ports['undo-keys']
})

test.afterAll(() => {
  link.close()
})

test('Ctrl+Z and Ctrl+Shift+Z after a field edit, Ctrl+Y, and Ctrl+Z in the box', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true', { timeout: READY_MS })
  await control(page, 'Run').click()
  await expect(status(page)).toHaveText('Running', { timeout: READY_MS })
  await expect(coin(page)).toBeVisible({ timeout: READY_MS })
  await entities(page).filter({ hasText: COIN_ROW }).click()
  await expect(field(page, 'x')).toHaveValue(String(COIN_X))
  const base = await drawnX(page)
  const factor =
    (await coin(page)
      .boundingBox()
      .then((box) => box?.width ?? COIN_SIZE)) / COIN_SIZE
  const at = (value: number) => base + (value - COIN_X) * factor

  try {
    await setField(page, 'x', 10)
    await setField(page, 'x', 20)
    await expect.poll(async () => Math.abs((await drawnX(page)) - at(20)) <= TOLERANCE).toBe(true)
    expect(partX()).toBe(20)

    // Ctrl+Z with the focus out of the box: 10 in the inspector, the part, and the stage.
    await press(page, 'Control+Z', 'Undone: set x.')
    await expect(field(page, 'x')).toHaveValue('10')
    expect(partX()).toBe(10)
    await expect.poll(async () => Math.abs((await drawnX(page)) - at(10)) <= TOLERANCE).toBe(true)
    await expect(redoButton(page)).toHaveText('Redo: set x')

    // Ctrl+Shift+Z: 20 again.
    await press(page, 'Control+Shift+Z', 'Redone: set x.')
    await expect(field(page, 'x')).toHaveValue('20')
    expect(partX()).toBe(20)
    await expect.poll(async () => Math.abs((await drawnX(page)) - at(20)) <= TOLERANCE).toBe(true)

    // Ctrl+Y after another undo: 20 again.
    await press(page, 'Control+Z', 'Undone: set x.')
    await expect(field(page, 'x')).toHaveValue('10')
    await press(page, 'Control+Y', 'Redone: set x.')
    await expect(field(page, 'x')).toHaveValue('20')
    expect(partX()).toBe(20)

    // Ctrl+Z in the box changes only its text: the part gets no new action.
    const seen = changes().last?.seq
    const action = changes().action
    await field(page, 'x').click()
    await page.keyboard.press('End')
    await page.keyboard.type('5')
    await expect(field(page, 'x')).toHaveValue('205')
    await page.keyboard.press('Control+Z')
    await expect(field(page, 'x')).not.toHaveValue('205')
    expect(changes().action).toEqual(action)
    expect(changes().last?.seq).toBe(seen)
    expect(partX()).toBe(20)
    await field(page, 'x').fill('20')
    await field(page, 'x').blur()
    await expect(bar(page)).not.toContainText('Not undone.')
    expect(errors).toEqual([])
  } finally {
    try {
      await field(page, 'x').fill(String(COIN_X))
      await field(page, 'x').press('Enter')
      await expect.poll(partX).toBe(COIN_X)
    } finally {
      await control(page, 'Stop').click()
    }
  }
})

test('a new change after an undo disables Redo, and an undo of a new entity removes it', async ({ page }) => {
  await page.goto('/')
  await expect(control(page, 'Run')).not.toHaveAttribute('aria-disabled', 'true', { timeout: READY_MS })
  await control(page, 'Run').click()
  await expect(status(page)).toHaveText('Running', { timeout: READY_MS })
  await entities(page).filter({ hasText: COIN_ROW }).click()
  try {
    await setField(page, 'y', 130)
    await setField(page, 'y', 140)
    await press(page, 'Control+Z', 'Undone: set y.')
    await expect(field(page, 'y')).toHaveValue('130')
    await expect(redoButton(page)).toBeEnabled()
    await setField(page, 'y', 150)
    await expect(redoButton(page)).toBeDisabled()
    await expect(redoButton(page)).toHaveText('Redo')
    expect(partY()).toBe(150)

    // An added entity: Ctrl+Z gives the list of before.
    const count = await entities(page).count()
    await page.getByRole('button', { name: 'Create entity', exact: true }).click()
    await expect(entities(page)).toHaveCount(count + 1)
    await expect(undoButton(page)).toHaveText(/^Undo: add /)
    await page.locator('body').evaluate(() => {
      ;(document.activeElement as HTMLElement | null)?.blur()
    })
    await press(page, 'Control+Z', 'Undone: add ')
    await expect(entities(page)).toHaveCount(count)
  } finally {
    try {
      await entities(page).filter({ hasText: COIN_ROW }).click()
      await field(page, 'y').fill('120')
      await field(page, 'y').press('Enter')
      await expect.poll(partY).toBe(120)
    } finally {
      await control(page, 'Stop').click()
    }
  }
})
