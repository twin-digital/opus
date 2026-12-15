// The stage after a restart of `play` that loads a new package, on its own server `--agent-packages`.
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { within } from './bytes-support.js'
import { e2eUrl } from './e2e-urls.js'
import { countOf, parts } from './reload-support.js'
import { selectTab } from './select-tab.js'
import { endServer } from './server-cleanup.js'
import { writeOnce } from './write-script.js'

const root = join(import.meta.dirname, '..')

/**
 * The limits: the start of the server (expected under 10 s), its stop (expected under 2 s), the load of the page
 * (expected under 2 s), the first picture of `play` (expected under 2 s), the restart with the new link of the stage
 * (expected under 6 s), each action on the page (expected under 0.5 s), each read of the page state and the save of a
 * file (expected under 0.3 s), and each other wait (expected under 1 s).
 */
const START_MS = 45_000
const STOP_MS = 15_000
const PAGE_MS = 6000
const DRAW_MS = 6000
const RESTART_MS = 20_000
const STATE_MS = 3000
const ACTION_MS = 2000
const QUICK_MS = 1000
const TEST_MS = 50_000

const expect = baseExpect.configure({ timeout: STATE_MS })

const DOWN = 'The product is not reachable. The page tries again.'
const NEW_PACKAGE =
  'wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: ' +
  'The package noise was installed after the start of play. ' +
  'Play starts again to load noise when no task runs and no fault is held.'
const RESTARTED = /^wishem: construct play started again in the process \d+ to load noise\.$/m

const COUNT_OF_NOISE = `import { step } from 'noise'
import type { Handlers } from './Count.script.gen.js'

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + step() } : undefined),
} satisfies Handlers
`

let server: { child: ChildProcess; output: () => string } | undefined
let project = ''

test.beforeAll(async () => {
  test.setTimeout(START_MS + 2 * STATE_MS)
  const { port } = new URL(e2eUrl('stage-restart'))
  const args = ['scripts/e2e-server.ts', '--agent-packages', '--port', port]
  const child = spawn('node', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let text = ''
  server = { child, output: () => text }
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
  const info = await fetch(`${e2eUrl('stage-restart')}/__packages-info`, { signal: AbortSignal.timeout(STATE_MS) })
  project = ((await info.json()) as { folders: { project: string } }).folders.project
})

test.afterAll(async () => {
  test.setTimeout(STOP_MS * 2)
  if (server !== undefined) {
    await endServer(server.child, server.output, STOP_MS)
  }
})

interface Seen {
  counts: number[]
  down: { at: number; count: number | undefined } | undefined
  upAt: number | undefined
  /**
   * A stage link that the page opens after the start of the watch got a message.
   */
  linked: boolean
  /**
   * The states from the first down state to the new link that have no picture.
   */
  noPicture: number
  /**
   * The states with no note that come after the first down state and before the new link.
   */
  noNote: number
}

/**
 * Records each state of the stage in the page, so that no short state is lost between two reads of the test.
 */
const watchStage = (page: Page) =>
  within(
    'start of the watch of the stage',
    page.evaluate((message) => {
      const seen: Seen = { counts: [], down: undefined, upAt: undefined, linked: false, noPicture: 0, noNote: 0 }
      window.WebSocket = class extends window.WebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols)
          if (this.url.endsWith('/constructs/play/link')) {
            this.addEventListener('message', () => {
              seen.linked = true
            })
          }
        }
      }
      const read = () => {
        const text = document.querySelector('[aria-label="Stage"]')?.textContent ?? ''
        const found = /Count:? (\d+)/.exec(text)?.[1]
        const count = found === undefined ? undefined : Number(found)
        if (count !== undefined && count !== seen.counts.at(-1)) {
          seen.counts.push(count)
        }
        const note = text.includes(message)
        if (note) {
          seen.down ??= { at: Date.now(), count }
        }
        if (seen.down === undefined || seen.upAt !== undefined) {
          return
        }
        if (count === undefined) {
          seen.noPicture += 1
        }
        if (!note && !seen.linked) {
          seen.noNote += 1
        }
        if (!note && seen.linked && count !== undefined) {
          seen.upAt = Date.now()
        }
      }
      new MutationObserver(read).observe(document.body, { subtree: true, childList: true, characterData: true })
      read()
      Object.assign(window, { stageSeen: seen })
    }, DOWN),
    QUICK_MS,
  )

