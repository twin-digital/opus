// Runs the steps 7 to 14 of the test guide of the change 925-component-field.
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { readLive } from './read-live.js'
import { join } from 'node:path'
import { isEqual, type Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')
const fixture = join(import.meta.dirname, 'fixtures', 'refs')
const modelFolder = join(root, '.e2e-refs-model')
const productFolder = join(root, '.e2e-refs-product')
const writeFolder = join(root, '.e2e-refs-write')
const LINK = e2eLink('refs')

const GENERATOR_ENTITY = 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
const TARGET_FIELD = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'

const SPRITE_OPTION = 'Portrait · c_9d8c7b6a in asset Portrait · a_5f0e1d2c'
const IMAGE_PROBLEM =
  'The reference is not valid: Portrait · c_9d8c7b6a has no field "image" of the type "bytes" that accepts "image/*". Select a different component.'
const MISSING_PROBLEM = `The reference is not valid: no component has the ID ${SPRITE_COMPONENT}. Select a different component.`

/**
 * The limit of each wait: at least 3 times the expected time of less than 1 second.
 */
const WAIT = 8_000

const spritePath = join(productFolder, 'definitions', 'sprite.json')
const productStatePath = join(productFolder, 'state.json')
const modelStatePath = join(modelFolder, 'state.json')

/**
 * Writes a file in one step: a temporary file outside the watched folders, and a rename.
 */
const writeOnce = async (path: string, content: string) => {
  await mkdir(writeFolder, { recursive: true })
  const temporary = join(writeFolder, randomUUID())
  await writeFile(temporary, content)
  await rename(temporary, path)
}

const fixtureFile = (...parts: string[]) => readFile(join(fixture, ...parts), 'utf8')

interface StateFile {
  entities: { id: string; components: { fields: Record<string, unknown> }[] }[]
  assets?: unknown[]
}

/**
 * The value of the field `target` in the `state.json` of the workbench model, or `'no value'`.
 */
const targetInFile = async (): Promise<unknown> => {
  const state = JSON.parse(await readLive(modelStatePath)) as StateFile
  return (
    state.entities.find((entity) => entity.id === GENERATOR_ENTITY)?.components[0]?.fields[TARGET_FIELD] ?? 'no value'
  )
}

const assetsInFile = async (): Promise<number> =>
  ((JSON.parse(await readLive(productStatePath)) as StateFile).assets ?? []).length

/**
 * Runs the checks again until each one holds, for at most `WAIT` ms. One call is one wait.
 */
const settled = (check: () => Promise<void>) => expect(check).toPass({ timeout: WAIT, intervals: [25, 50, 100, 250] })

const target = (page: Page) => page.getByRole('combobox', { name: 'target' })
const shownOption = (page: Page) => target(page).locator('option:checked').textContent()
const reasonLines = (page: Page) => page.locator('p[id$="-problem"]').allTextContents()

let linkClient: { close: () => void; port: Port; applied: RecordedInput[] } | undefined

const connect = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'e2e-refs', kind: 'input' }])
  const port = link.ports['e2e-refs']
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  linkClient = {
    close: () => {
      link.close()
    },
    port,
    applied,
  }
  return linkClient
}

/**
 * Gives a promise its own time limit, below the test timeout.
 */
