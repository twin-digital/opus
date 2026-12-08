// The folder `T` and the tools of the automated test guide of the code in the state (#1013).
import { vi } from 'vitest'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'
import type { CodePart } from '@thrashplay/wishem-core'
import {
  hubInputs,
  openLink,
  webSocketChannel,
  type Port,
  type RecordedInput,
  type RemoteLink,
} from '@thrashplay/wishem-hub'
import { startWorkbench, type Workbench, type WorkbenchOptions } from '../../scripts/start.js'

const here = import.meta.dirname
const packageRoot = join(here, '..', '..')
const wishemRoot = join(packageRoot, '..')

/**
 * The base of the folders `T`. `.gitignore` of the package ignores it.
 */
export const GUIDE_BASE = join(packageRoot, '.e2e-code-guide')

export const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
export const RENAMES = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
export const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'

/**
 * The limit of each wait. The longest step takes about 5 seconds.
 */
export const WAIT_MS = 30_000

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/

/**
 * The folders of the guide, with their sources.
 */
export interface GuideFolders {
  root: string
  wb: string
  wbs: string
  wbv: string
  model: string
  scripts: string
  views: string
  /**
   * The source folder of each folder, and the names that the copy holds.
   */
  sources: readonly { folder: string; source: string; names?: readonly string[] }[]
}

/**
 * Makes `T` with its copies, as in the step 1 of the guide.
 */
export const makeGuideFolders = (): GuideFolders => {
  mkdirSync(GUIDE_BASE, { recursive: true })
  const root = mkdtempSync(join(GUIDE_BASE, 'run-'))
  const folders = {
    wb: join(root, 'wb'),
    wbs: join(root, 'wbs'),
    wbv: join(root, 'wbv'),
    model: join(root, 'model'),
    scripts: join(root, 'scripts'),
    views: join(root, 'views'),
  }
  const names = ['AppBar.tsx', 'AppBar.view.json']
  const sources = [
    { folder: folders.wb, source: join(wishemRoot, 'workbench', 'model') },
    { folder: folders.wbs, source: join(wishemRoot, 'workbench', 'scripts') },
    { folder: folders.wbv, source: join(packageRoot, 'src', 'views'), names },
    { folder: folders.model, source: join(wishemRoot, 'sample-product', 'model') },
    { folder: folders.scripts, source: join(wishemRoot, 'sample-product', 'scripts') },
    { folder: folders.views, source: join(wishemRoot, 'sample-product', 'views', 'react') },
  ]
  for (const { folder, source, names: only } of sources) {
    cpSync(source, folder, {
      recursive: true,
      filter: (path) =>
        !TEST_FILE.test(path) &&
        (only === undefined || path === source || only.includes(path.slice(source.length + 1))),
    })
  }
  return { root, ...folders, sources }
}

export const removeGuideFolders = (folders: GuideFolders) => {
  rmSync(folders.root, { recursive: true, force: true })
}

/**
 * The names that a folder holds that its source (limited to the copied names) does not, and the names that differ.
 */
export const differences = (folders: GuideFolders): string[] =>
  folders.sources.flatMap(({ folder, source, names }) => {
    const expected = readdirSync(source).filter(
      (name) => !TEST_FILE.test(name) && (names === undefined || names.includes(name)),
    )
    const actual = readdirSync(folder).filter((name) => name !== '.wishem')
    const wrong = [
      ...actual.filter((name) => !expected.includes(name)).map((name) => `${folder}/${name}: extra`),
      ...expected.filter((name) => !actual.includes(name)).map((name) => `${folder}/${name}: missing`),
      ...expected
        .filter((name) => actual.includes(name) && statSync(join(source, name)).isFile())
        .filter((name) => readFileSync(join(folder, name), 'utf8') !== readFileSync(join(source, name), 'utf8'))
        .map((name) => `${folder}/${name}: bytes`),
    ]
    return wrong
  })

/**
 * Writes a file in one step: a temporary file next to it, and a rename, as an editor does.
 */
