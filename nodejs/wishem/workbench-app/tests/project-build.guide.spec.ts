/**
 * Runs the steps of "Step 2: the build from the page, by hand" of the change 1664-app-bar-build on its own server
 * `--project-build`, and compares the build with the build of `wishem build`.
 */
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import type { ConstructEntry, ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { buildInputs, type BuildPart } from '@thrashplay/wishem-product-build/part'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { endServer, runEach, signalGroup } from './server-cleanup.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')
const CLI = join(root, '..', 'command', 'dist', 'cli.js')

/**
 * The limits. Each is at least 3 times the expected time: the start of a server (expected under 10 s), a build of the
 * page or of the command (expected 20 s), the run of `play` (expected 2 s), the stop of a server (expected under 2 s),
 * the opening of a menu (expected 100 ms), and each other wait (expected under 1 s).
 *
 * The test has 1 start (90 s), 4 builds (480 s), 1 run of `play` (30 s), 1 stop with its kill (15 s), 20 menu waits
 * (60 s), and 10 other waits (100 s). Its limit is 930 seconds: the sum of 775 s plus 20 percent. Each wait is less
 * than the limit of the test.
 */
const START_MS = 90_000
const BUILD_MS = 120_000
const COMMAND_MS = 120_000
const PLAY_MS = 30_000
const STOP_MS = 15_000
const MENU_MS = 3_000
const WAIT_MS = 10_000
const TEST_MS = 930_000

const expect = baseExpect.configure({ timeout: WAIT_MS })

interface Started {
  child: ChildProcess
  output: () => string
}

const startServer = async (folder: string, release: string, started: Started[]): Promise<Started> => {
  const { port } = new URL(e2eUrl('project-build'))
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

interface CommandRun {
  code: number | null
  stdout: string
  stderr: string
}

/**
 * Runs `wishem build` of the project in `cwd` in its own process group, with a limit of `COMMAND_MS`.
 */
const runBuildCommand = async (cwd: string, running: ChildProcess[]): Promise<CommandRun> => {
  const args = [
    CLI,
    'build',
    '--product',
    'product/model',
    '--product-scripts',
    './product/scripts',
    '--product-views',
    'product/views/react',
    '--name',
    'my-game',
    '--out',
    'build/my-game',
    '--replace',
  ]
  const child = spawn('node', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  running.push(child)
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk: Buffer) => {
    stdout += chunk.toString()
  })
  child.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  let timer: NodeJS.Timeout | undefined
  try {
    const code = await new Promise<number | null>((resolve, reject) => {
      timer = setTimeout(() => {
        signalGroup(child, 'SIGKILL')
        reject(new Error(`No end of the command in ${String(COMMAND_MS)} ms:\n${stdout}\n${stderr}`))
      }, COMMAND_MS)
      child.once('error', reject)
      child.once('close', resolve)
    })
    return { code, stdout, stderr }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Ends the process group of each command that runs.
 */
const endCommands = (children: ChildProcess[]) => {
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      signalGroup(child, 'SIGKILL')
    }
  }
}

/**
 * The files of a folder as paths with `/`, in order.
 */
const filesOf = async (folder: string): Promise<string[]> => {
  const entries = await readdir(folder, { recursive: true })
  const files: string[] = []
  for (const entry of entries) {
    if ((await stat(join(folder, entry))).isFile()) {
      files.push(entry.split(sep).join('/'))
    }
  }
  return files.sort()
}

/**
 * The files of two folders that differ in the file list or in the bytes.
 */
const differences = async (first: string, second: string): Promise<string[]> => {
  const [left, right] = [await filesOf(first), await filesOf(second)]
  const found = [
    ...left.filter((file) => !right.includes(file)).map((file) => `only in the page build: ${file}`),
    ...right.filter((file) => !left.includes(file)).map((file) => `only in the command build: ${file}`),
  ]
  for (const file of left.filter((entry) => right.includes(entry))) {
    const [one, two] = [await readFile(join(first, file)), await readFile(join(second, file))]
    if (!one.equals(two)) {
      found.push(`bytes differ: ${file} (${String(one.length)} and ${String(two.length)} bytes)`)
    }
  }
  return found
}

