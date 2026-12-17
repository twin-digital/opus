import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

/**
 * Entities with a `Position` in the stage of the server `--stage-fit`, in a window of 1500 by 950 pixels.
 * Each test writes the definitions `Position` and `Coin`, the view `Coin`, the state file of the product, and empty
 * views `Count` and `ClearColor`. It restores them.
 * Limits of the longest test (the first): 2 fetches, 1 goto, 1 Run click, 3 coin waits, and 6 box reads of
 * WAIT_MS (10 s each, 13 in all, 130 s), plus 1 READY_MS wait (30 s). The sum is 160 s and the timeout is 300 s.
 * The expected time of each wait is under 2 s.
 */
test.setTimeout(300_000)
const WAIT_MS = 10_000
const READY_MS = 30_000
const MOVE_MS = 10_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS, viewport: { width: 1500, height: 950 } })

const BASE = e2eUrl('stage-fit')
const TOLERANCE = 1
const CLICK_TOLERANCE = 2
const COIN_SIZE = 40
const FAR = 900

const POSITION_TYPE = 'ct_5994c154-8574-4b2e-a8ce-732c5d4c3159'
const X_FIELD = 'fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88'
const Y_FIELD = 'fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5'
const COIN_TYPE = 'ct_c9d52fe8-2109-4560-9dc8-815d7672417a'
const VALUE_FIELD = 'fld_4bed663a-5e55-4796-a816-cd480f49d2b7'

const DEFINITIONS = {
  [POSITION_TYPE]: {
    id: POSITION_TYPE,
    label: 'Position',
    fields: [
      { id: X_FIELD, label: 'x', type: 'number' },
      { id: Y_FIELD, label: 'y', type: 'number' },
    ],
  },
  [COIN_TYPE]: { id: COIN_TYPE, label: 'Coin', fields: [{ id: VALUE_FIELD, label: 'value', type: 'number' }] },
}

const COIN_VIEW = `import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  readonly value: number | undefined
  readonly wishem: ViewTools
}

const Coin = ({ value }: Props) => (
  <div
    data-coin={value}
    style={{ width: ${String(COIN_SIZE)}, height: ${String(COIN_SIZE)}, background: 'currentColor', boxSizing: 'border-box' }}
    onClick={(event) => { event.currentTarget.dataset.at = [event.nativeEvent.offsetX, event.nativeEvent.offsetY].join() }}
  />
)

export default Coin
`

const COIN_VIEW_FILE = `${JSON.stringify({ kind: 'react', componentType: COIN_TYPE, props: { value: VALUE_FIELD } }, null, 2)}\n`
const EMPTY_VIEW = (name: string) => `const ${name} = () => null

export default ${name}
`

interface Place {
  readonly x: number
  readonly y: number
}

interface CoinSpec {
  readonly entity: string
  readonly value: number
  readonly place?: Place
  /**
   * With false, the `Position` component is disabled.
   */
  readonly enabled?: boolean
}

const COMPONENTS: Record<string, { position: string; coin: string }> = {
  'e_313c2cb1-2e9d-44b8-814f-553af8fa1b8c': {
    position: 'c_db5888bf-4f43-43fc-aeee-fe08c6b4082e',
    coin: 'c_42ce0ffc-d0e7-48f7-84ec-b581c33e2568',
  },
  'e_f6c674b0-409b-4fe4-9524-781210f973c1': {
    position: 'c_004d5126-dcd0-441c-a5d1-57293c81c7a2',
    coin: 'c_3b27a970-874c-492d-8891-95ddd38560e7',
  },
  'e_f6ab1fc6-8bca-4958-af22-bbeae81ab5e1': {
    position: 'c_198d9743-6613-42e6-98ea-79a0c802abbc',
    coin: 'c_198d9743-6613-42e6-98ea-79a0c802abbd',
  },
}

const coinEntity = ({ entity, value, place, enabled = true }: CoinSpec) => ({
  id: entity,
  enabled: true,
  components: [
    ...(place === undefined ?
      []
    : [
        {
          id: COMPONENTS[entity].position,
          type: POSITION_TYPE,
          enabled,
          fields: { [X_FIELD]: place.x, [Y_FIELD]: place.y },
        },
      ]),
    { id: COMPONENTS[entity].coin, type: COIN_TYPE, enabled: true, fields: { [VALUE_FIELD]: value } },
  ],
})