export const save = (path: string, text: string) => {
  const temporary = `${path}.save`
  writeFileSync(temporary, text)
  renameSync(temporary, path)
}

export const read = (path: string) => readFileSync(path, 'utf8')

export const entriesOf = (folder: string) => (existsSync(folder) ? readdirSync(folder) : [])

/**
 * The files `.*.tmp` and `.*.wishem-old` in a folder and its sub-folders.
 */
export const leftovers = (folder: string): string[] =>
  !existsSync(folder) ?
    []
  : readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? leftovers(join(folder, entry.name))
      : /^\..*\.(?:tmp|wishem-old)$/.test(entry.name) ? [join(folder, entry.name)]
      : [],
    )

/**
 * A client of a link with one input port and one output port. It keeps each applied input.
 */
export interface Client {
  link: RemoteLink
  input: Port
  output: Port
  applied: RecordedInput[]
  close: () => void
}

/**
 * A running workbench of the guide, and the means to wait for its events.
 */
export interface Guide {
  folders: GuideFolders
  workbench: Workbench
  lines: string[]
  syncs: {
    store: string
    cause: string
    written: readonly string[]
    taken: readonly string[]
    removed: readonly string[]
    held: readonly string[]
  }[]
  /**
   * Waits at most `ms` until the check is true. The check runs after each line, each job, and each applied input.
   */
  until: (check: () => boolean, what: string, ms?: number) => Promise<void>
  /**
   * The page address of the link, `ws://127.0.0.1:<port>/link`.
   */
  pageLink: string
  /**
   * The page address of the link of a product construct.
   */
  playLink: (id: string) => string
  /**
   * Opens a client of a link. Each applied input wakes the waits.
   */
  connect: (address: string, id?: string) => Promise<Client>
  close: () => Promise<void>
}

/**
 * Starts the workbench of the guide in this process, with the page server of Vite and a process for each script process.
 */
export const startGuide = async (folders: GuideFolders, extra: Partial<WorkbenchOptions> = {}): Promise<Guide> => {
  const lines: string[] = []
  const syncs: Guide['syncs'] = []
  const clients: Client[] = []
  const waiters = new Set<() => void>()
  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }
  const until: Guide['until'] = (check, what, ms = WAIT_MS) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(test)
        reject(new Error(`no ${what} in ${String(ms)} ms. Last lines:\n${lines.slice(-20).join('\n')}`))
      }, ms)
      const test = () => {
        if (check()) {
          clearTimeout(timer)
          waiters.delete(test)
          resolve()
        }
      }
      waiters.add(test)
      test()
    })
  const workbench = await startWorkbench({
    model: folders.wb,
    scripts: folders.wbs,
    views: folders.wbv,
    product: folders.model,
    productScripts: folders.scripts,
    productViews: folders.views,
    port: 0,
    hubPort: 0,
    viewTypes: false,
    log: (line) => {
      lines.push(line)
      notify()
    },
    onStorageIdle: () => {
      notify()
    },
    onCodeSync: (store, sync) => {
      syncs.push({ store, ...sync })
      notify()
    },
    ...extra,
  })
  const port = new URL(workbench.pageUrl).port
  const connect: Guide['connect'] = async (address, id = 'guide') => {
    const link = await openLink(await webSocketChannel(new WebSocket(address)), [
      { id, kind: 'input' },
      { id: `${id}-watch`, kind: 'output' },
    ])
    const applied: RecordedInput[] = []
    link.ports[`${id}-watch`].subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
      notify()
    })
    const client = {
      link,
      input: link.ports[id],
      output: link.ports[`${id}-watch`],
      applied,
      close: () => {
        link.close()
      },
    }
    clients.push(client)
    return client
  }
  return {
    folders,
    workbench,
    lines,
    syncs,
    until,
    pageLink: `ws://127.0.0.1:${port}/link`,
    playLink: (id) => `ws://127.0.0.1:${port}/constructs/${id}/link`,
    connect,
    close: async () => {
      for (const client of clients.splice(0)) {
        client.close()
      }
      await workbench.close()
    },
  }
}

/**
 * The clients of a guide with a running `play`, and the steps that the tests repeat.
 */
