// Helpers of the tests of the test guide: real processes in their own process groups, and a link client.
import { spawn, spawnSync } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { timeInputs } from '@thrashplay/wishem-clock'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { reapWhenParentDies } from '../src/run/reap.ts'

export const WISHEM = join(import.meta.dirname, '..', '..', 'command', 'dist', 'cli.js')
export const SAMPLE = join(import.meta.dirname, '..', '..', 'sample-product')
export const GODOT_VIEWS = join(import.meta.dirname, '..', '..', 'renderer-godot', 'godot', 'views')
export const SCRIPTS = join(SAMPLE, 'scripts')

export const BLUE = '#1d4ed8'
export const RED = '#b91c1c'
export const EDIT_COLOR = '#7c3aed'

export interface Proc {
  readonly child: ChildProcess
  /**
   * The lines of stdout and stderr, in the order of arrival.
   */
  readonly lines: string[]
  readonly stderr: string[]
  /**
   * Resolves with the exit code (null after a kill by a signal).
   */
  readonly exit: Promise<number | null>
  kill(signal?: NodeJS.Signals): void
}

// Node.js prints a warning on stderr for --allow-net (experimental).
const NODE_WARNING = /^\(node:\d+\) ExperimentalWarning: |^\(Use `node --trace-warnings /

const groups = new Set<number>()
const folders: string[] = []

const killGroup = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(-pid, signal)
  } catch {
    // The group has ended.
  }
}

/**
 * Starts a program in its own process group. `cleanup` kills each group that is left.
 */
export const start = (command: string, args: string[], cwd?: string): Proc => {
  const child = spawn(command, args, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const pid = child.pid
  if (pid !== undefined) {
    groups.add(pid)
    reapWhenParentDies(pid)
  }
  const lines: string[] = []
  const stderr: string[] = []
  const collect = (stream: NodeJS.ReadableStream, into: string[] | undefined) => {
    let rest = ''
    stream.on('data', (chunk: Buffer) => {
      const parts = (rest + chunk.toString()).split('\n')
      rest = parts.pop() ?? ''
      for (const line of parts) {
        if (NODE_WARNING.test(line)) {
          continue
        }
        lines.push(line)
        into?.push(line)
      }
    })
  }
  collect(child.stdout, undefined)
  collect(child.stderr, stderr)
  const exit = new Promise<number | null>((resolve) => {
    child.on('close', resolve)
  })
  return {
    child,
    lines,
    stderr,
    exit,
    kill: (signal = 'SIGTERM') => {
      if (pid !== undefined) {
        killGroup(pid, signal)
      }
    },
  }
}

/**
 * Kills each process group of the test, and removes each folder that `tempFolder` made.
 */
export const cleanup = async () => {
  for (const pid of groups) {
    killGroup(pid, 'SIGKILL')
  }
  groups.clear()
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
}

/**
 * A new folder in the temporary folder of the system, outside the repository.
 */
export const tempFolder = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-guide-'))
  folders.push(folder)
  return folder
}

// eslint-disable-next-line wishem/no-fixed-wait -- quiet windows, and the retry interval of `waitFor` (node:test has none)
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Polls until `find` gives a value. Each wait has its own limit.
 */
export const waitFor = async <T>(what: string, find: () => T | undefined, ms: number): Promise<T> => {
  const deadline = Date.now() + ms
  for (;;) {
    const found = find()
    if (found !== undefined) {
      return found
    }
    if (Date.now() > deadline) {
      throw new Error(`Timeout while waiting for: ${what}`)
    }
    await sleep(25)
  }
}

/**
 * Rejects when the promise does not settle in `ms`.
 */
export const within = <T>(what: string, promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout while waiting for: ${what}`))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })

/**
 * Runs `wishem build` for the sample product. Gives the process, which has ended.
 */
export const buildSample = async (
  out: string,
  kind: 'page' | 'godot',
  ms: number,
  scripts = SCRIPTS,
): Promise<{ code: number | null; lines: string[]; stderr: string[] }> => {
  const options =
    kind === 'page' ?
      ['--product-views', join(SAMPLE, 'views', 'react'), '--name', 'sample-product']
    : ['--godot-views', GODOT_VIEWS, '--name', 'sample-godot']
  const proc = start(process.execPath, [
    WISHEM,
    'build',
    '--product',
    join(SAMPLE, 'model'),
    '--product-scripts',
    scripts,
    ...options,
    '--step-ms',
    '500',
    '--out',
    out,
  ])
  const code = await within('the build', proc.exit, ms).catch((error: unknown) => {
    proc.kill('SIGKILL')
    throw error
  })
  return { code, lines: proc.lines, stderr: proc.stderr }
}

