// Runs the steps 1 to 8 of the test guide of the change 1905-select-asset-inspector on its own server `--asset-list`.
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, readFileSync, renameSync } from 'node:fs'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { webSocketChannel, type RecordedInput } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { readLive } from './read-live.js'
import { endServer, FOLDER_LINE, runEach } from './server-cleanup.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')
const drop = join(import.meta.dirname, 'fixtures', 'import', 'drop')
const HERO = join(drop, 'hero.png')
const GOLD = join(drop, 'Gold Ring.png')

const FIRST = 'a_1fffffff-0000-4000-8000-000000000001'
const SECOND = 'a_2fffffff-0000-4000-8000-000000000002'
const HERO_HASH = `sha256-${createHash('sha256').update(readFileSync(HERO)).digest('hex')}`
const GOLD_HASH = `sha256-${createHash('sha256').update(readFileSync(GOLD)).digest('hex')}`
const ZERO = 'Select an entity or an asset to change it.'
const TIMES = '×'

/**
 * The limits: the start of a server (expected under 10 s), its stop (expected under 2 s), and each other wait (expected
 * under 1 s).
 *
 * The test has 1 start (45 s), 1 stop with its kill (15 s), and 60 other waits (600 s). Its limit is 792 seconds: the
 * sum of 660 s plus 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const WAIT = 10_000
const TEST_MS = 792_000

const expect = baseExpect.configure({ timeout: WAIT })

interface Server {
  child: ChildProcess
  output: () => string
}

const startServer = async (started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('asset-select'))
  const args = ['scripts/e2e-server.ts', '--asset-list', '--port', port]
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

/**
 * The product folder `P` of the run: the folder of the line `e2e-server: new folder <path>` that ends in
 * `.e2e-asset-list-product-<id>`.
 */
const productFolder = (output: string) => {
  const folder = output
    .split('\n')
    .filter((line) => line.startsWith(FOLDER_LINE))
    .map((line) => line.slice(FOLDER_LINE.length).trim())
    .find((path) => basename(path).startsWith('.e2e-asset-list-product-'))
  if (folder === undefined) {
    throw new Error(`No product folder in the output of the server:\n${output}`)
  }
  return folder
}

/**
 * Rejects when `promise` does not settle in `WAIT` ms.
 */
const within = async <T>(name: string, promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout of ${String(WAIT)} ms while waiting for: ${name}`))
        }, WAIT)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

interface StateFile {
  assets?: { id: string }[]
}

const assets = (page: Page) => page.locator('section[aria-label="Assets"]')
const options = (page: Page) => assets(page).getByRole('option')
const optionOf = (page: Page, label: string) => assets(page).getByRole('option', { name: new RegExp(`^${label}\\b`) })
const entities = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const inspectorOf = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`)
const focusedOption = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.assetOption)

const selectModel = async (page: Page, model: 'Workbench (tools)' | 'Game') => {
  await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
  await page.getByRole('option', { name: model, exact: true }).click({ timeout: WAIT })
}