/**
 * The lines with the root removed as the runner does: `<root>/` to nothing, and a lone `<root>` to `.`.
 */
const relative = (lines: string[], folder: string) =>
  lines.map((line) => line.replaceAll(`${folder}${sep}`, '').replaceAll(folder, '.'))

const menuOf = (page: Page) => page.getByRole('menu', { name: 'Project' })
const buildItem = (page: Page) => menuOf(page).getByRole('menuitem', { name: 'Build', exact: true })
const projectButton = (page: Page) => page.getByRole('button', { name: 'Project', exact: true })

/**
 * Opens the menu `Project` with a click, and gives the item `Build`.
 */
const openMenu = async (page: Page): Promise<Locator> => {
  await projectButton(page).click({ timeout: MENU_MS })
  await expect(menuOf(page)).toBeVisible({ timeout: MENU_MS })
  return buildItem(page)
}

/**
 * The lines of the alert of a failed build.
 */
const alertLines = async (page: Page): Promise<string[]> => {
  const alert = page.getByRole('alert').filter({ hasText: 'The build failed.' })
  const text = (await alert.locator('pre').textContent({ timeout: WAIT_MS })) ?? ''
  return text.split('\n').filter((line) => line !== '')
}

test('the app bar shows the project, and a build from the page gives the build of the command', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const started: Started[] = []
  const commands: ChildProcess[] = []
  const folders: string[] = []
  let link: Awaited<ReturnType<typeof openTestLink>> | undefined
  try {
    const folder = await realpath(await mkdtemp(join(tmpdir(), 'wishem-project-build-')))
    folders.push(folder)
    const project = join(folder, 'my-game')
    const release = join(folder, 'release')
    await startServer(folder, release, started)
    link = await openTestLink(await webSocketChannel(new WebSocket(e2eLink('project-build'))), [
      { id: 'guide', kind: 'input' },
    ])
    const guide: Port = link.ports.guide
    const partOf = () => guide.read().build as BuildPart
    const playOf = (): ConstructEntry | undefined =>
      (guide.read().constructs as ConstructList | undefined)?.constructs.play
    // Waits for a state of the link: `check` holds after an event.
    const until = (name: string, check: () => boolean, ms: number) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          unsubscribe()
          reject(new Error(`Timeout of ${String(ms)} ms while waiting for: ${name}`))
        }, ms)
        const done = () => {
          if (check()) {
            clearTimeout(timer)
            unsubscribe()
            resolve()
          }
        }
        const unsubscribe = guide.subscribe(done)
        done()
      })

    // AC1: the app bar shows the name of the project.
    await page.goto('/', { timeout: WAIT_MS })
    await expect(page.getByRole('banner').getByText('my-game', { exact: true })).toBeVisible()
    await page.evaluate(() => {
      Reflect.set(window, '__guideLoaded', true)
    })

    // AC7: Tab to `Project`, Enter opens, Down Arrow and Up Arrow move, and Escape closes.
    const button = projectButton(page)
    for (let presses = 0; presses < 40; presses += 1) {
      if (await button.evaluate((element) => element === document.activeElement)) {
        break
      }
      await page.keyboard.press('Tab')
    }
    await expect(button).toBeFocused({ timeout: MENU_MS })
    await page.keyboard.press('Enter')
    await expect(menuOf(page)).toBeVisible({ timeout: MENU_MS })
    await expect(buildItem(page)).toBeFocused({ timeout: MENU_MS })
    await page.keyboard.press('ArrowDown')
    await expect(menuOf(page).getByRole('menuitem', { name: 'Export to Windows', exact: true })).toBeFocused({
      timeout: MENU_MS,
    })
    await page.keyboard.press('ArrowUp')
    await expect(buildItem(page)).toBeFocused({ timeout: MENU_MS })
    await page.keyboard.press('Escape')
    await expect(menuOf(page)).toBeHidden({ timeout: MENU_MS })
    await expect(button).toBeFocused({ timeout: MENU_MS })

    // AC6, the start: `play` runs, and its `startSeq` is known.
    await page
      .getByRole('complementary', { name: 'Run' })
      .getByRole('toolbar', { name: 'Product controls' })
      .getByRole('button', { name: 'Run', exact: true })
      .click({ timeout: WAIT_MS })
    await until('play runs', () => playOf()?.status === 'running', PLAY_MS)
    const playSeq = playOf()?.startSeq
    expect(typeof playSeq).toBe('number')

    // The build starts, and the hold keeps it running.
    await (await openMenu(page)).click({ timeout: MENU_MS })
    await until('the part build runs', () => partOf().state.status === 'running', WAIT_MS)
    const running = partOf().state
    expect(running.status).toBe('running')

    // AC5: the second choice and a second input change nothing.
    await expect(page.getByRole('status').filter({ hasText: 'Building' })).toBeVisible()
    const item = await openMenu(page)
    await expect(item).toHaveAttribute('data-disabled', '', { timeout: MENU_MS })
    await item.click({ force: true, timeout: MENU_MS })
    expect(await guide.submit(buildInputs.start())).toMatchObject({ ok: false })
    expect(partOf().state).toEqual(running)
    await page.keyboard.press('Escape')
    await expect(menuOf(page)).toBeHidden({ timeout: MENU_MS })

    // AC2 and AC3: the file `release` ends the hold, and the build ends.
    await writeFile(release, '')
    await expect(page.getByText('Built: build/my-game', { exact: true })).toBeVisible({ timeout: BUILD_MS })
    expect(partOf().state).toEqual({ status: 'done', folder: 'build/my-game' })
    expect(existsSync(join(project, 'build', 'my-game', 'product.json'))).toBe(true)
    expect(existsSync(join(project, 'build', 'my-game.tar.gz'))).toBe(true)

    // AC6: `play` keeps its start, and the page did not load again.
    expect(playOf()).toMatchObject({ status: 'running', startSeq: playSeq })
    expect(await page.evaluate(() => Reflect.get(window, '__guideLoaded') === true)).toBe(true)

    // The same files as the command, in a copy of the project with no build.
    const copyFolder = await realpath(await mkdtemp(join(tmpdir(), 'wishem-project-build-command-')))
    folders.push(copyFolder)
    const copy = join(copyFolder, 'my-game')
    const skip = join(project, 'build')
    await cp(project, copy, { recursive: true, filter: (source) => source !== skip && !source.startsWith(skip + sep) })
    expect(existsSync(CLI)).toBe(true)
    const built = await runBuildCommand(copy, commands)
    expect({ code: built.code, stderr: built.stderr }).toEqual({ code: 0, stderr: '' })
    expect(await differences(join(project, 'build', 'my-game'), join(copy, 'build', 'my-game'))).toEqual([])

    // AC4: a product script that throws at load gives the same lines in the page and in the command.
    for (const where of [project, copy]) {
      await writeFile(join(where, 'product', 'scripts', 'Roll.ts'), "throw new Error('broken at load')\n")
    }
    await (await openMenu(page)).click({ timeout: MENU_MS })
    await expect(page.getByRole('alert').filter({ hasText: 'The build failed.' })).toBeVisible({ timeout: BUILD_MS })
    const shown = await alertLines(page)
    const failed = await runBuildCommand(copy, commands)
    expect(failed.code).not.toBe(0)
    const printed = failed.stderr.split('\n').filter((line) => line !== '')
    expect(shown.length).toBeGreaterThan(0)
    expect(shown).toEqual(relative(printed, copy))
    expect(shown.filter((line) => line.includes(project) || line.includes(copy))).toEqual([])
    expect(shown.some((line) => line.includes('Roll.ts: the code file cannot be loaded: broken at load'))).toBe(true)
  } finally {
    await runEach([
      () => {
        link?.close()
      },
      () => {
        endCommands(commands)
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