const FIRST = 'e_313c2cb1-2e9d-44b8-814f-553af8fa1b8c'
const SECOND = 'e_f6c674b0-409b-4fe4-9524-781210f973c1'
const THIRD = 'e_f6ab1fc6-8bca-4958-af22-bbeae81ab5e1'
const FIRST_PLACE = { x: 200, y: 120 }
const SECOND_PLACE = { x: 210, y: 130 }

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const coin = (page: Page, value: number) => stage(page).locator(`[data-coin='${String(value)}']`)
const picture = (page: Page) => stage(page).locator('> div > div:not([data-stage-outline])')

const folders = async (): Promise<{ product: string; views: string }> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { product: string; views: string }
    }
  ).folders

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox()
  if (box === null) {
    throw new Error('The element has no box.')
  }
  return box
}

/**
 * The offset of the coin from the top left corner of the picture, in game pixels.
 */
const offsetOf = async (page: Page, value: number): Promise<Place> => {
  const a = await boxOf(coin(page, value))
  const b = await boxOf(picture(page))
  const factor = a.width / COIN_SIZE
  return { x: (a.x - b.x) / factor, y: (a.y - b.y) / factor }
}

const expectPlace = (actual: Place, expected: Place) => {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(TOLERANCE)
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(TOLERANCE)
}

/**
 * True when the element is the top element at the center of the overlap of the two coins.
 */
const onTopAtOverlap = (page: Page, top: number, under: number) =>
  page.evaluate(
    ({ top, under }) => {
      const a = document.querySelector(`[data-coin='${String(top)}']`)?.getBoundingClientRect()
      const b = document.querySelector(`[data-coin='${String(under)}']`)?.getBoundingClientRect()
      if (a === undefined || b === undefined) {
        throw new Error('No coin')
      }
      const x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2
      const y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2
      return document.elementFromPoint(x, y)?.closest('[data-coin]')?.getAttribute('data-coin') === String(top)
    },
    { top, under },
  )

/**
 * Writes the definitions, the views, and the state of the product, runs the body with the writer of the state, and
 * restores each written file.
 */
const withCoins = async (
  page: Page,
  coins: readonly CoinSpec[],
  body: (write: (coins: readonly CoinSpec[]) => Promise<void>) => Promise<void>,
) => {
  const { product, views } = await folders()
  const statePath = join(product, 'state.json')
  const definitions = join(product, 'definitions')
  const definitionPaths = Object.keys(DEFINITIONS).map((id) => join(definitions, `${id}.json`))
  const viewPaths = {
    'Coin.tsx': COIN_VIEW,
    'Coin.view.json': COIN_VIEW_FILE,
    'Count.tsx': EMPTY_VIEW('Count'),
    'ClearColor.tsx': EMPTY_VIEW('ClearColor'),
  }
  const originals = new Map<string, string | undefined>()
  for (const path of [statePath, ...Object.keys(viewPaths).map((name) => join(views, name))]) {
    originals.set(path, await readFile(path, 'utf8').catch(() => undefined))
  }
  // A listing, so that a definition file that already exists stays in place.
  await mkdir(definitions, { recursive: true })
  const existing = new Set(await readdir(definitions))
  const write = (list: readonly CoinSpec[]) =>
    writeFile(statePath, `${JSON.stringify({ entities: list.map(coinEntity) }, null, 2)}\n`)
  try {
    for (const [id, definition] of Object.entries(DEFINITIONS)) {
      await writeFile(join(definitions, `${id}.json`), `${JSON.stringify(definition, null, 2)}\n`)
    }
    for (const [name, text] of Object.entries(viewPaths)) {
      await writeFile(join(views, name), text)
    }
    await write(coins)
    await page.goto('/')
    await expect(control(page, 'Run').or(control(page, 'Stop'))).toBeVisible({ timeout: READY_MS })
    if ((await control(page, 'Run').count()) > 0) {
      await control(page, 'Run').click()
    }
    await expect(coin(page, coins[0].value)).toBeVisible()
    await body(write)
  } finally {
    for (const [path, text] of originals) {
      if (text === undefined) {
        await rm(path, { force: true })
      } else {
        await writeFile(path, text)
      }
    }
    for (const path of definitionPaths) {
      if (!existing.has(path.slice(definitions.length + 1))) {
        await rm(path, { force: true })
      }
    }
  }
}