/**
 * Runs `wishem build` for a fixture folder with `model/`, `scripts/` and `views/`. The product name is the folder name.
 */
export const buildFixture = async (
  out: string,
  folder: string,
  stepMs: number,
  ms = 90_000,
): Promise<{ code: number | null; lines: string[]; stderr: string[] }> => {
  const proc = start(process.execPath, [
    WISHEM,
    'build',
    '--product',
    join(folder, 'model'),
    '--product-scripts',
    join(folder, 'scripts'),
    '--product-views',
    join(folder, 'views'),
    '--name',
    basename(folder),
    '--step-ms',
    String(stepMs),
    '--out',
    out,
  ])
  const code = await within('the build', proc.exit, ms).catch((error: unknown) => {
    proc.kill('SIGKILL')
    throw error
  })
  return { code, lines: proc.lines, stderr: proc.stderr }
}

/**
 * Extracts an archive with `tar`.
 */
export const extract = (archive: string, folder: string) => {
  const result = spawnSync('tar', ['-xzf', archive, '-C', folder], { encoding: 'utf8', timeout: 30_000 })
  if (result.status !== 0) {
    throw new Error(`tar failed: ${result.stderr}`)
  }
}

export interface Picture {
  color: string
  count: number
  ticks: number
}

/**
 * An `applied` event that a link client saw.
 */
export interface Applied {
  type: string
  source: string
  payload: unknown
}

export interface Client {
  picture(): Picture
  /**
   * The fields of one component of the part `store`.
   */
  fields(component: string): Record<string, unknown>
  /**
   * The `applied` events that the client saw, in order.
   */
  inputs(): readonly Applied[]
  advance(ms: number): Promise<boolean>
  setRunning(running: boolean): Promise<boolean>
  /**
   * The count of the `applied` events that the client saw. Pass it to `applied`.
   */
  mark(): number
  /**
   * Resolves with the first `applied` event after `mark` that `match` accepts. Rejects after `ms`.
   */
  applied(match: (event: Applied) => boolean, mark: number, ms: number): Promise<Applied>
  close(): void
}

const SUBMIT_MS = 10_000

/**
 * Opens a link to the product process and reads the parts `store` and `time`.
 */
export const openClient = async (url: string): Promise<Client> => {
  const channel = await webSocketChannel(new WebSocket(url))
  const link = await openLink(channel, [
    { id: 'guide-view', kind: 'output' },
    { id: 'guide-input', kind: 'input' },
  ])
  const output = link.ports['guide-view']
  const input = link.ports['guide-input']
  const seen: Applied[] = []
  const waiting = new Set<() => void>()
  output.subscribe((event) => {
    if (event.type === 'applied') {
      seen.push({ type: event.input.type, source: event.input.source, payload: event.input.payload })
      waiting.forEach((wake) => {
        wake()
      })
    }
  })
  return {
    picture: () => {
      const state = output.read() as {
        time: { ticks: number }
        store: { entities: { components: { fields: Record<string, unknown> }[] }[] }
      }
      const components = state.store.entities[0].components
      const color = components.flatMap(({ fields }) => Object.values(fields).filter((v) => typeof v === 'string'))
      const count = components.flatMap(({ fields }) => Object.values(fields).filter((v) => typeof v === 'number'))
      return { color: color[0], count: count[0], ticks: state.time.ticks }
    },
    fields: (component) => {
      const { store } = output.read() as {
        store: { entities: { components: { id: string; fields: Record<string, unknown> }[] }[] }
      }
      return store.entities.flatMap((entity) => entity.components).find(({ id }) => id === component)?.fields ?? {}
    },
    inputs: () => seen,
    advance: async (ms) => (await within('the advance', input.submit(timeInputs.advance(ms)), SUBMIT_MS)).ok,
    setRunning: async (running) =>
      (await within('the change of the time', input.submit(timeInputs.setRunning(running)), SUBMIT_MS)).ok,
    mark: () => seen.length,
    applied: (match, mark, ms) =>
      within(
        'an applied event',
        new Promise<Applied>((resolve) => {
          const check = () => {
            const found = seen.slice(mark).find(match)
            if (found) {
              waiting.delete(check)
              resolve(found)
            }
          }
          waiting.add(check)
          check()
        }),
        ms,
      ),
    close: () => {
      link.close()
    },
  }
}

/**
 * The page URL and the link URL that a product process prints.
 */
export const addresses = (lines: string[]): { page: string; link: string } | undefined => {
  const page = lines.find((line) => line.startsWith('wishem: page at '))?.slice('wishem: page at '.length)
  const link = lines.find((line) => line.startsWith('wishem: link at '))?.slice('wishem: link at '.length)
  return page === undefined || link === undefined ? undefined : { page, link }
}
