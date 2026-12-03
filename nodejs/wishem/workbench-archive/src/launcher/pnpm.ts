import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { dirname, join } from 'node:path'
import type { Readable } from 'node:stream'

/**
 * The options of each install. The layout options pin where pnpm links the packages, so no setting of the user
 * moves a package out of the read paths of a script process. `--ignore-scripts` and `--ignore-pnpmfile` run no code
 * of the project or of a package.
 */
export const INSTALL_ARGS: readonly string[] = [
  '--ignore-scripts',
  '--ignore-pnpmfile',
  '--no-frozen-lockfile',
  '--prefer-offline',
  '--pm-on-fail=ignore',
  '--config.confirm-modules-purge=false',
  '--fetch-retries=1',
  '--fetch-retry-mintimeout=1000',
  '--fetch-retry-maxtimeout=1000',
  '--reporter=append-only',
  '--config.node-linker=isolated',
  '--config.enable-global-virtual-store=false',
  '--config.virtual-store-dir=node_modules/.pnpm',
  '--config.modules-dir=node_modules',
  '--config.public-hoist-pattern=',
  '--config.shamefully-hoist=false',
  '--config.hoist-workspace-packages=false',
  '--config.hoist=false',
]

const DEFAULT_LIMIT_MS = 300_000
const KILL_AFTER_MS = 5000
const KEPT_LINES = 20
const WORKBENCH_STARTS = 'The workbench starts with the packages that node_modules holds.'

/** The file `bin/pnpm.mjs` of the pinned package `pnpm`, and its version. Throws when the package is missing. */
export const pnpmBin = (): { file: string; version: string } => {
  let manifest: string | undefined
  try {
    manifest = findPackageJSON('pnpm', import.meta.url)
  } catch {
    manifest = undefined
  }
  if (manifest === undefined) {
    throw new Error('the package pnpm was not found')
  }
  const { version } = JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }
  return { file: join(dirname(manifest), 'bin', 'pnpm.mjs'), version }
}

export interface InstallOptions {
  /** The root of the project. */
  root: string
  /** Gets each line that the install prints, without a line break. */
  log: (line: string) => void
  /** Stops the install. */
  signal?: AbortSignal
  /** The time in milliseconds after which the install stops. The default is 300000. */
  limitMs?: number
}

export type InstallResult =
  | { ok: true }
  | { ok: false; reason: 'exit'; code: number | null }
  | { ok: false; reason: 'limit' | 'signal' }
  | { ok: false; reason: 'spawn'; message: string }

const lines = (stream: Readable, onLine: (line: string) => void) => {
  let rest = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk: string) => {
    const parts = (rest + chunk).split(/\r?\n/)
    rest = parts.pop() ?? ''
    parts.forEach(onLine)
  })
  stream.on('end', () => {
    onLine(rest)
  })
}

/**
 * Runs the pinned pnpm (`install`) in the root of the project, and prints the lines of the start and of the end.
 * The environment `WISHEM_TEST_PNPM` names a file that runs in place of `bin/pnpm.mjs`. Only tests set it.
 * Never rejects: the result says how the install ended.
 */
export const installPackages = (options: InstallOptions): Promise<InstallResult> => {
  const { root, log, signal, limitMs = DEFAULT_LIMIT_MS } = options
  const failedToStart = (message: string): InstallResult => {
    log(`wishem: warning: pnpm did not start: ${message}. ${WORKBENCH_STARTS}`)
    return { ok: false, reason: 'spawn', message }
  }
  let bin: { file: string; version: string }
  try {
    bin = pnpmBin()
  } catch (error) {
    return Promise.resolve(failedToStart(error instanceof Error ? error.message : String(error)))
  }
  if (signal?.aborted === true) {
    return Promise.resolve({ ok: false, reason: 'signal' })
  }
  log(`wishem: install the packages with pnpm ${bin.version}`)
  return new Promise<InstallResult>((resolve) => {
    const tail: string[] = []
    const keep = (line: string) => {
      if (line.trim() !== '') {
        tail.push(line)
        tail.splice(0, tail.length - KEPT_LINES)
      }
    }
    const child = spawn(process.execPath, [process.env.WISHEM_TEST_PNPM ?? bin.file, 'install', ...INSTALL_ARGS], {
      cwd: root,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    lines(child.stdout, keep)
    lines(child.stderr, keep)

    let stopped: 'limit' | 'signal' | undefined
    let settled = false
    let killTimer: NodeJS.Timeout | undefined
    const stop = (why: 'limit' | 'signal') => {
      if (stopped !== undefined || settled) {
        return
      }
      stopped = why
      child.kill('SIGTERM')
      killTimer = setTimeout(() => child.kill('SIGKILL'), KILL_AFTER_MS)
    }
    const limitTimer = setTimeout(() => {
      stop('limit')
    }, limitMs)
    const onAbort = () => {
      stop('signal')
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    const settle = (result: InstallResult) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(limitTimer)
      clearTimeout(killTimer)
      signal?.removeEventListener('abort', onAbort)
      resolve(result)
    }
    child.on('error', (error) => {
      settle(failedToStart(error.message))
    })
    child.on('close', (code) => {
      if (stopped === 'limit') {
        log(
          `wishem: warning: the install of the packages did not end in ${String(limitMs / 1000)} seconds. ${WORKBENCH_STARTS}`,
        )
        settle({ ok: false, reason: 'limit' })
      } else if (stopped === 'signal') {
        settle({ ok: false, reason: 'signal' })
      } else if (code === 0) {
        log('wishem: the packages are installed')
        settle({ ok: true })
      } else {
        tail.forEach((line) => {
          log(`wishem: pnpm: ${line}`)
        })
        log(`wishem: warning: the install of the packages failed (exit code ${String(code)}). ${WORKBENCH_STARTS}`)
        settle({ ok: false, reason: 'exit', code })
      }
    })
  })
}
