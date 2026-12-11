// Helpers of the guide tests: real processes in their own process groups, and temporary folders.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import type { Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TestContext } from 'node:test'

export const PACKAGE = join(import.meta.dirname, '..')
export const REPO = join(PACKAGE, '..', '..', '..')

export interface Proc {
  readonly child: ChildProcess
  /**
   * The lines of stdout and stderr, in the order of arrival.
   */
  readonly lines: string[]
  /**
   * Resolves with the exit code (null after a kill by a signal).
   */
  readonly exit: Promise<number | null>
  kill(signal?: NodeJS.Signals): void
}

const groups = new Set<number>()
const folders: string[] = []
const servers: Server[] = []

const killGroup = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(-pid, signal)
  } catch {
    // The group has ended.
  }
}

/**
 * Kills the process group `group` when this process ends, also after a SIGKILL.
 */
const reapWhenParentDies = (group: number) => {
  const script =
    'while kill -0 "$1" 2>/dev/null && kill -0 -- "-$2" 2>/dev/null; do sleep 1; done; kill -KILL -- "-$2" 2>/dev/null'
  spawn('bash', ['-c', script, 'bash', String(process.pid), String(group)], { detached: true, stdio: 'ignore' }).unref()
}

const SIGNAL_CODES = { SIGINT: 130, SIGTERM: 143 } as const

// A signal that ends the test run (the timeout of a script) still kills the groups and removes the folders.
for (const signal of Object.keys(SIGNAL_CODES) as (keyof typeof SIGNAL_CODES)[]) {
  process.on(signal, () => {
    for (const pid of groups) {
      killGroup(pid, 'SIGKILL')
    }
    for (const folder of folders) {
      rmSync(folder, { recursive: true, force: true })
    }
    process.exit(SIGNAL_CODES[signal])
  })
}

/**
 * Starts a program in its own process group. `cleanup` kills each group that is left. `inheritEnv: false` gives the program only `env`.
 */
