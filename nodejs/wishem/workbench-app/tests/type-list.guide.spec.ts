// Runs the steps 1 to 5 of the section "The list of the component types" of the test guide on its own server.
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { cp, copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'
import { endServer, runEach } from './server-cleanup.js'

const root = join(import.meta.dirname, '..')
const fixture = join(import.meta.dirname, 'fixtures', 'type-list')
const workbenchModel = join(root, '..', 'workbench', 'model')
const workbenchScripts = join(root, '..', 'workbench', 'scripts')

/**
 * The limits: the start of the server (expected under 10 s), its stop (expected under 2 s), and each other wait
 * (expected under 1 s).
 *
 * The test has 1 start (45 s), 1 stop with its kill (15 s), and 40 other waits (200 s). Its limit is 312 seconds: the
 * sum of 260 s plus 20 percent. The wait for the row `Coin` is 5 s, the limit of the issue.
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
  const { port } = new URL(e2eUrl('type-list'))
  const args = [
    'scripts/start.ts',
    '--model',
    join(folder, 'wb-model'),
    '--scripts',
    join(folder, 'wb-scripts'),
    '--product',
    join(folder, 'model'),
    '--product-scripts',
    join(folder, 'scripts'),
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

const section = (page: Page) => page.locator('section[aria-label="Component types"]')
const list = (page: Page) => section(page).getByRole('list', { name: 'Component types' })
const row = (page: Page, name: string) => list(page).getByRole('button', { name: new RegExp(`^${name}\\b`) })
const newType = (page: Page) => section(page).getByRole('button', { name: 'New component type' })
const back = (page: Page) => page.getByRole('button', { name: 'Back to the product panel' })
const group = (page: Page) => section(page).locator('[data-loose-files]')

test('steps 1 to 5: the list of the component types', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Server[] = []
  const folder = await mkdtemp(join(tmpdir(), 'wishem-type-list-'))
  try {
    await cp(join(fixture, 'model'), join(folder, 'model'), { recursive: true })
    await cp(join(fixture, 'scripts'), join(folder, 'scripts'), { recursive: true })
    await cp(workbenchModel, join(folder, 'wb-model'), { recursive: true })
    await cp(workbenchScripts, join(folder, 'wb-scripts'), { recursive: true })
    await startServer(started, folder)

    // Step 1: the count 2, the rows `Image` and `Position` with no badge, and the group with `Coin.ts`.
    await page.goto('/', { timeout: WAIT })
    await expect(section(page).locator('[data-type-count]')).toHaveText('2')
    await expect(list(page).getByRole('button')).toHaveCount(2)
    await expect(list(page).getByRole('button').nth(0)).toContainText('Image')
    await expect(list(page).getByRole('button').nth(1)).toContainText('Position')
    for (const name of ['Image', 'Position']) {
      await expect(row(page, name)).toContainText('0 entities')
      await expect(row(page, name).locator('[data-type-badges]')).toHaveCount(0)
    }
    await expect(group(page)).toContainText('No component type')
    await expect(group(page)).toContainText('Coin.ts')
    await expect(group(page).locator('li')).toHaveCount(1)
    await expect(group(page).locator('li')).toContainText('Script')

    // Step 2: a click opens the panel of `Image`, and `Back` puts the focus on the row.
    await row(page, 'Image').click({ timeout: WAIT })
    await expect(page.getByRole('heading', { name: 'Image' })).toBeVisible()
    await expect(page.getByText('No entity', { exact: true })).toBeVisible()
    await back(page).click({ timeout: WAIT })
    await expect(row(page, 'Image')).toBeFocused()

    // Step 3: the keys.
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('searchbox', { name: 'Filter component types' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(newType(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowDown')
    await expect(row(page, 'Position')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(back(page)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Position' })).toBeVisible()
    await back(page).click({ timeout: WAIT })
    await expect(row(page, 'Position')).toBeFocused()
    await page.keyboard.press('Home')
    await expect(row(page, 'Image')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Image' })).toBeVisible()
    await back(page).click({ timeout: WAIT })
    await expect(row(page, 'Image')).toBeVisible()

    // Step 4: a definition file by hand shows the row `Coin` in 5 seconds, with no reload.
    await page.evaluate(() => {
      ;(window as { __noReload?: boolean }).__noReload = true
    })
    await copyFile(join(fixture, 'coin.json'), join(folder, 'model', 'definitions', 'coin.json'))
    await expect(list(page).getByRole('button').first()).toContainText('Coin', { timeout: 5_000 })
    await expect(row(page, 'Coin').locator('[data-type-badges]')).toContainText('Script')
    expect(await page.evaluate(() => (window as { __noReload?: boolean }).__noReload)).toBe(true)
    await expect(section(page).locator('[data-type-count]')).toHaveText('3')
    await expect(group(page)).toHaveCount(0)

    // Step 5: the types of the workbench, with `Script` on `AppBar`.
    await page.getByRole('combobox', { name: 'Model' }).click({ timeout: WAIT })
    await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click({ timeout: WAIT })
    await expect(row(page, 'AppBar')).toBeVisible()
    await expect(row(page, 'AppBar').locator('[data-type-badges]')).toContainText('Script')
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
