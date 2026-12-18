// Runs the steps of the test guide of the changes 1917-filter-entity-asset-lists and 1918-component-type-filter on its own server.
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { endServer, runEach } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const fixture = join(import.meta.dirname, 'fixtures', 'list-filter', 'model')
const workbenchModel = join(root, '..', 'workbench', 'model')

/**
 * The limits: the start of the server (expected under 10 s), its stop (expected under 2 s), and each other wait
 * (expected under 1 s).
 *
 * Each test has 1 start (45 s), 1 stop with its kill (15 s), and 40 other waits (200 s). Its limit is 312 seconds: the
 * sum of 260 s plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const WAIT = 5_000
const TEST_MS = 312_000

const expect = baseExpect.configure({ timeout: WAIT })

interface Server {
  child: ChildProcess
  output: () => string
}

/**
 * Starts the workbench on the copies of the fixture and of the workbench model, in its own process group.
 */
const startServer = async (started: Server[], folder: string): Promise<Server> => {
  const { port } = new URL(e2eUrl('list-filter'))
  const args = [
    'scripts/start.ts',
    '--model',
    join(folder, 'wb-model'),
    '--product',
    join(folder, 'product'),
    '--no-view-types',
    '--port',
    port,
    '--hub-port',
    '0',
  ]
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

const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const entityRows = (page: Page) => entities(page).locator('li')
const entityBox = (page: Page) => page.getByRole('searchbox', { name: 'Filter entities' })
const assets = (page: Page) => page.locator('section[aria-label="Assets"]')
const assetRows = (page: Page) => assets(page).getByRole('option')
const assetBox = (page: Page) => page.getByRole('searchbox', { name: 'Filter assets' })
const typeList = (page: Page) => page.getByRole('list', { name: 'Component types', exact: true })
const typeRows = (page: Page) => typeList(page).getByRole('listitem')
const typeBox = (page: Page) => page.getByRole('searchbox', { name: 'Filter component types' })
const typeCount = (page: Page) => page.locator('[data-type-count]')

test('steps 1 to 6: the filters of the entity list and the asset list', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Server[] = []
  const folder = await mkdtemp(join(tmpdir(), 'wishem-list-filter-'))
  try {
    await cp(fixture, join(folder, 'product'), { recursive: true })
    await cp(workbenchModel, join(folder, 'wb-model'), { recursive: true })
    await startServer(started, folder)

    // Step 1: `coin` shows 3 of the 30 entities, one of them by its component type.
    await page.goto('/', { timeout: WAIT })
    await expect(entityRows(page)).toHaveCount(30)
    await entityBox(page).fill('coin', { timeout: WAIT })
    await expect(entityRows(page)).toHaveCount(3)
    for (const name of ['Coin pouch', 'Gold coin', 'Treasure']) {
      await expect(entities(page).getByRole('button', { name: new RegExp(`^${name}\\b`) })).toBeVisible()
    }
    await expect(entities(page)).toContainText('3 of 30')

    // Step 2: `Clear filter` shows each entity, shows the plain count, and moves the focus to the box.
    await entities(page).getByRole('button', { name: 'Clear filter' }).click({ timeout: WAIT })
    await expect(entityRows(page)).toHaveCount(30)
    await expect(entities(page)).not.toContainText('of 30')
    await expect(entities(page).locator('span', { hasText: /^30$/ })).toHaveCount(1)
    await expect(entities(page).getByRole('button', { name: 'Clear filter' })).toHaveCount(0)
    await expect(entityBox(page)).toBeFocused()

    // Step 3: the file name of an asset, with its extension, shows the asset.
    await expect(assetRows(page)).toHaveCount(3)
    await assetBox(page).fill('iron-gate.png', { timeout: WAIT })
    await expect(assetRows(page)).toHaveCount(1)
    await expect(assetRows(page).first()).toContainText('iron-gate')
    await expect(assets(page)).toContainText('1 of 3')

    // Step 4: a text that no asset holds shows the message.
    await assetBox(page).fill('zzz', { timeout: WAIT })
    await expect(assetRows(page)).toHaveCount(0)
    await expect(assets(page).getByText('No asset matches the filter.')).toBeVisible()
    await assets(page).getByRole('button', { name: 'Clear filter' }).click({ timeout: WAIT })
    await expect(assetRows(page)).toHaveCount(3)

    // Step 5: a selected entity that the filter hides stays in the inspector.
    const inspector = page.locator('section[aria-label="Oak 1"]')
    await entities(page)
      .getByRole('button', { name: /^Oak 1\b/ })
      .click({ timeout: WAIT })
    await expect(inspector).toBeVisible()
    await entityBox(page).fill('coin', { timeout: WAIT })
    await expect(entityRows(page)).toHaveCount(3)
    await expect(entities(page).getByRole('button', { name: /^Oak 1\b/ })).toHaveCount(0)
    await expect(inspector).toBeVisible()

    // Step 6: Ctrl+F from a field of the inspector moves the focus to `Filter entities`.
    await inspector.getByRole('textbox', { name: 'Name', exact: true }).focus({ timeout: WAIT })
    await expect(entityBox(page)).not.toBeFocused()
    await page.keyboard.press('Control+f')
    await expect(entityBox(page)).toBeFocused()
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

test('steps 1 to 5: the filter of the list of the component types', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Server[] = []
  const folder = await mkdtemp(join(tmpdir(), 'wishem-list-filter-'))
  try {
    await cp(fixture, join(folder, 'product'), { recursive: true })
    await cp(workbenchModel, join(folder, 'wb-model'), { recursive: true })
    await startServer(started, folder)

    // Step 1: `co` shows the row `Coin` and the count `1 of 3`.
    await page.goto('/', { timeout: WAIT })
    await expect(typeRows(page)).toHaveCount(3)
    await typeBox(page).fill('co', { timeout: WAIT })
    await expect(typeRows(page)).toHaveCount(1)
    await expect(typeRows(page).first()).toContainText('Coin')
    await expect(typeCount(page)).toHaveText('1 of 3')

    // Step 2: `Clear filter` shows the 3 rows, shows the plain count, and moves the focus to the box.
    await page.getByRole('button', { name: 'Clear filter' }).click({ timeout: WAIT })
    await expect(typeRows(page)).toHaveCount(3)
    for (const name of ['Coin', 'Image', 'Item']) {
      await expect(typeList(page).getByRole('button', { name: new RegExp(`^${name}\\b`) })).toBeVisible()
    }
    await expect(typeCount(page)).toHaveText('3')
    await expect(typeBox(page)).toBeFocused()

    // Step 3: `zzz` shows the message and no row of a type.
    await typeBox(page).fill('zzz', { timeout: WAIT })
    await expect(page.getByText('No component type matches the filter.')).toBeVisible()
    await expect(typeRows(page)).toHaveCount(0)

    // Step 4: Escape empties the box and shows the 3 rows.
    await page.keyboard.press('Escape')
    await expect(typeBox(page)).toHaveValue('')
    await expect(typeRows(page)).toHaveCount(3)

    // Step 5: the text stays after the panel of a type and `Back to the product panel`.
    await typeBox(page).fill('co', { timeout: WAIT })
    await expect(typeRows(page)).toHaveCount(1)
    await typeList(page)
      .getByRole('button', { name: /^Coin\b/ })
      .click({ timeout: WAIT })
    await page.getByRole('button', { name: 'Back to the product panel' }).click({ timeout: WAIT })
    await expect(typeBox(page)).toHaveValue('co')
    await expect(typeRows(page)).toHaveCount(1)
    await expect(typeRows(page).first()).toContainText('Coin')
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