const within = async <T>(name: string, promise: Promise<T>, ms = WAIT) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timeout of ${ms} ms while waiting for: ${name}`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Writes the fixture files again and waits until the hub holds them.
 */
const restore = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [
    { id: 'e2e-refs-reset', kind: 'input' },
  ])
  const port = link.ports['e2e-refs-reset']
  try {
    const modelState = await fixtureFile('model', 'state.json')
    const productState = await fixtureFile('product', 'state.json')
    await writeOnce(spritePath, await fixtureFile('product', 'definitions', 'sprite.json'))
    await writeOnce(productStatePath, productState)
    await writeOnce(modelStatePath, modelState)
    const wanted = JSON.parse(productState) as { entities: unknown; assets: unknown }
    const wantedModel = JSON.parse(modelState) as { entities: unknown }
    await expect(() => {
      const store = port.read().store as Model
      const product = port.read().product as Model | undefined
      expect(isEqual(store.entities, wantedModel.entities)).toBe(true)
      expect(isEqual(product?.entities, wanted.entities)).toBe(true)
      expect(isEqual(product?.assets, wanted.assets)).toBe(true)
      const sprite = product?.definitions.find((definition) => definition.label === 'Portrait')
      expect(sprite?.fields[0]?.label).toBe('image')
    }).toPass({ timeout: WAIT, intervals: [25, 50, 100, 250] })
  } finally {
    link.close()
  }
}

test.afterEach(async () => {
  linkClient?.close()
  linkClient = undefined
  await restore()
})

test('does the steps 7 to 14: a component field shows its options and its reason', async ({ page }) => {
  test.setTimeout(110_000)
  const { port, applied } = await connect()

  // Step 7: the select Model is at Product, and the list has the sample entity.
  await page.goto('/')
  await settled(async () => {
    await expect(page.getByRole('combobox', { name: 'Model' })).toHaveText('Game', { timeout: 100 })
    await expect(page.getByRole('button', { name: /^Counter, Color, Caption/ })).toBeVisible({ timeout: 100 })
  })

  // Step 8: the workbench model has the entity Generator, and its row names the asset component.
  await page.getByRole('combobox', { name: 'Model' }).click()
  await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click()
  await settled(async () => {
    await expect(page.getByRole('navigation', { name: 'Entities' }).locator('li button')).toHaveText(
      [/^AppBar/, /^Generator/],
      { timeout: 100 },
    )
    await expect(page.getByText('Select an entity or an asset to change it.')).toBeVisible({ timeout: 100 })
  })
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Generator/ })
    .click()
  await settled(async () => {
    await expect(target(page)).toHaveValue(SPRITE_COMPONENT, { timeout: 100 })
    expect(await shownOption(page)).toBe(SPRITE_OPTION)
  })
  await expect(page.getByRole('group', { name: /^Generator/ }).getByText('component', { exact: true })).toBeVisible({
    timeout: 100,
  })
  expect(await reasonLines(page)).toEqual([])

  // Step 9: the select has one group Product with one option.
  await expect(target(page).locator('optgroup')).toHaveCount(1, { timeout: 100 })
  await expect(target(page).locator('optgroup')).toHaveAttribute('label', 'Product', { timeout: 100 })
  await expect(target(page).locator('option')).toHaveText([SPRITE_OPTION], { timeout: 100 })

  // Step 10: a rename of the required field in one step keeps the value and shows the reason.
  const sprite = JSON.parse(await fixtureFile('product', 'definitions', 'sprite.json')) as {
    fields: { label: string }[]
  }
  sprite.fields[0].label = 'picture'
  await writeOnce(spritePath, JSON.stringify(sprite))
  await settled(async () => {
    expect(await reasonLines(page)).toEqual([IMAGE_PROBLEM])
    expect(await shownOption(page)).toBe(`${SPRITE_OPTION} (not valid)`)
    await expect(target(page)).toHaveAttribute('aria-invalid', 'true', { timeout: 100 })
  })
  expect(await targetInFile()).toBe(SPRITE_COMPONENT)

  // Step 11: the original label gives the valid state again.
  await writeOnce(spritePath, await fixtureFile('product', 'definitions', 'sprite.json'))
  await settled(async () => {
    expect(await reasonLines(page)).toEqual([])
    expect(await shownOption(page)).toBe(SPRITE_OPTION)
  })

  // Step 12: a removed asset shows the missing state, and a rewind of the removal restores the asset.
  const removed = await within(
    'the result of the removal',
    port.submit({ type: 'product/remove-asset', payload: { asset: ASSET } }),
  )
  expect(removed.ok).toBe(true)
  const removal = applied.find((input) => input.type === 'product/remove-asset')
  await settled(async () => {
    expect(await reasonLines(page)).toEqual([MISSING_PROBLEM])
    expect(await shownOption(page)).toBe('c_9d8c7b6a (not valid)')
    expect(await assetsInFile()).toBe(0)
  })
  expect(await targetInFile()).toBe(SPRITE_COMPONENT)
  const restoredAsset = await within(
    'the result of the rewind of the removal',
    port.submit(hubInputs.rewind((removal?.seq ?? 1) - 1)),
  )
  expect(restoredAsset.ok).toBe(true)
  await settled(async () => {
    expect(await reasonLines(page)).toEqual([])
    expect(await shownOption(page)).toBe(SPRITE_OPTION)
    expect(await assetsInFile()).toBe(1)
  })

  // Step 13: Clear removes the value.
  await page.getByRole('button', { name: 'Clear target', exact: true }).click()
  await settled(async () => {
    await expect(
      page.getByRole('group', { name: /^Generator/ }).locator('span', { hasText: /^no value$/ }),
    ).toBeVisible({ timeout: 100 })
    expect(await reasonLines(page)).toEqual([])
    expect(await targetInFile()).toBe('no value')
  })
  const clear = applied.find((input) => input.type === 'store/clear-field')
  expect(clear).toBeDefined()

  // Step 14: the undo of the clear restores a value that differs from `no value`.
  const undone = await within(
    'the result of the undo of the clear',
    port.submit(hubInputs.rewind((clear?.seq ?? 1) - 1)),
  )
  expect(undone.ok).toBe(true)
  await settled(async () => {
    expect(await shownOption(page)).toBe(SPRITE_OPTION)
    expect(await reasonLines(page)).toEqual([])
    expect(await targetInFile()).toBe(SPRITE_COMPONENT)
  })
})
