import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COUNTER_TYPE, IMAGE_TYPE } from '@thrashplay/wishem-sample-product'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

/**
 * Actions 1 to 10 of Step 2 of "The test guide" of the change 1649-edit-component-types.
 * The server `--type-edit` runs a scripted adapter on the sample product. The tests use the page for each action and for
 * each result, send the entities of action 4 through the link, and read the model folder of the product on the disk.
 * One page serves the ten tests, because each action starts from the result of the action before.
 * The expected time of a wait is under 1 second. Each action and each check has the limit WAIT_MS, and each page load has the limit READY_MS.
 * Each test has at most 12 waits (72 seconds), and its limit is 120 seconds.
 */
test.describe.configure({ mode: 'serial' })
test.setTimeout(120_000)
const WAIT_MS = 6_000
const READY_MS = 30_000
const expect = baseExpect.configure({ timeout: WAIT_MS })
test.use({ actionTimeout: WAIT_MS, navigationTimeout: READY_MS })

const BASE = e2eUrl('type-edit')
const LINK = e2eLink('type-edit')
const FIRST_ENTITY = 'e_00000001-0000-4000-8000-000000000000'
const SECOND_ENTITY = 'e_00000002-0000-4000-8000-000000000000'
const FIRST_COMPONENT = 'c_00000001-0000-4000-8000-000000000000'
const SECOND_COMPONENT = 'c_00000002-0000-4000-8000-000000000000'
const IMAGE_ASSET = 'a_00000001-0000-4000-8000-000000000000'
const COUNTER_ASSET = 'a_00000002-0000-4000-8000-000000000000'
const IMAGE_COMPONENT = 'c_00000003-0000-4000-8000-000000000000'
const COUNTER_COMPONENT = 'c_00000004-0000-4000-8000-000000000000'

interface Definition {
  id: string
  label: string
  fields: { id: string; label: string; type: string; requires?: string }[]
}

/**
 * Rejects when `promise` does not settle in `WAIT_MS` ms.
 */
