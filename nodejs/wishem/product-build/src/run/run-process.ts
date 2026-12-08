// Test support: `node run.mjs` of a real build in its own process group, and the helpers of the tests of its processes.
import { execFileSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, delimiter, join } from 'node:path'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { reapWhenParentDies } from './reap.js'

export const HOLD_LISTEN = join(import.meta.dirname, 'hold-listen.ts')
export const HOLD_EARLY = join(import.meta.dirname, 'hold-early.ts')
export const BLOCK_STOP = join(import.meta.dirname, 'block-stop.ts')
export const END_AT_LISTENING = join(import.meta.dirname, 'end-at-listening.ts')
export const REJECT_AT_LISTENING = join(import.meta.dirname, 'reject-at-listening.ts')
export const SEND_AT_EXIT = join(import.meta.dirname, 'send-at-exit.ts')

/**
 * The limit of each wait for an event of a process.
 */
export const WAIT_MS = 4_000

export interface RunningProduct {
  child: ChildProcess
  /**
   * The lines of the standard output and the standard error, in the order of arrival.
   */
  output(): string
  /**
   * Resolves with the exit code of `run.mjs`. Rejects after `WAIT_MS`.
   */
  exit: Promise<number | null>
  /**
   * Sends a signal to the process group.
   */
  signalGroup(signal: NodeJS.Signals): void
}

export interface RunOptions {
  env?: Record<string, string>
  /**
   * Gives the path of a preload for the construct process (`WISHEM_TEST_CONSTRUCT_PRELOAD`).
   */
  preload?: string
  /**
   * Default: the limit of `exit`.
   */
  exitMs?: number
  /**
   * The Node.js binary that runs `run.mjs`. Default: `process.execPath`.
   */
  node?: string
}

/**
 * The Node.js binaries of the tests of real processes: `WISHEM_TEST_NODES` (separated by `path.delimiter`), or `process.execPath`.
 */
export const testNodes = (): string[] => {
  const nodes = (process.env.WISHEM_TEST_NODES ?? '').split(delimiter).filter((node) => node !== '')
  return nodes.length === 0 ? [process.execPath] : nodes
}

const running: RunningProduct[] = []
const folders: string[] = []
const links: RemoteLink[] = []

/**
 * Runs `node run.mjs <args>` in the build folder, in its own process group. `cleanupRuns` ends the group.
 */
export const runProduct = (folder: string, args: string[], options: RunOptions = {}): RunningProduct => {
  const child = spawn(options.node ?? process.execPath, ['run.mjs', ...args], {
    cwd: folder,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      ...(options.preload === undefined ? {} : { WISHEM_TEST_CONSTRUCT_PRELOAD: options.preload }),
      ...options.env,
    },
  })
  if (child.pid !== undefined) {
    reapWhenParentDies(child.pid)
  }
  let text = ''
  child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
  const limit = options.exitMs ?? WAIT_MS
  const exit = new Promise<number | null>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no exit within ${String(limit)} ms:\n${text}`))
    }, limit)
    child.once('close', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })
  exit.catch(() => undefined)
  const product: RunningProduct = {
    child,
    output: () => text,
    exit,
    signalGroup: (signal) => {
      if (child.pid !== undefined) {
        try {
          process.kill(-child.pid, signal)
        } catch {
          // The group has ended.
        }
      }
    },
  }
  running.push(product)
  return product
}

/**
 * Tells if a process of the group of `run.mjs` is left.
 */
export const groupAlive = (product: RunningProduct): boolean => {
  try {
    process.kill(-(product.child.pid ?? 0), 0)
    return true
  } catch {
    return false
  }
}

/**
 * Ends each process group, closes each link, and removes each folder that `copyBuild` made.
 */
export const cleanupRuns = async (): Promise<void> => {
  for (const link of links.splice(0)) {
    link.close()
  }
  for (const product of running.splice(0)) {
    product.signalGroup('SIGKILL')
    if (product.child.exitCode === null && product.child.signalCode === null) {
      await new Promise((resolve) => product.child.once('close', resolve))
    }
  }
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
}

/**
 * Copies a build, so that a test can change a file of it. Gives the path of the copy.
 */
export const copyBuild = async (folder: string): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-run-copy-'))
  folders.push(root)
  const copy = join(root, basename(folder))
  await cp(folder, copy, { recursive: true })
  return copy
}

/**
 * Polls until `check` is true. Each wait has its own limit.
 */
export const until = async (check: () => boolean, describeState: () => string, ms = WAIT_MS): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${describeState()}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

export const freePort = async (): Promise<number> => {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = (probe.address() as { port: number }).port
  await new Promise((resolve) => probe.close(resolve))
  return port
}

export const isFree = (port: number): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => {
      resolve(false)
    })
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolve(true)
      })
    })
  })

/**
 * The address of the link in the output of `run.mjs`.
 */
export const linkOf = (output: string): string | undefined =>
  /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(output)?.[1]

/**
 * The child processes of a running product that run `construct.mjs`, with their arguments.
 */
const constructProcesses = (product: RunningProduct): { pid: number; args: string }[] => {
  try {
    const text = execFileSync('pgrep', ['-a', '-P', String(product.child.pid ?? 0), '-f', 'construct.mjs'], {
      encoding: 'utf8',
    })
    return text
      .trim()
      .split('\n')
      .map((line) => ({ pid: Number(line.split(' ')[0]), args: line.slice(line.indexOf(' ') + 1) }))
      .filter((item) => Number.isInteger(item.pid) && item.pid > 0)
  } catch {
    return []
  }
}

/**
 * The process ID of the construct process of a running product, or `undefined` when it has none.
 */
export const constructPid = (product: RunningProduct): number | undefined =>
  constructProcesses(product).find((item) => !item.args.endsWith('--tasks'))?.pid

/**
 * The process ID of the task process (`construct.mjs --tasks`) of a running product, or `undefined` when it has none.
 */
export const taskProcessPid = (product: RunningProduct): number | undefined =>
  constructProcesses(product).find((item) => item.args.endsWith('--tasks'))?.pid

/**
 * The arguments of a process, from `ps`.
 */
export const argsOf = (pid: number): string[] =>
  execFileSync('ps', ['-ww', '-o', 'args=', '-p', String(pid)], { encoding: 'utf8' })
    .trim()
    .split(' ')

/**
 * Tells if a process exists.
 */
export const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * Opens the link with an output port `viewer` and an input port `input`. `cleanupRuns` closes it.
 */
export const connectWithInput = async (linkUrl: string): Promise<RemoteLink> => {
  const link = await openLink(await webSocketChannel(new WebSocket(linkUrl)), [
    { id: 'viewer', kind: 'output' },
    { id: 'input', kind: 'input' },
  ])
  links.push(link)
  return link
}

/**
 * Opens an output port of the link. `cleanupRuns` closes it.
 */
export const connect = async (linkUrl: string): Promise<RemoteLink> => {
  const link = await openLink(await webSocketChannel(new WebSocket(linkUrl)), [{ id: 'viewer', kind: 'output' }])
  links.push(link)
  return link
}
