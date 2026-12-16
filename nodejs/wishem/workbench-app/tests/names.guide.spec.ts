// Runs the steps 1 to 8 of the test guide of the change 1434-agent-reads-names on its own server `--names`.
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { readLive } from './read-live.js'
import { endServer, runEach } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const drop = join(import.meta.dirname, 'fixtures', 'import', 'drop', 'Gold Ring.png')

const RING = 'a_3d4e5f60-7182-4a3b-8c4d-5e6f7a8b9c0d'
const SECOND_ROOM = 'e_1b2c3d4e-5f6a-4b7c-9d8e-9f0a1b2c3d4e'
const ASSET_NAME = 'fld_8c9d0e1f-2a3b-4c4d-8e5f-6a7b8c9d0e1f'
const ROOM_NAME = 'fld_a0e1f2a3-b4c5-4d6e-8f7a-8b9c0d1e2f3a'

/**
 * The limits: the start of a server (expected under 10 s), its stop (expected under 2 s), and each other wait (expected
 * under 1 s).
 *
 * The test has 2 starts (90 s), 2 stops with their kill (40 s), and 43 other waits (430 s). Its limit is 672 seconds:
 * the sum of 560 s plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const WAIT = 10_000
const TEST_MS = 672_000

const expect = baseExpect.configure({ timeout: WAIT })

interface Server {
  child: ChildProcess
  output: () => string
}

const startServer = async (folder: string, started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('names'))
  const args = ['scripts/e2e-server.ts', '--names', '--names-root', folder, '--port', port]
  const child = spawn('node', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let text = ''
  const server = { child, output: () => text }
  started.push(server)
  let timer: NodeJS.Timeout | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`No start of the server in ${String(START_MS)} ms:\n${text}`))
      }, START_MS)
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (/^wishem: workbench at \S+$/m.test(text)) {
          resolve()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('close', () => {
        reject(new Error(`The server stopped:\n${text}`))
      })
    })
  } finally {
    clearTimeout(timer)
  }
  return server
}

interface Owner {
  id: string
  components: { fields: Record<string, unknown> }[]
}

interface StateFile {
  entities: Owner[]
  assets: Owner[]
}

/**
 * The product model of the folder of one run, and the hand edits of its `state.json`.
 */