const TWO = [
  { entity: FIRST, value: 1, place: FIRST_PLACE },
  { entity: SECOND, value: 2, place: SECOND_PLACE },
]

test('two placed coins are at their positions and the second is on top', async ({ page }) => {
  await withCoins(page, [...TWO, { entity: THIRD, value: 3 }], async () => {
    await expect(coin(page, 2)).toBeVisible()
    expectPlace(await offsetOf(page, 1), FIRST_PLACE)
    expectPlace(await offsetOf(page, 2), SECOND_PLACE)
    expect(await onTopAtOverlap(page, 2, 1)).toBe(true)
    // The view of `Coin.tsx` has no `position` style.
    expect(await readFile(join((await folders()).views, 'Coin.tsx'), 'utf8')).not.toContain('position')
    // The entity with no `Position` draws in the flow at the origin.
    await expect(coin(page, 3)).toBeVisible()
    expectPlace(await offsetOf(page, 3), { x: 0, y: 0 })
  })
})

test('a new value of x in the state file moves the box', async ({ page }) => {
  await withCoins(page, TWO, async (write) => {
    await expect(coin(page, 2)).toBeVisible()
    expectPlace(await offsetOf(page, 1), FIRST_PLACE)
    await write([{ entity: FIRST, value: 1, place: { x: 260, y: FIRST_PLACE.y } }, TWO[1]])
    await expect.poll(async () => Math.round((await offsetOf(page, 1)).x), { timeout: MOVE_MS }).toBe(260)
    expectPlace(await offsetOf(page, 1), { x: 260, y: FIRST_PLACE.y })
    expectPlace(await offsetOf(page, 2), SECOND_PLACE)
  })
})

test('a coin far to the right scales the picture and a click reads a game position', async ({ page }) => {
  await withCoins(page, [{ entity: FIRST, value: 1, place: { x: FAR, y: FIRST_PLACE.y } }], async () => {
    // The picture scales after the first layout: wait until the coin fits in the stage.
    await expect
      .poll(
        async () => {
          const [coinBox, stageBox] = [await boxOf(coin(page, 1)), await boxOf(stage(page))]
          return coinBox.x + coinBox.width <= stageBox.x + stageBox.width
        },
        { timeout: MOVE_MS },
      )
      .toBe(true)
    const box = await boxOf(coin(page, 1))
    const factor = box.width / COIN_SIZE
    expect(factor).toBeLessThan(1)
    const at = { x: 12, y: 25 }
    await page.mouse.click(box.x + at.x * factor, box.y + at.y * factor)
    await expect(coin(page, 1)).toHaveAttribute('data-at', /,/)
    const [x, y] = ((await coin(page, 1).getAttribute('data-at')) ?? '').split(',').map(Number)
    expect(Math.abs(x - at.x)).toBeLessThanOrEqual(CLICK_TOLERANCE)
    expect(Math.abs(y - at.y)).toBeLessThanOrEqual(CLICK_TOLERANCE)
  })
})

test('a disabled Position puts the view in the flow at the origin', async ({ page }) => {
  await withCoins(page, TWO, async (write) => {
    await expect(coin(page, 2)).toBeVisible()
    expectPlace(await offsetOf(page, 2), SECOND_PLACE)
    await write([TWO[0], { ...TWO[1], enabled: false }])
    await expect.poll(async () => Math.round((await offsetOf(page, 2)).x), { timeout: MOVE_MS }).toBe(0)
    expectPlace(await offsetOf(page, 2), { x: 0, y: 0 })
    expectPlace(await offsetOf(page, 1), FIRST_PLACE)
  })
})
