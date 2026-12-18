// Runs the steps 1 to 7 of the test guide of the change 1907-asset-row-actions on its own server (`scripts/start.ts`).
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { dropFiles } from './import-support.js'
import { e2eUrl } from './e2e-urls.js'
import { endServer, runEach } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const sample = join(root, '..', 'sample-product')
const drop = join(import.meta.dirname, 'fixtures', 'import', 'drop')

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

const startServer = async (args: string[], started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('asset-actions'))
  const child = spawn('node', ['scripts/start.ts', ...args, '--port', port, '--hub-port', '0', '--no-view-types'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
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
 * The entries of `asset-files.json`, or none while the file is missing.
 */
const assetMap = async (model: string) => {
  const text = await readFile(join(model, 'asset-files.json'), 'utf8').catch(() => '')
  return text === '' ? [] : (JSON.parse(text) as { files: { path: string; asset: string }[] }).files
}

/**
 * The natural width and height of each `img` of the stage.
 */
const stageSizes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>('section[aria-label="Stage"] img')].map((image) => [
      image.naturalWidth,
      image.naturalHeight,
    ]),
  )

const assets = (page: Page) => page.locator('section[aria-label="Assets"]')
const optionOf = (page: Page, label: string) => assets(page).getByRole('option', { name: new RegExp(`^${label}\\b`) })
const entityButtons = (page: Page) => page.getByRole('navigation', { name: 'Entities' }).getByRole('button')

/**
 * The text of the selected option of the closed select `image`.
 */
const shown = (select: Locator) =>
  select.evaluate((node) => (node as HTMLSelectElement).selectedOptions.item(0)?.textContent ?? '')

