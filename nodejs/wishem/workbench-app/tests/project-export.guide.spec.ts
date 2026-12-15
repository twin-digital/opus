/**
 * Runs the steps of "Step 3: the export from the page" of the change 2300-windows-export on its own server
 * `--project-build`, which exports with a fake Electron release.
 */
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openPromise } from 'yauzl'
import type { ConstructEntry, ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { endServer, runEach } from './server-cleanup.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')

/**
 * The limits. Each is at least 3 times the expected time: the start of a server (expected under 10 s), the run of `play`
 * (expected 2 s), a build (expected 20 s), an export with the fake release after its build (expected 2 s), a download
 * (expected 1 s), the stop of a server (expected under 2 s), a step of a menu (expected 100 ms), and each other wait
 * (expected under 1 s).
 *
 * The test has 1 start (90 s), 1 run of `play` (30 s), 2 exports (360 s), 1 download (30 s), 1 stop with its kill
 * (20 s), 30 menu steps (90 s), and 12 other waits (120 s). Its limit is 890 seconds: the sum of 740 s plus 20
 * percent. Each wait is less than the limit of the test.
 */
const START_MS = 90_000
const PLAY_MS = 30_000
const BUILD_MS = 120_000
const EXPORT_MS = 60_000
const DOWNLOAD_MS = 30_000
const STOP_MS = 15_000
const MENU_MS = 3_000
const WAIT_MS = 10_000
const TEST_MS = 890_000

const expect = baseExpect.configure({ timeout: WAIT_MS })

interface Started {
  child: ChildProcess
  output: () => string
}

const startServer = async (folder: string, release: string, started: Started[]): Promise<void> => {
  const { port } = new URL(e2eUrl('project-export'))
  const args = [
    'scripts/e2e-server.ts',
    '--project-build',
    '--build-root',
    folder,
    '--hold-build',
    release,
    '--port',
    port,
  ]
  // The temporary folders of an export are in the folder of the test, which the test removes.
  const env = { ...process.env, TMPDIR: folder }
  const child = spawn('node', args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let text = ''
  started.push({ child, output: () => text })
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
}

const entryNames = async (file: string): Promise<string[]> => {
  const zip = await openPromise(file)
  const names: string[] = []
  for await (const entry of zip.eachEntry()) {
    names.push(entry.fileName)
  }
  return names
}

const projectButton = (page: Page) => page.getByRole('button', { name: 'Project', exact: true })
const menuOf = (page: Page) => page.getByRole('menu', { name: 'Project' })
const exportItem = (page: Page) => menuOf(page).getByRole('menuitem', { name: 'Export to Windows', exact: true })

/**
 * Opens the menu `Project` with Enter on the focused button, and moves to `Export to Windows`.
 */
const openAtExport = async (page: Page): Promise<void> => {
  await expect(projectButton(page)).toBeFocused({ timeout: MENU_MS })
  await page.keyboard.press('Enter')
  await expect(menuOf(page).getByRole('menuitem', { name: 'Build' })).toBeFocused({ timeout: MENU_MS })
  await page.keyboard.press('ArrowDown')
  await expect(exportItem(page)).toBeFocused({ timeout: MENU_MS })
}

test('Export to Windows gives a zip to download, and the lines of a failure', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Started[] = []
  const folders: string[] = []
  let link: Awaited<ReturnType<typeof openTestLink>> | undefined
  try {
    const folder = await realpath(await mkdtemp(join(tmpdir(), 'wishem-project-export-')))
    folders.push(folder)
    const project = join(folder, 'my-game')
    const release = join(folder, 'release')
    const zip = join(project, 'build', 'my-game-windows.zip')
    await startServer(folder, release, started)
    link = await openTestLink(await webSocketChannel(new WebSocket(e2eLink('project-export'))), [
      { id: 'guide', kind: 'output' },
    ])
    const guide: Port = link.ports.guide
    const playOf = (): ConstructEntry | undefined =>
      (guide.read().constructs as ConstructList | undefined)?.constructs.play

    await page.goto('/', { timeout: WAIT_MS })
    await expect(page.getByRole('banner').getByText('my-game', { exact: true })).toBeVisible()
    await page
      .getByRole('complementary', { name: 'Run' })
      .getByRole('toolbar', { name: 'Product controls' })
      .getByRole('button', { name: 'Run', exact: true })
      .click({ timeout: WAIT_MS })
    await expect.poll(() => playOf()?.status, { timeout: PLAY_MS }).toBe('running')
    const playSeq = playOf()?.startSeq
    expect(typeof playSeq).toBe('number')

    // Tab to `Project`, and choose `Export to Windows` with the keyboard. The hold keeps the build running.
    const button = projectButton(page)
    for (let presses = 0; presses < 40; presses += 1) {
      if (await button.evaluate((element) => element === document.activeElement)) {
        break
      }
      await page.keyboard.press('Tab')
    }
    await openAtExport(page)
    await page.keyboard.press('Enter')
    await expect(menuOf(page)).toBeHidden({ timeout: MENU_MS })
    await expect(button).toBeFocused({ timeout: MENU_MS })
    const mark = page.getByRole('status').filter({ hasText: 'Exporting' })
    await expect(mark).toHaveText('ExportingBuilding the game')
    await page.keyboard.press('Enter')
    await expect(exportItem(page)).toHaveAttribute('data-disabled', '', { timeout: MENU_MS })
    await page.keyboard.press('Escape')
    await expect(menuOf(page)).toBeHidden({ timeout: MENU_MS })

    await writeFile(release, '')
    const line = page.getByRole('status').filter({ hasText: 'Exported:' })
    await expect(line).toHaveText('Exported: build/my-game-windows.zip Download', { timeout: BUILD_MS + EXPORT_MS })
    await expect(mark).toBeHidden()

    // `Download` is the Tab stop after the buttons of the bar.
    const download = line.getByRole('link', { name: 'Download' })
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(download).toBeFocused({ timeout: MENU_MS })
    const [saved] = await Promise.all([
      page.waitForEvent('download', { timeout: DOWNLOAD_MS }),
      page.keyboard.press('Enter'),
    ])
    expect(saved.suggestedFilename()).toBe('my-game-windows.zip')
    const copy = join(folder, 'download.zip')
    await saved.saveAs(copy)
    expect(await entryNames(copy)).toEqual(
      expect.arrayContaining(['my-game/my-game.exe', 'my-game/resources/app/build/run.mjs']),
    )
    expect((await readFile(copy)).equals(await readFile(zip))).toBe(true)
    expect(existsSync(join(project, 'build', 'my-game'))).toBe(false)
    expect(playOf()).toMatchObject({ status: 'running', startSeq: playSeq })

    // A product script that throws at load.
    await writeFile(join(project, 'product', 'scripts', 'Roll.ts'), "throw new Error('broken at load')\n")
    await button.focus()
    await openAtExport(page)
    await page.keyboard.press('Enter')
    const alert = page.getByRole('alert').filter({ hasText: 'The export failed.' })
    await expect(alert).toBeVisible({ timeout: BUILD_MS + EXPORT_MS })
    await expect(line).toBeHidden()
    // The one line of the build, with no absolute path.
    await expect(alert.locator('pre')).toHaveText(
      'wishem: the product scripts are not correct: Roll.ts: the code file cannot be loaded: broken at load',
    )
  } finally {
    await runEach([
      () => {
        link?.close()
      },
      ...started.map(
        ({ child, output }) =>
          () =>
            endServer(child, output, STOP_MS),
      ),
      ...folders.map((folder) => () => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })),
    ])
  }
})