const productOf = (folder: string) => {
  const model = join(folder, 'product', 'model')
  const stateFile = join(model, 'state.json')
  const read = async () => JSON.parse(await readLive(stateFile)) as StateFile
  return {
    model,
    asset: (name: string) => join(model, 'assets', name),
    map: () => readLive(join(model, 'asset-files.json')),
    read,
    /**
     * Saves a change in one step: a temporary file outside the model folder, and a rename.
     */
    edit: async (change: (state: StateFile) => void) => {
      const state = await read()
      change(state)
      const temporary = join(folder, 'state.edit')
      await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`)
      await rename(temporary, stateFile)
    },
  }
}

const fieldsOf = (owners: Owner[], id: string) => {
  const fields = owners.find((owner) => owner.id === id)?.components[0]?.fields
  if (!fields) {
    throw new Error(`No component of ${id} in state.json`)
  }
  return fields
}

const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const entityNames = (page: Page) => entities(page).locator('[data-entity-name]')
const assets = (page: Page) => page.locator('section[aria-label="Assets"]')
const assetLabels = (page: Page) => assets(page).locator('[data-asset-label]')
const assetIds = (page: Page) => assets(page).locator('[data-asset-id]')
const labelOf = (page: Page, short: string) =>
  assets(page).locator('li', { hasText: short }).locator('[data-asset-label]')

const selectModel = async (page: Page, model: 'Workbench (tools)' | 'Game') => {
  await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
  await page.getByRole('option', { name: model, exact: true }).click({ timeout: WAIT })
}

test('steps 1 to 8: the product panel shows the names of entities and of assets', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const folder = await mkdtemp(join(root, '.e2e-names-'))
  const product = productOf(folder)
  const started: Server[] = []
  try {
    // Step 1: the names of the entities, and the labels of the assets.
    const first = await startServer(folder, started)
    await page.goto('/', { timeout: WAIT })
    await expect(entityNames(page)).toHaveText(['First room', 'Second room', 'Door'])
    await expect(entities(page).locator('[data-entity-id]')).toHaveText(['e_0a1b2c3d', 'e_1b2c3d4e', 'e_2c3d4e5f'])
    await expect(assetLabels(page)).toHaveText(['ring', 'Palette'])
    await expect(assetIds(page)).toHaveText(['a_3d4e5f60', 'a_4e5f6071'])

    // Step 2: the heading is the name, and the legend is the label of the component type.
    await entities(page)
      .getByRole('button', { name: /^Second room/ })
      .click({ timeout: WAIT })
    await expect(page.getByRole('heading', { level: 2, name: 'Second room' })).toBeVisible()
    await expect(page.locator('legend')).toHaveText('Room c_3c4d5e6f')

    // Step 3: an imported picture has the stem of its file as its label, with no reload.
    const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
    await page.getByRole('button', { name: 'Add image' }).click({ timeout: WAIT })
    await page.getByRole('menuitem', { name: 'Add image from file...' }).click({ timeout: WAIT })
    await (await chooser).setFiles(drop, { timeout: WAIT })
    const result = assets(page).locator('[role="status"] li')
    await expect(result).toContainText('Gold Ring.png')
    await expect(result).toContainText('Imported')
    await expect.poll(() => existsSync(product.asset('gold-ring.png')), { timeout: WAIT }).toBe(true)
    await expect(assetLabels(page)).toHaveText(['ring', 'Palette', 'gold-ring'])
    await expect.poll(async () => (await product.read()).assets.length, { timeout: WAIT }).toBe(3)
    const imported = (await product.read()).assets[2]?.id ?? ''
    await expect(assetIds(page).nth(2)).toHaveText(imported.slice(0, 10))
    await expect.poll(product.map, { timeout: WAIT }).toContain('assets/gold-ring.png')

    // Step 4: a Name value wins over the file.
    await product.edit((state) => {
      fieldsOf(state.assets, RING)[ASSET_NAME] = 'Bright ring'
    })
    await expect(labelOf(page, 'a_3d4e5f60')).toHaveText('Bright ring')
    await product.edit((state) => {
      Reflect.deleteProperty(fieldsOf(state.assets, RING), ASSET_NAME)
    })
    await expect(labelOf(page, 'a_3d4e5f60')).toHaveText('ring')

    // Step 5: a name of only spaces is no name.
    await product.edit((state) => {
      fieldsOf(state.entities, SECOND_ROOM)[ROOM_NAME] = '   '
    })
    await expect(entityNames(page).nth(1)).toHaveText('Room')
    await product.edit((state) => {
      fieldsOf(state.entities, SECOND_ROOM)[ROOM_NAME] = 'Second room'
    })
    await expect(entityNames(page).nth(1)).toHaveText('Second room')

    // Step 6: the assets of the workbench model have the paths of their own part.
    await selectModel(page, 'Workbench (tools)')
    await expect(assetLabels(page)).toHaveText(['moon'])
    await expect(assetIds(page)).toHaveText(['a_5f607182'])
    await selectModel(page, 'Game')
    await expect(assetLabels(page)).toHaveText(['ring', 'Palette', 'gold-ring'])

    // Step 7: a rename of the file while the workbench is stopped changes the label.

    // The Vite client of an open page reloads it when the next server starts.
    await page.goto('about:blank', { timeout: WAIT })
    await endServer(first.child, first.output, STOP_MS)
    expect(first.child.exitCode).toBe(0)
    await rename(product.asset('gold-ring.png'), product.asset('bridge.png'))
    const map = await product.map()
    await writeFile(join(product.model, 'asset-files.json'), map.replace('assets/gold-ring.png', 'assets/bridge.png'))
    const second = await startServer(folder, started)
    expect(
      second
        .output()
        .split('\n')
        .filter((line) => /assets\/|changed while no construct ran|written again/.test(line)),
    ).toEqual([])
    await page.goto('/', { timeout: WAIT })
    await expect(assetLabels(page)).toHaveText(['ring', 'Palette', 'bridge'])
    await expect(assetIds(page).nth(2)).toHaveText(imported.slice(0, 10))
    expect(existsSync(product.asset('gold-ring.png'))).toBe(false)

    // Step 8: the removal of the asset removes its file and its entry.
    await product.edit((state) => {
      state.assets = state.assets.filter((asset) => asset.id !== imported)
    })
    await expect(assetLabels(page)).toHaveText(['ring', 'Palette'])
    await expect.poll(() => existsSync(product.asset('bridge.png')), { timeout: WAIT }).toBe(false)
    await expect.poll(product.map, { timeout: WAIT }).not.toContain('assets/bridge.png')
  } finally {
    await runEach([
      ...started.map(
        ({ child, output }) =>
          () =>
            endServer(child, output, STOP_MS),
      ),
      () => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
    ])
  }
})