const within = async <T>(name: string, promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout of ${String(WAIT_MS)} ms while waiting for: ${name}`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const productFolder = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { product: string }
    }
  ).folders.product

const definitionFiles = (folder: string): string[] =>
  existsSync(join(folder, 'definitions')) ? readdirSync(join(folder, 'definitions')).sort() : []

// A file that the product is writing can be half-written: the read skips it, and the poll reads again.
const readDefinition = (folder: string, name: string): Definition | undefined => {
  try {
    return JSON.parse(readFileSync(join(folder, 'definitions', name), 'utf8')) as Definition
  } catch {
    return undefined
  }
}

const definitionsOf = (folder: string): Definition[] =>
  definitionFiles(folder)
    .map((name) => readDefinition(folder, name))
    .filter((definition): definition is Definition => definition !== undefined)

const definitionOf = (folder: string, label: string): Definition | undefined =>
  definitionsOf(folder).find((definition) => definition.label === label)

const stateText = (folder: string): string => readFileSync(join(folder, 'state.json'), 'utf8')

const fieldOf = (folder: string, type: string, label: string) =>
  definitionOf(folder, type)?.fields.find((field) => field.label === label)

const panel = (page: Page, label: string) => page.getByRole('region', { name: `Component type ${label}` })
const rowOf = (page: Page, label: string, name: string) =>
  panel(page, label)
    .locator('dt', { hasText: new RegExp(`^${name}$`) })
    .locator('xpath=following-sibling::dd[1]')
const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const entityButton = (page: Page, name: RegExp) => entities(page).getByRole('button', { name })
const toLists = async (page: Page) => {
  if ((await backButton(page).count()) > 0) {
    await backButton(page).click()
  }
  await expect(backButton(page)).toHaveCount(0)
}
const typeButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const backButton = (page: Page) => page.getByRole('button', { name: 'Back to the product panel' })
const newTypeButton = (page: Page) => page.getByRole('button', { name: 'New component type', exact: true })
const state = (page: Page) => page.getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name, exact: true })

/**
 * Fills the form `Add field` of a panel and presses `Add`.
 */
const addField = async (page: Page, type: string, label: string, kind: string, assetType?: string) => {
  const area = panel(page, type)
  await area.getByRole('button', { name: 'Add field', exact: true }).click()
  await area.getByRole('textbox', { name: 'Label', exact: true }).fill(label)
  await area.getByRole('combobox', { name: 'Type', exact: true }).click()
  await page.getByRole('option', { name: kind, exact: true }).click()
  if (assetType !== undefined) {
    await area.getByRole('combobox', { name: 'Asset type', exact: true }).click()
    await page.getByRole('option', { name: assetType, exact: true }).click()
  }
  await area.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(area.getByText(`${label} · ${kind}`, { exact: true })).toBeVisible()
}

/**
 * Makes a type from the product panel and waits for its panel.
 */
const makeType = async (page: Page, label: string) => {
  await newTypeButton(page).click()
  await page.getByRole('textbox', { name: 'Label', exact: true }).fill(label)
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(panel(page, label)).toBeVisible()
}

const usable = async (page: Page) => {
  await backButton(page).click()
  await expect(newTypeButton(page)).toBeVisible()
}

let page: Page
let port: Port
let closeLink: () => void
let folder: string
const errors: string[] = []

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  folder = await productFolder()
  const socket = new WebSocket(LINK)
  const link = await within(
    'the link',
    webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'e2e-type-edit', kind: 'input' }])),
  )
  port = link.ports['e2e-type-edit']
  closeLink = () => {
    link.close()
  }
  page = await browser.newPage({ baseURL: BASE })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(newTypeButton(page)).toBeVisible({ timeout: READY_MS })
})

test.afterAll(async () => {
  closeLink()
  await page.close()
})

test('action 1: New component type makes Player and opens its panel', async () => {
  const before = definitionFiles(folder)
  expect(before).toHaveLength(4)
  await makeType(page, 'Player')
  const area = panel(page, 'Player')
  await expect(rowOf(page, 'Player', 'Fields')).toContainText('No fields')
  await expect(rowOf(page, 'Player', 'Used by')).toHaveText('No entity')
  await expect.poll(() => definitionFiles(folder).length).toBe(5)
  expect(definitionOf(folder, 'Player')?.label).toBe('Player')
})

test('action 2: Add field makes the fields x and title', async () => {
  await addField(page, 'Player', 'x', 'number')
  await addField(page, 'Player', 'title', 'string')
  await expect(rowOf(page, 'Player', 'Fields')).toContainText('x · number')
  await expect(rowOf(page, 'Player', 'Fields')).toContainText('title · string')
  await expect
    .poll(() => definitionOf(folder, 'Player')?.fields.map((field) => `${field.label} · ${field.type}`))
    .toEqual(['x · number', 'title · string'])
})

test('action 3: the fields target (reference) and sprite (asset of Image)', async () => {
  await addField(page, 'Player', 'target', 'reference')
  await addField(page, 'Player', 'sprite', 'asset', 'Image')
  await expect.poll(() => definitionOf(folder, 'Player')?.fields).toHaveLength(4)
  expect(fieldOf(folder, 'Player', 'sprite')).toMatchObject({ type: 'asset', requires: IMAGE_TYPE })
})

test('action 4: two Player entities show their fields in the inspector', async () => {
  const player = definitionOf(folder, 'Player')
  const x = fieldOf(folder, 'Player', 'x')
  if (player === undefined || x === undefined) {
    throw new Error('The type Player has no field x.')
  }
  const entityOf = (id: string, component: string, value: number) => ({
    id,
    enabled: true,
    components: [{ id: component, type: player.id, enabled: true, fields: { [x.id]: value } }],
  })
  const assetOf = (id: string, component: string, type: string) => ({
    id,
    enabled: true,
    components: [{ id: component, type, enabled: true, fields: {} }],
  })
  for (const [type, payload] of [
    ['product/add-entity', { entity: entityOf(FIRST_ENTITY, FIRST_COMPONENT, 10) }],
    ['product/add-entity', { entity: entityOf(SECOND_ENTITY, SECOND_COMPONENT, 20) }],
    ['product/add-asset', { asset: assetOf(IMAGE_ASSET, IMAGE_COMPONENT, IMAGE_TYPE) }],
    ['product/add-asset', { asset: assetOf(COUNTER_ASSET, COUNTER_COMPONENT, COUNTER_TYPE) }],
  ] as const) {
    expect(await within(`the input ${type}`, port.submit({ type, payload }))).toMatchObject({ ok: true })
  }
  await usable(page)
  await expect(entityButton(page, /^Player/)).toHaveCount(2)
  await entityButton(page, /^Player/)
    .first()
    .click()
  const inspector = page.getByRole('region', { name: 'Player' })
  await expect(inspector.getByLabel('x', { exact: true })).toHaveValue('10')
  await expect(inspector.getByLabel('title', { exact: true })).toBeVisible()
  const target = inspector.getByLabel('target', { exact: true })
  // The select of the reference field lists each entity: the two Player entities and the sample entity.
  await expect(target.locator('option:not([disabled])')).toHaveCount(3)
  // The select of the asset field lists the image asset only.
  const sprite = inspector.getByLabel('sprite', { exact: true })
  await expect(sprite.locator('option:not([disabled])')).toHaveCount(1)
})

test('action 5: Remove field x checks the values and removes them', async () => {
  const x = fieldOf(folder, 'Player', 'x')
  await typeButton(page, 'Player').click()
  const area = panel(page, 'Player')
  await expect(area).toBeVisible()
  await area.getByRole('button', { name: 'Remove field x', exact: true }).click()
  await expect(area.getByText('2 entities have a value for x. The values are removed with the field.')).toBeVisible()
  // The store has no input before `Remove`.
  expect(stateText(folder)).toContain(x?.id ?? 'missing')
  await area.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(area.getByText('x · number', { exact: true })).toHaveCount(0)
  await expect.poll(() => fieldOf(folder, 'Player', 'x')).toBeUndefined()
  await expect.poll(() => stateText(folder).includes(x?.id ?? 'missing')).toBe(false)
  await toLists(page)
  await entityButton(page, /^Player/)
    .first()
    .click()
  await expect(page.getByRole('region', { name: 'Player' }).getByLabel('x', { exact: true })).toHaveCount(0)
})

test('action 6: Rename component type Player to Hero', async () => {
  const names = definitionFiles(folder)
  await typeButton(page, 'Player').click()
  const area = panel(page, 'Player')
  await area.getByRole('button', { name: 'Rename', exact: true }).click()
  const box = area.getByRole('textbox', { name: 'Label', exact: true })
  await box.fill('Hero')
  await box.press('Enter')
  await expect(panel(page, 'Hero').getByRole('heading', { name: 'Hero' })).toBeVisible()
  await toLists(page)
  await expect(entityButton(page, /^Hero/)).toHaveCount(2)
  await expect.poll(() => definitionOf(folder, 'Hero')?.label).toBe('Hero')
  expect(definitionFiles(folder)).toEqual(names)
  await entityButton(page, /^Hero/).first().click()
  await expect(page.getByRole('region', { name: 'Hero' })).toBeVisible()
})

test('action 7: Remove component type Hero is refused while entities use it', async () => {
  await typeButton(page, 'Hero').click()
  const area = panel(page, 'Hero')
  await area.getByRole('button', { name: 'Remove component type', exact: true }).click()
  await expect(
    area.getByText('Hero cannot be removed. 2 entities have a Hero component. Remove these components first.'),
  ).toBeVisible()
  expect(definitionOf(folder, 'Hero')).toBeDefined()
})

test('action 8: a script that uses the removed field waits while the product runs', async () => {
  await usable(page)
  await control(page, 'Run').click()
  await expect(state(page)).toHaveText('Running')
  await toLists(page)
  await entityButton(page, /Counter, Color/).click()
  await typeButton(page, 'Color').click()
  const area = panel(page, 'Color')
  await area.getByRole('button', { name: 'Remove field color', exact: true }).click()
  await area.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect.poll(() => definitionOf(folder, 'Color')?.fields).toEqual([])
  await expect(state(page)).toHaveText('Running')
  await usable(page)
  await expect(entityButton(page, /Counter, Color/)).toHaveAccessibleName(/Script waits/)
  await expect(control(page, 'Stop')).toBeVisible()
})

test('action 9: a type that is made and removed while the product runs', async () => {
  await toLists(page)
  await makeType(page, 'Enemy')
  await addField(page, 'Enemy', 'speed', 'number')
  const area = panel(page, 'Enemy')
  await area.getByRole('button', { name: 'Remove component type', exact: true }).click()
  await area.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(area).toHaveCount(0)
  await expect(newTypeButton(page)).toBeFocused()
  await expect(state(page)).toHaveText('Running')
  await expect.poll(() => definitionOf(folder, 'Enemy')).toBeUndefined()
})

test('action 10: a rename to a label that exists is refused', async () => {
  await makeType(page, 'Color2')
  const area = panel(page, 'Color2')
  const names = definitionFiles(folder)
  await area.getByRole('button', { name: 'Rename', exact: true }).click()
  const box = area.getByRole('textbox', { name: 'Label', exact: true })
  await box.fill('Sprite')
  await box.press('Enter')
  await expect(area.getByText('A component type has the label Sprite.')).toBeVisible()
  expect(definitionFiles(folder)).toEqual(names)
  expect(definitionOf(folder, 'Color2')).toBeDefined()
  expect(errors).toEqual([])
})