export const start = (
  command: string,
  args: string[],
  cwd?: string,
  env?: Record<string, string>,
  inheritEnv = true,
): Proc => {
  // NODE_TEST_CONTEXT makes a Node.js child behave as a child of the test runner.
  const inherited = inheritEnv ? Object.entries(process.env).filter(([name]) => name !== 'NODE_TEST_CONTEXT') : []
  const child = spawn(command, args, {
    cwd,
    env: { ...Object.fromEntries(inherited), ...env },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const pid = child.pid
  if (pid !== undefined) {
    groups.add(pid)
    reapWhenParentDies(pid)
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

/**
 * The environment of a designer: no `NODE_PATH`, no `NODE_OPTIONS`, and no variable of the repository.
 * The store and the cache of pnpm are new temporary folders, and the registry is a port on which nothing listens, so no
 * test calls the npm registry or reads the metadata of an earlier registry on the same port.
 */
export const launcherEnv = (): Record<string, string> => {
  const store = mkdtempSync(join(tmpdir(), 'wishem-archive-store-'))
  const cache = mkdtempSync(join(tmpdir(), 'wishem-archive-cache-'))
  const secrets = mkdtempSync(join(tmpdir(), 'wishem-archive-secrets-'))
  folders.push(store, cache, secrets)
  return {
    PATH: process.env.PATH ?? '',
    HOME: process.env.HOME ?? tmpdir(),
    pnpm_config_store_dir: store,
    pnpm_config_cache_dir: cache,
    pnpm_config_registry: 'http://127.0.0.1:9/',
    WISHEM_SECRETS_FILE: join(secrets, 'secrets.json'),
  }
}

/**
 * Kills each process group that a test started. Keeps the folders.
 */
export const killStarted = () => {
  for (const pid of groups) {
    killGroup(pid, 'SIGKILL')
  }
  groups.clear()
}

/**
 * Kills each process group of the test, closes each hold point, and removes each folder that `tempFolder` made.
 */
export const cleanup = async () => {
  killStarted()
  for (const server of servers.splice(0)) {
    server.close()
  }
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
}

/**
 * A new folder in the temporary folder of the system, outside the repository.
 */
export const tempFolder = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-archive-guide-'))
  folders.push(folder)
  return folder
}

/**
 * Listens on a Unix socket. The test pnpm (`WISHEM_TEST_PNPM`) tells there that it holds.
 * `env` is the pair of variables for the workbench process. `held` resolves with the process ID of the test pnpm.
 * `heldBy(command)` resolves with the process ID of the test pnpm that holds that pnpm command.
 * `fixture` is the file name of the test pnpm in `tests/fixtures`.
 */
export const holdPoint = async (
  fixture = 'test-pnpm.mjs',
): Promise<{ env: Record<string, string>; held: Promise<number>; heldBy(command: string): Promise<number> }> => {
  const path = join(await tempFolder(), 'events.sock')
  let resolveHold: (pid: number) => void = () => undefined
  const held = new Promise<number>((resolve) => {
    resolveHold = resolve
  })
  const byCommand = new Map<string, { promise: Promise<number>; resolve: (pid: number) => void }>()
  const entry = (command: string) => {
    let found = byCommand.get(command)
    if (found === undefined) {
      let resolve: (pid: number) => void = () => undefined
      const promise = new Promise<number>((done) => {
        resolve = done
      })
      found = { promise, resolve }
      byCommand.set(command, found)
    }
    return found
  }
  const server = createServer((socket) => {
    let text = ''
    socket.on('data', (chunk: Buffer) => {
      text += chunk.toString()
    })
    socket.on('end', () => {
      const [line, pid, command] = text.split('\n')
      if (line === 'test pnpm holds') {
        resolveHold(Number(pid))
        entry(command).resolve(Number(pid))
      }
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(path, resolve))
  return {
    env: { WISHEM_TEST_PNPM: join(PACKAGE, 'tests', 'fixtures', fixture), WISHEM_TEST_PNPM_EVENTS: path },
    held,
    heldBy: (command) => entry(command).promise,
  }
}

export interface InstallHold {
  /**
   * The variables for the workbench process.
   */
  env: Record<string, string>
  /**
   * Makes the next `install` hold.
   */
  arm(): Promise<void>
  /**
   * Makes the next `view` hold.
   */
  armView(): Promise<void>
  /**
   * Resolves with the process ID of the held `view`.
   */
  heldView: Promise<number>
  /**
   * Resolves with the process ID of the held pnpm.
   */
  held: Promise<number>
  /**
   * Lets the held pnpm go on.
   */
  release(pid: number): void
}

/**
 * A hold point for one install that starts after `arm`, and one view after `armView`. Each other pnpm command runs the real pnpm.
 */
export const holdInstallPoint = async (): Promise<InstallHold> => {
  const point = await holdPoint('hold-install-pnpm.mjs')
  const folder = await tempFolder()
  const file = join(folder, 'arm')
  const viewFile = join(folder, 'arm-view')
  return {
    env: { ...point.env, WISHEM_TEST_PNPM_ARM: file, WISHEM_TEST_PNPM_ARM_VIEW: viewFile },
    arm: () => writeFile(file, ''),
    armView: () => writeFile(viewFile, ''),
    heldView: point.heldBy('view'),
    held: point.heldBy('install'),
    release: (pid) => {
      process.kill(pid, 'SIGUSR1')
    },
  }
}

// eslint-disable-next-line wishem/no-fixed-wait -- the retry interval of a poll with a time limit (node:test has no waitFor)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The text of a file, or `undefined` while the path has no file. Each write of the workbench leaves no file there for a moment.
 */
export const textWhenThere = (file: string): string | undefined => {
  try {
    return readFileSync(file, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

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
 * Polls until the async `find` gives a value. Each wait has its own limit.
 */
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

export interface Finished {
  code: number | null
  lines: string[]
}

/**
 * Runs a program to its end within `ms`. The process group is killed when the limit passes.
 * A timeout error holds the output of the program until then.
 */
export const run = async (
  what: string,
  command: string,
  args: string[],
  ms: number,
  cwd?: string,
  env?: Record<string, string>,
  inheritEnv = true,
): Promise<Finished> => {
  const proc = start(command, args, cwd, env, inheritEnv)
  try {
    const code = await within(what, proc.exit, ms)
    return { code, lines: proc.lines }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`${message}\nOutput until then:\n${proc.lines.join('\n')}`, { cause: error })
  } finally {
    proc.kill('SIGKILL')
  }
}

export interface Installed {
  /**
   * The folder of the installed workbench.
   */
  root: string
  /**
   * The path of the `wishem` command.
   */
  wishem: string
  /**
   * A new folder for the projects of the test.
   */
  work: string
}

/**
 * The limit of one run of the archive writer: 3 times the estimate of the longest write on CI (86 s).
 * A write usually takes 2 s to 16 s on CI. The pull and the build of Docker images by other
 * `test:ui` tasks make the runner disk busy, and a write then waits for the disk.
 */
export const WRITE_MS = 270_000

/**
 * The limit of one run of `scripts/release-assets.ts` that reaches the writer: one write, plus 45 s for
 * the rest of the script (up to 13.2 s on CI).
 */
export const RELEASE_ASSETS_MS = WRITE_MS + 45_000

/**
 * Runs `scripts/write-archive.ts` with `args`. The test shows the time of the writer as a diagnostic line,
 * also when the writer fails or reaches the limit.
 */
export const writeArchive = async (
  t: Pick<TestContext, 'diagnostic'>,
  what: string,
  args: string[],
): Promise<Finished> => {
  const started = Date.now()
  try {
    return await run(what, process.execPath, [join(PACKAGE, 'scripts', 'write-archive.ts'), ...args], WRITE_MS)
  } finally {
    t.diagnostic(`${what}: ${String(Date.now() - started)} ms (limit ${String(WRITE_MS)} ms)`)
  }
}

/**
 * The env variable that holds the path of the archive that the global setup wrote.
 */
export const ARCHIVE_ENV = 'WISHEM_TEST_ARCHIVE' as const

/**
 * Installs the archive of the global setup (`ARCHIVE_ENV`), or writes its own archive when the variable is not set,
 * with npm in a new prefix, outside the repository.
 */
export const installWorkbench = async (t: Pick<TestContext, 'diagnostic'>, installMs: number): Promise<Installed> => {
  const prefix = await tempFolder()
  const work = await tempFolder()
  let archive = process.env[ARCHIVE_ENV]
  if (archive === undefined || archive === '') {
    const out = await tempFolder()
    const written = await writeArchive(t, 'the writer', ['--version', '0.1.0-test', '--out', out])
    if (written.code !== 0) {
      throw new Error(`The writer failed:\n${written.lines.join('\n')}`)
    }
    archive = join(out, 'wishem-workbench-0.1.0-test.tgz')
  }
  const install = await run('the install', 'npm', ['install', '--global', '--prefix', prefix, archive], installMs, work)
  if (install.code !== 0) {
    throw new Error(`The install failed:\n${install.lines.join('\n')}`)
  }
  return {
    root: join(prefix, 'lib', 'node_modules', '@thrashplay', 'wishem'),
    wishem: join(prefix, 'bin', 'wishem'),
    work,
  }
}