export interface Driven {
  workbench: Client
  play: Client
  /**
   * Sends one `time/advance` to `play`. Waits for the report of the send. Gives the change of the count.
   */
  advance: () => Promise<number>
  /**
   * Changes the title. Gives the change of `renames`.
   */
  rename: (value: string) => Promise<number>
  renamesOf: () => number
  /**
   * The status of the entry `play` of the construct list.
   */
  status: () => string | undefined
}

/**
 * Connects to the workbench, starts `play` with no clock, and connects to it.
 */
export const drive = async (guide: Guide): Promise<Driven> => {
  const workbench = await guide.connect(guide.pageLink, 'guide')
  const result = await workbench.input.submit(constructInputs.start('play', { running: false }))
  if (!result.ok) {
    throw new Error(`start of play failed: ${JSON.stringify(result)}`)
  }
  await guide.until(() => guide.lines.some((line) => line.includes('construct play runs, link at')), 'the line of play')
  const play = await guide.connect(guide.playLink('play'), 'guide-play')
  const renamesOf = () => Number(fieldOf(workbench, RENAMES) ?? 0)
  return {
    workbench,
    play,
    renamesOf,
    status: () =>
      (workbench.output.read().constructs as { constructs: Record<string, { status: string } | undefined> }).constructs
        .play?.status,
    advance: async () => {
      const before = countOf(play)
      const sent = await workbench.input.submit(
        constructInputs.send('play', { type: 'time/advance', payload: { ms: 50 } }),
      )
      if (!sent.ok) {
        throw new Error(`send failed: ${JSON.stringify(sent)}`)
      }
      await guide.until(() => countOf(play) !== before, 'the change of the count')
      // The construct manager records a `constructs/report` with `lastSend` after the send.
      const seq = (sent as { seq: number }).seq
      await guide.until(
        () =>
          workbench.applied.some(
            (input) =>
              input.type === 'constructs/report' &&
              (input.payload as { lastSend?: { seq: number } }).lastSend?.seq === seq,
          ),
        'the report of the send',
      )
      return countOf(play) - before
    },
    rename: async (value) => {
      const before = renamesOf()
      const sent = await workbench.input.submit({
        type: 'store/set-field',
        payload: { component: APP_BAR_COMPONENT, field: TITLE, value },
      })
      if (!sent.ok) {
        throw new Error(`rename failed: ${JSON.stringify(sent)}`)
      }
      await guide.until(() => renamesOf() !== before, 'the change of the renames')
      return renamesOf() - before
    },
  }
}

/**
 * `MARK` of the guide: a `set-field` that changes nothing. It gives a position.
 */
export const mark = async (client: Client): Promise<number> => {
  const result = await client.input.submit({
    type: 'store/set-field',
    payload: { component: APP_BAR_COMPONENT, field: TITLE, value: 'Wishem' },
  })
  if (!result.ok) {
    throw new Error(`MARK failed: ${JSON.stringify(result)}`)
  }
  return (result as { seq: number }).seq
}

export const rewindInput = (seq: number) => hubInputs.rewind(seq)

/**
 * The count of the part `store` of a product construct link.
 */
export const countOf = (client: Client) =>
  Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(client.output.read().store))?.[1])

export const codeOf = (client: Client, id = 'code') => client.output.read()[id] as CodePart | undefined

/**
 * The IDs of the processes that have `text` in their command line.
 */
export const processesOf = (text: string): number[] =>
  spawnSync('pgrep', ['-f', text], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

/**
 * Waits at most `ms` until no process has `text` in its command line. Gives the IDs that are left.
 */
export const untilNoProcess = async (text: string, ms = 10_000): Promise<number[]> => {
  let found = processesOf(text)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        found = processesOf(text)
        if (found.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: ms, interval: 100 },
    )
    .catch(() => undefined)
  return found
}

/**
 * The value of a field of the first component of the part `store`.
 */
export const fieldOf = (client: Client, field: string): unknown => {
  const store = client.output.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }
  return store.entities[0]?.components[0]?.fields[field]
}
