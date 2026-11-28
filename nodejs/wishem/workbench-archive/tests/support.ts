// Helpers of the guide tests: real processes in their own process groups, and temporary folders.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const PACKAGE = join(import.meta.dirname, '..')
export const REPO = join(PACKAGE, '..', '..', '..')

export interface Proc {
  readonly child: ChildProcess
  /** The lines of stdout and stderr, in the order of arrival. */
  readonly lines: string[]
  /** Resolves with the exit code (null after a kill by a signal). */
  readonly exit: Promise<number | null>
  kill(signal?: NodeJS.Signals): void
}

const groups = new Set<number>()
const folders: string[] = []

const killGroup = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(-pid, signal)
  } catch {
    // The group has ended.
  }
}

/** Starts a program in its own process group. `cleanup` kills each group that is left. */
export const start = (command: string, args: string[], cwd?: string, env?: Record<string, string>): Proc => {
  const child = spawn(command, args, {
    cwd,
    env: env === undefined ? process.env : { ...process.env, ...env },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const pid = child.pid
  if (pid !== undefined) {
    groups.add(pid)
  }
  const lines: string[] = []
  const collect = (stream: NodeJS.ReadableStream) => {
    let rest = ''
    stream.on('data', (chunk: Buffer) => {
      const parts = (rest + chunk.toString()).split('\n')
      rest = parts.pop() ?? ''
      lines.push(...parts)
    })
    stream.on('end', () => {
      if (rest !== '') {
        lines.push(rest)
      }
    })
  }
  collect(child.stdout)
  collect(child.stderr)
  const exit = new Promise<number | null>((resolve) => {
    child.on('close', resolve)
  })
  return {
    child,
    lines,
    exit,
    kill: (signal = 'SIGTERM') => {
      if (pid !== undefined) {
        killGroup(pid, signal)
      }
    },
  }
}

/** Kills each process group of the test, and removes each folder that `tempFolder` made. */
export const cleanup = async () => {
  for (const pid of groups) {
    killGroup(pid, 'SIGKILL')
  }
  groups.clear()
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
}

/** A new folder in the temporary folder of the system, outside the repository. */
export const tempFolder = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-archive-guide-'))
  folders.push(folder)
  return folder
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Polls until `find` gives a value. Each wait has its own limit. */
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

/** Polls until the async `find` gives a value. Each wait has its own limit. */
export const waitForAsync = async <T>(what: string, find: () => Promise<T | undefined>, ms: number): Promise<T> => {
  const deadline = Date.now() + ms
  for (;;) {
    const found = await find()
    if (found !== undefined) {
      return found
    }
    if (Date.now() > deadline) {
      throw new Error(`Timeout while waiting for: ${what}`)
    }
    await sleep(50)
  }
}

/** Rejects when the promise does not settle in `ms`. */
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

export interface Finished {
  code: number | null
  lines: string[]
}

/** Runs a program to its end within `ms`. The process group is killed when the limit passes. */
export const run = async (
  what: string,
  command: string,
  args: string[],
  ms: number,
  cwd?: string,
): Promise<Finished> => {
  const proc = start(command, args, cwd)
  try {
    const code = await within(what, proc.exit, ms)
    return { code, lines: proc.lines }
  } finally {
    proc.kill('SIGKILL')
  }
}

export interface Installed {
  /** The folder of the installed workbench. */
  root: string
  /** The path of the `wishem` command. */
  wishem: string
  /** A new folder for the projects of the test. */
  work: string
}

/** Writes the archive and installs it with npm in a new prefix, outside the repository. */
export const installWorkbench = async (writeMs: number, installMs: number): Promise<Installed> => {
  const out = await tempFolder()
  const prefix = await tempFolder()
  const work = await tempFolder()
  const written = await run(
    'the writer',
    process.execPath,
    [join(PACKAGE, 'scripts', 'write-archive.ts'), '--version', '0.1.0-test', '--out', out],
    writeMs,
  )
  if (written.code !== 0) {
    throw new Error(`The writer failed:\n${written.lines.join('\n')}`)
  }
  const install = await run(
    'the install',
    'npm',
    ['install', '--global', '--prefix', prefix, join(out, 'wishem-workbench-0.1.0-test.tgz')],
    installMs,
    out,
  )
  if (install.code !== 0) {
    throw new Error(`The install failed:\n${install.lines.join('\n')}`)
  }
  return {
    root: join(prefix, 'lib', 'node_modules', '@thrashplay', 'wishem'),
    wishem: join(prefix, 'bin', 'wishem'),
    work,
  }
}