test('steps 1 to 8: the selection of an asset and the asset inspector', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Server[] = []
  const edits = await mkdtemp(join(root, '.e2e-asset-select-edit-'))
  const applied: RecordedInput[] = []
  let close: (() => void) | undefined
  try {
    const server = await startServer(started)
    const folder = productFolder(server.output())
    const channel = await within('the link', webSocketChannel(new WebSocket(e2eLink('asset-select'))))
    const link = await within('the link ports', openTestLink(channel, [{ id: 'e2e-asset-select', kind: 'input' }]))
    close = link.close
    link.ports['e2e-asset-select'].subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
    })

    // Step 1: no assets, and the zero state of the inspector.
    await page.goto('/', { timeout: WAIT })
    await expect(assets(page)).toContainText('No assets yet.')
    await expect(page.getByText(ZERO)).toBeVisible()

    // Step 2: the import shows the asset with no reload.
    const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
    await page.getByRole('button', { name: 'Add image' }).click({ timeout: WAIT })
    await page.getByRole('menuitem', { name: 'Add image from file...' }).click({ timeout: WAIT })
    await (await chooser).setFiles(HERO, { timeout: WAIT })
    await expect(assets(page).locator('[role="status"] li')).toContainText('hero.png')
    await expect(assets(page).locator('[role="status"] li')).toContainText('Imported')
    await expect(options(page)).toHaveCount(1)
    const hero = optionOf(page, 'hero')
    await expect(hero.locator('[data-asset-uses]')).toHaveText('0 uses')
    const heroId = (await hero.getAttribute('data-asset-option', { timeout: WAIT })) ?? ''
    await expect(hero.locator('[data-asset-id]')).toHaveText(heroId.slice(0, 10))

    // Step 3: a click selects the asset, and the inspector shows the asset.
    await hero.click({ timeout: WAIT })
    await expect(hero).toHaveAttribute('aria-selected', 'true')
    const inspector = inspectorOf(page, 'hero')
    await expect(inspector.getByRole('heading', { level: 2, name: 'hero' })).toBeVisible()
    await expect(inspector.getByText(heroId, { exact: true })).toBeVisible()
    await expect.poll(async () => (await inspector.locator('img').first().locator('..').boundingBox())?.width).toBe(128)
    await expect(inspector.locator('dt')).toHaveText(['Media type', 'Size', 'Uses'])
    await expect(inspector.locator('dd')).toHaveText(['image/png', `2 ${TIMES} 2 px`, '0 uses'])
    await expect(inspector.getByRole('checkbox', { name: 'Asset enabled' })).toBeChecked()
    await expect(inspector.locator('legend')).toContainText('Image')
    await expect(inspector.getByRole('textbox', { name: 'bytes', exact: true })).toHaveValue(HERO_HASH)
    await expect(entities(page).locator('[aria-current]')).toHaveCount(0)

    // Step 4: one selection: an entity replaces the asset, and the asset replaces the entity.
    await entities(page)
      .getByRole('button', { name: /Counter, Color/ })
      .click({ timeout: WAIT })
    await expect(inspectorOf(page, 'Counter, Color').getByRole('heading', { level: 2 })).toBeVisible()
    await expect(assets(page).locator('[aria-selected="true"]')).toHaveCount(0)
    await hero.click({ timeout: WAIT })
    await expect(inspector.getByRole('heading', { level: 2, name: 'hero' })).toBeVisible()
    await expect(hero).toHaveAttribute('aria-selected', 'true')
    await expect(entities(page).locator('[aria-current]')).toHaveCount(0)

    // Step 5: the check box sends one input, and the badge follows.
    const flag = inspector.getByRole('checkbox', { name: 'Asset enabled' })
    const flags = () => applied.filter((input) => input.type === 'product/set-asset-enabled')
    await flag.click({ timeout: WAIT })
    await expect.poll(() => flags().length, { timeout: WAIT }).toBe(1)
    expect(flags()[0]?.payload).toEqual({ asset: heroId, enabled: false })
    await expect(hero.getByText('Disabled', { exact: true })).toBeVisible()
    await flag.click({ timeout: WAIT })
    await expect.poll(() => flags().length, { timeout: WAIT }).toBe(2)
    expect(flags()[1]?.payload).toEqual({ asset: heroId, enabled: true })
    await expect(hero.getByText('Disabled', { exact: true })).toHaveCount(0)

    // Step 6: a hand edit of the asset file changes the picture, the size, and the hash with no reload.
    await page.evaluate(() => {
      ;(window as unknown as { kept: boolean }).kept = true
    })
    const file = join(folder, 'assets', 'hero.png')
    copyFileSync(GOLD, `${file}.tmp`)
    renameSync(`${file}.tmp`, file)
    await expect(inspector.locator('dd').nth(1)).toHaveText(`3 ${TIMES} 1 px`)
    await expect(inspector.getByRole('textbox', { name: 'bytes', exact: true })).toHaveValue(GOLD_HASH)
    await expect(inspector.locator('img').first()).toHaveJSProperty('naturalWidth', 3)
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)

    // Step 7: a change of the model clears the selection, and the keys move the focus and select.
    await selectModel(page, 'Workbench (tools)')
    await expect(assets(page).locator('[aria-selected="true"]')).toHaveCount(0)
    await expect(page.getByText(ZERO)).toBeVisible()
    for (let press = 0; press < 40 && (await focusedOption(page)) !== FIRST; press += 1) {
      await page.keyboard.press('Tab')
    }
    expect(await focusedOption(page)).toBe(FIRST)
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => focusedOption(page), { timeout: WAIT }).toBe(SECOND)
    await page.keyboard.press('ArrowUp')
    await expect.poll(() => focusedOption(page), { timeout: WAIT }).toBe(FIRST)
    await page.keyboard.press('Enter')
    await expect(options(page).first()).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('section[aria-label="first"]').locator('dd')).toHaveText([
      'image/png',
      `2 ${TIMES} 2 px`,
      '1 use',
    ])

    // Step 8: a hand edit that removes the selected asset clears the selection and keeps the focus in the section.
    await selectModel(page, 'Game')
    await optionOf(page, 'hero').click({ timeout: WAIT })
    await expect(inspector.getByRole('heading', { level: 2, name: 'hero' })).toBeVisible()
    await inspector.getByRole('textbox', { name: 'bytes', exact: true }).focus({ timeout: WAIT })
    const stateFile = join(folder, 'state.json')
    const state = JSON.parse(await readLive(stateFile)) as StateFile
    state.assets = (state.assets ?? []).filter((asset) => asset.id !== heroId)
    const temporary = join(edits, 'state.edit')
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`)
    await rename(temporary, stateFile)
    await expect(page.getByText(ZERO)).toBeVisible()
    await expect(assets(page)).toContainText('No assets yet.')
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.closest('[data-assets]') !== null), { timeout: WAIT })
      .toBe(true)
  } finally {
    await runEach([
      () => {
        close?.()
      },
      ...started.map(
        ({ child, output }) =>
          () =>
            endServer(child, output, STOP_MS),
      ),
      () => rm(edits, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
    ])
  }
})