test('steps 1 to 7: rename, replace, and remove an asset with two uses', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const folder = await mkdtemp(join(root, '.e2e-asset-actions-'))
  const views = join(root, `.e2e-asset-actions-views-${String(Date.now())}`)
  const started: Server[] = []
  try {
    // Step 1: the copy of the sample product with two entities that have a `Sprite` component.
    const product = join(folder, 'model')
    const scripts = join(folder, 'scripts')
    await cp(join(sample, 'model'), product, { recursive: true })
    const stateFile = join(product, 'state.json')
    const state = JSON.parse(await readFile(stateFile, 'utf8')) as { entities: unknown[] }
    const entity = await readFile(join(root, 'tests', 'fixtures', 'type-panel', 'entity.json'), 'utf8')
    const copies = ['1', '2'].map(
      (tag) =>
        JSON.parse(
          entity
            .replace('e_5c1d7a3e-2b84-4f69-9a0e-d3f6b8c41725', `e_6a1d7a3e-2b84-4f69-9a0e-d3f6b8c4170${tag}`)
            .replace('c_a4e9f2d6-7b31-4c85-8e0a-1d5f3b9c6e27', `c_b4e9f2d6-7b31-4c85-8e0a-1d5f3b9c6e0${tag}`),
        ) as unknown,
    )
    await writeFile(stateFile, `${JSON.stringify({ ...state, entities: [...state.entities, ...copies] }, null, 2)}\n`)
    await cp(join(sample, 'scripts'), scripts, { recursive: true })
    // The views need the `node_modules` of the package, so the copy is in the package folder.
    await cp(join(sample, 'views', 'react'), views, {
      recursive: true,
      filter: (source) => !/\.test\.tsx?$/.test(source),
    })
    await startServer(['--product', product, '--product-scripts', scripts, '--product-views', views], started)
    await page.goto('/', { timeout: WAIT })
    await expect(page.getByRole('button', { name: 'Add image', exact: true })).toBeEnabled()

    // Step 2: drop `hero.png`, and select it in the field `image` of each of the two entities.
    await dropFiles(page, [{ name: 'hero.png', type: 'image/png', bytes: await readFile(join(drop, 'hero.png')) }])
    await expect(optionOf(page, 'hero')).toHaveCount(1)
    await expect
      .poll(async () => (await assetMap(product)).some((entry) => entry.path === 'assets/hero.png'), { timeout: WAIT })
      .toBe(true)
    const id = (await optionOf(page, 'hero').getAttribute('data-asset-option', { timeout: WAIT })) ?? ''
    const total = await entityButtons(page).count()
    const sprites = [total - 2, total - 1]
    for (const at of sprites) {
      await entityButtons(page).nth(at).click({ timeout: WAIT })
      await page.getByRole('combobox', { name: 'image' }).selectOption(id, { timeout: WAIT })
      await expect.poll(() => page.getByRole('combobox', { name: 'image' }).inputValue(), { timeout: WAIT }).toBe(id)
    }
    await expect(optionOf(page, 'hero').locator('[data-asset-uses]')).toHaveText('2 uses')

    // Step 3: F2, a new name, and Enter. The row and each closed select show the new name.
    await optionOf(page, 'hero').focus({ timeout: WAIT })
    await page.keyboard.press('F2')
    const name = page.getByRole('textbox', { name: 'Asset name' })
    await expect(name).toBeFocused()
    await page.keyboard.type('Hero')
    await page.keyboard.press('Enter')
    await expect(name).toHaveCount(0)
    await expect(optionOf(page, 'Hero').locator('[data-asset-label]')).toHaveText('Hero')
    for (const at of sprites) {
      await entityButtons(page).nth(at).click({ timeout: WAIT })
      await expect
        .poll(() => shown(page.getByRole('combobox', { name: 'image' })), { timeout: WAIT })
        .toContain(`Hero · ${id.slice(0, 10)}`)
    }

    // Step 4: run, and replace the image with a second PNG. The stage draws it for each entity.
    await page.getByRole('button', { name: 'Run', exact: true }).click({ timeout: WAIT })
    await expect
      .poll(() => stageSizes(page), { timeout: WAIT })
      .toEqual([
        [2, 2],
        [2, 2],
      ])
    await optionOf(page, 'Hero').click({ timeout: WAIT })
    const header = page.locator('section[aria-label="Hero"]')
    await expect(header.getByRole('heading', { level: 2, name: 'Hero' })).toBeVisible()
    const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
    await header.getByRole('button', { name: 'Replace image' }).click({ timeout: WAIT })
    await (await chooser).setFiles(join(drop, 'Gold Ring.png'), { timeout: WAIT })
    await expect
      .poll(
        async () =>
          await header
            .locator('img')
            .first()
            .evaluate((n) => (n as HTMLImageElement).naturalWidth),
        { timeout: WAIT },
      )
      .toBe(3)
    await expect
      .poll(() => stageSizes(page), { timeout: WAIT })
      .toEqual([
        [3, 1],
        [3, 1],
      ])

    // Step 5: pause, press Delete on the row, and remove. The row is gone, and each field is empty.
    await page.getByRole('button', { name: 'Pause', exact: true }).click({ timeout: WAIT })
    await optionOf(page, 'Hero').focus({ timeout: WAIT })
    await page.keyboard.press('Delete')
    await expect(page.getByText(`Remove the asset Hero · ${id.slice(0, 10)}?`)).toBeVisible()
    await expect(page.getByText('It clears 2 uses.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^image of Sprite/ })).toHaveCount(2)
    await page.getByRole('button', { name: 'Remove', exact: true }).click({ timeout: WAIT })
    await expect(assets(page).getByRole('option')).toHaveCount(0)
    for (const at of sprites) {
      await entityButtons(page).nth(at).click({ timeout: WAIT })
      await expect(page.getByRole('combobox', { name: 'image' })).toHaveValue('')
    }

    // Step 6: `Undo: remove Hero` gives the asset and its two uses back.
    await page.getByRole('button', { name: 'Undo: remove Hero', exact: true }).click({ timeout: WAIT })
    await expect(optionOf(page, 'Hero').locator('[data-asset-uses]')).toHaveText('2 uses')
    for (const at of sprites) {
      await entityButtons(page).nth(at).click({ timeout: WAIT })
      await expect(page.getByRole('combobox', { name: 'image' })).toHaveValue(id)
    }

    // Step 7: the row menu has three items, and `Rename` opens the name form.
    await optionOf(page, 'Hero').click({ button: 'right', timeout: WAIT })
    await expect(page.getByRole('menuitem')).toHaveText([/^Rename/, /^Replace image/, /^Remove/])
    // The open menu adds no element to the listbox (axe `aria-required-children`).
    await expect(assets(page).locator('[role="listbox"] > :not([role="option"])')).toHaveCount(0)
    await page.getByRole('menuitem', { name: /^Rename/ }).click({ timeout: WAIT })
    await expect(name).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(name).toHaveCount(0)
  } finally {
    await runEach([
      ...started.map(
        ({ child, output }) =>
          () =>
            endServer(child, output, STOP_MS),
      ),
      () => rm(views, { recursive: true, force: true }),
      () => rm(folder, { recursive: true, force: true }),
    ])
  }
})
