import { expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { readLive } from './read-live.js'
import { join } from 'node:path'
import { isEqual, type Model } from '@thrashplay/wishem-core'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// The helpers of the three files `refs-*.guide.spec.ts` on the server `--refs-write`.
const root = join(import.meta.dirname, '..')
const fixture = join(import.meta.dirname, 'fixtures', 'refs-write')
const writeFolder = join(root, '.e2e-refs-write-tmp')

export const LINK = e2eLink('refs-write')
export const MODEL_STATE = join(root, '.e2e-refs-write-model', 'state.json')
export const PRODUCT_STATE = join(root, '.e2e-refs-write-product', 'state.json')

export const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
export const C_POSTER_SPRITE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'
export const C_ASSET_SPRITE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
export const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
export const PROMPT_FIELD = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
export const IMAGE_FIELD = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
/**
 * The hashes of the two PNG files of the fixture, which the scripts `Generator` (`a` and `b`) and `Painter` write.
 */
export const H1 = 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae'
export const H2 = 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184'

/**
 * The limit of each wait: at least 3 times the expected time of less than 1 second.
 */
export const WAIT = 6_000

/**
 * The limit of each action on a state that a wait confirmed.
 */
export const ACTION = 1_000

/**
 * Runs the checks again until each one holds, for at most `WAIT` ms. One call is one wait.
 */
export const settled = (check: () => Promise<void> | void) =>
  expect(async () => {
    await check()
  }).toPass({ timeout: WAIT, intervals: [25, 50, 100, 250] })

/**
 * The limit of a check of a state that is in place already.
 */
export const NOW = { timeout: 100 }

/**
 * Writes a file in one step: a temporary file outside the watched folders, and a rename.
 */
export const writeOnce = async (path: string, content: string) => {
  await mkdir(writeFolder, { recursive: true })
  const temporary = join(writeFolder, randomUUID())
  await writeFile(temporary, content)
  await rename(temporary, path)
}

interface StateFile {
  entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
  assets?: unknown[]
}

const fixtureText = (...parts: string[]) => readFile(join(fixture, ...parts), 'utf8')

const componentOf = (model: { entities: StateFile['entities'] } | undefined, id: string) =>
  model?.entities.flatMap((entity) => entity.components).find((component) => component.id === id)

/**
 * The image of the `Poster` Portrait in a `state.json` or a model, or `'no value'` and `'no component'`.
 */
export const imageIn = (model: { entities: StateFile['entities'] } | undefined): unknown => {
  const component = componentOf(model, C_POSTER_SPRITE)
  return component === undefined ? 'no component' : (component.fields[IMAGE_FIELD] ?? 'no value')
}

/**
 * The prompt of the `Generator` in a `state.json` or a model, or `'no value'`.
 */
export const promptIn = (model: { entities: StateFile['entities'] } | undefined): unknown =>
  componentOf(model, C_GENERATOR)?.fields[PROMPT_FIELD] ?? 'no value'

const readState = async (path: string) => JSON.parse(await readLive(path)) as StateFile

export const imageInFile = async () => imageIn(await readState(PRODUCT_STATE))
export const promptInFile = async () => promptIn(await readState(MODEL_STATE))
export const assetsInFile = async () => ((await readState(PRODUCT_STATE)).assets ?? []).length

/**
 * An applied input, with the part `update` as it was when the input was applied.
 */
export interface Applied {
  readonly input: RecordedInput
  readonly update: UpdatePart | undefined
}

export interface LinkClient {
  readonly port: Port
  readonly applied: Applied[]
  /**
   * The model of the workbench store.
   */
  store: () => Model
  /**
   * The model of the product store.
   */
  product: () => Model | undefined
  /**
   * The entry of `play` in the construct list.
   */
  entry: () => ConstructEntry | undefined
  close: () => void
}

/**
 * Opens a link client, and keeps each applied input with the part `update` of that moment.
 */
export const connect = async (): Promise<LinkClient> => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [
    { id: 'e2e-refs-write', kind: 'input' },
  ])
  const port = link.ports['e2e-refs-write']
  const applied: Applied[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push({ input: event.input, update: port.read().update as UpdatePart | undefined })
    }
  })
  return {
    port,
    applied,
    store: () => port.read().store as Model,
    product: () => port.read().product as Model | undefined,
    entry: () => (port.read().constructs as ConstructList | undefined)?.constructs.play,
    close: () => {
      link.close()
    },
  }
}

/**
 * The applied inputs of a type, and optionally of a sender.
 */
export const appliedOf = (client: LinkClient, type: string, source?: string) =>
  client.applied.filter(({ input }) => input.type === type && (source === undefined || input.source === source))

/**
 * Stops `play`, and restores the fixture state in this order: the product, then the workbench model. Each write
 * waits for the `applied` event of its read.
 */
export const restore = async (client: LinkClient) => {
  const entry = client.entry()
  if (entry !== undefined && entry.status !== 'stopped') {
    await client.port.submit(constructInputs.stop('play'))
    await settled(() => {
      expect(client.entry()?.status).toBe('stopped')
    })
  }
  const productText = await fixtureText('product', 'state.json')
  const product = JSON.parse(productText) as { entities: unknown; assets: unknown }
  const current = client.product()
  if (!isEqual(current?.entities, product.entities) || !isEqual(current?.assets, product.assets)) {
    const before = client.applied.length
    await writeOnce(PRODUCT_STATE, productText)
    await settled(() => {
      expect(client.applied.slice(before).some(({ input }) => input.source === 'product-files')).toBe(true)
    })
  }
  const modelText = await fixtureText('model', 'state.json')
  const model = JSON.parse(modelText) as { entities: unknown }
  if (!isEqual(client.store().entities, model.entities)) {
    const before = client.applied.length
    await writeOnce(MODEL_STATE, modelText)
    await settled(() => {
      expect(client.applied.slice(before).some(({ input }) => input.source === 'files')).toBe(true)
    })
  }
}

/**
 * Selects the model of the page (`Workbench (tools)` or `Game`).
 */
export const selectModel = async (page: Page, name: 'Workbench (tools)' | 'Game') => {
  await page.getByRole('combobox', { name: 'Model' }).click({ timeout: ACTION })
  await page.getByRole('option', { name, exact: true }).click({ timeout: ACTION })
}

export const targetSelect = (page: Page) => page.getByRole('combobox', { name: 'target' })
export const promptBox = (page: Page) => page.getByRole('textbox', { name: 'prompt' })
export const shownOption = (page: Page) => targetSelect(page).locator('option:checked').textContent()
export const reasonLines = (page: Page) => page.locator('p[id$="-problem"]').allTextContents()

/**
 * Commits a value in the row `prompt`.
 */
export const commitPrompt = async (page: Page, value: string) => {
  await promptBox(page).fill(value, { timeout: ACTION })
  await promptBox(page).press('Enter', { timeout: ACTION })
}

export const runArea = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    area,
    stage: area.getByRole('region', { name: 'Stage' }),
    status: area.getByRole('status', { name: 'Run state' }),
    line: area.getByRole('alert'),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
  }
}