const seenOf = (page: Page) => page.evaluate(() => (window as unknown as { stageSeen: Seen }).stageSeen)

test('the stage connects again after a restart of play that loads a new package', async ({ page }) => {
  test.setTimeout(TEST_MS)
  const links = { opened: 0, open: 0, most: 0 }
  page.on('websocket', (socket) => {
    if (!socket.url().endsWith('/constructs/play/link')) {
      return
    }
    links.opened += 1
    links.open += 1
    links.most = Math.max(links.most, links.open)
    socket.on('close', () => {
      links.open -= 1
    })
  })
  let loads = 0
  page.on('load', () => {
    loads += 1
  })
  await page.goto('/', { timeout: PAGE_MS })
  const { stage, control } = parts(page)
  await control('Run').click({ timeout: ACTION_MS })
  await expect.poll(() => countOf(stage), { timeout: DRAW_MS }).toBeGreaterThan(5)
  await watchStage(page)

  await selectTab(page, 'Packages', ACTION_MS)
  const panel = page
    .locator('[data-slot="header"]')
    .filter({ has: page.getByRole('heading', { name: 'Packages', level: 2 }) })
    .locator('..')
  await panel.getByLabel('Name', { exact: true }).fill('noise', { timeout: ACTION_MS })
  await panel.getByLabel('Range', { exact: true }).fill('^1.0.0', { timeout: ACTION_MS })
  await panel.getByRole('button', { name: 'Add package' }).click({ timeout: ACTION_MS })
  await expect(panel.locator('li[data-package="noise"]')).toContainText('1.0.0')
  await expect(panel.locator('[data-slot="header"]')).toContainText('Installed')
  expect(links).toEqual({ opened: 1, open: 1, most: 1 })
  expect((await within('read of the stage', seenOf(page), QUICK_MS)).down).toBeUndefined()

  const saved = Date.now()
  const file = join(project, 'product', 'scripts', 'Count.ts')
  await within('save of Count.ts', writeOnce(file, COUNT_OF_NOISE), QUICK_MS)
  await expect
    .poll(() => server?.output(), { message: 'the line of the restart', timeout: RESTART_MS })
    .toMatch(RESTARTED)
  const output = server?.output() ?? ''
  expect(output.slice(0, output.search(RESTARTED)), 'the line of the earlier process').toContain(NEW_PACKAGE)

  // The new link shows a count that is more than the count of the link that closed.
  await expect
    .poll(
      async () => {
        const { counts, down, upAt } = await seenOf(page)
        const last = down?.count
        return upAt !== undefined && last !== undefined && (counts.at(-1) ?? 0) > last
      },
      { message: 'the new link of the stage', timeout: Math.max(1, saved + RESTART_MS - Date.now()) },
    )
    .toBe(true)

  const { counts, down, upAt, noPicture, noNote } = await within('read of the stage', seenOf(page), QUICK_MS)
  console.log(
    `stage restart: ${String((upAt ?? 0) - saved)} ms from the save to the new link, ` +
      `${String((upAt ?? 0) - (down?.at ?? 0))} ms with no link`,
  )
  // The stage kept the picture and the note while the link was down, and no count went back.
  expect(down?.count).toBeGreaterThan(5)
  expect({ noPicture, noNote }).toEqual({ noPicture: 0, noNote: 0 })
  expect(counts).toEqual(counts.toSorted((a, b) => a - b))
  expect(links.opened).toBeGreaterThan(1)
  expect(links).toMatchObject({ open: 1, most: 1 })
  expect(loads).toBe(1)
})
