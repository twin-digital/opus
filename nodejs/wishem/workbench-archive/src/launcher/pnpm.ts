import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { dirname, join } from 'node:path'
import type { Readable } from 'node:stream'
import type { ViewResult } from '@thrashplay/wishem-agent'
import semver from 'semver'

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
  '--config.minimum-release-age-strict=true',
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
const SENTENCES = {
  start: 'The workbench starts with the packages that node_modules holds.',
  run: 'The workbench keeps the packages that node_modules holds.',
}

/**
 * The file `bin/pnpm.mjs` of the pinned package `pnpm`, and its version. Throws when the package is missing.
 */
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
  /**
   * The root of the project.
   */
  root: string
  /**
   * Gets each line that the install prints, without a line break.
   */
  log: (line: string) => void
  /**
   * Stops the install.
   */
  signal?: AbortSignal
  /**
   * The time in milliseconds after which the install stops. The default is 300000.
   */
  limitMs?: number
  /**
   * Adds `--force` after `install`.
   */
  force?: boolean
  /**
   * `start` (the default) or `run` (while the workbench runs): the phase gives the last sentence of each warning.
   */
  phase?: 'start' | 'run'
}

/**
 * The result of an install. Each result that is not ok holds `lines`: the last 20 lines of pnpm that are not empty.
 */
export type InstallResult =
  | { ok: true }
  | { ok: false; reason: 'exit'; code: number | null; lines: string[] }
  | { ok: false; reason: 'limit' | 'signal'; lines: string[] }
  | { ok: false; reason: 'spawn'; message: string; lines: string[] }

/**
 * The message of a result that is not ok. `limitMs` is the limit of the install (default 300000).
 */
export const installMessage = (result: Extract<InstallResult, { ok: false }>, limitMs = DEFAULT_LIMIT_MS): string => {
  switch (result.reason) {
    case 'exit':
      return `pnpm ended with the exit code ${String(result.code)}.`
    case 'limit':
      return `The install did not end in ${String(limitMs / 1000)} seconds.`
    case 'spawn':
      return `pnpm did not start: ${result.message}.`
    case 'signal':
      return 'The install was stopped.'
  }
}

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
  const { root, log, signal, limitMs = DEFAULT_LIMIT_MS, force = false, phase = 'start' } = options
  const sentence = SENTENCES[phase]
  const failedToStart = (message: string): InstallResult => {
    log(`wishem: warning: pnpm did not start: ${message}. ${sentence}`)
    return { ok: false, reason: 'spawn', message, lines: [] }
  }
  let bin: { file: string; version: string }
  try {
    bin = pnpmBin()
  } catch (error) {
    return Promise.resolve(failedToStart(error instanceof Error ? error.message : String(error)))
  }
  if (signal?.aborted === true) {
    return Promise.resolve({ ok: false, reason: 'signal', lines: [] })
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
    const child = spawn(
      process.execPath,
      [process.env.WISHEM_TEST_PNPM ?? bin.file, 'install', ...(force ? ['--force'] : []), ...INSTALL_ARGS],
      {
        cwd: root,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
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
          `wishem: warning: the install of the packages did not end in ${String(limitMs / 1000)} seconds. ${sentence}`,
        )
        settle({ ok: false, reason: 'limit', lines: [...tail] })
      } else if (stopped === 'signal') {
        settle({ ok: false, reason: 'signal', lines: [...tail] })
      } else if (code === 0) {
        log('wishem: the packages are installed')
        settle({ ok: true })
      } else {
        tail.forEach((line) => {
          log(`wishem: pnpm: ${line}`)
        })
        log(`wishem: warning: the install of the packages failed (exit code ${String(code)}). ${sentence}`)
        settle({ ok: false, reason: 'exit', code, lines: [...tail] })
      }
    })
  })
}

/**
 * The age that a version needs before the install takes it: 24 hours, the default of the minimum release age of pnpm.
 */
export const MINIMUM_RELEASE_AGE_MS = 24 * 60 * 60 * 1000

const VIEW_LIMIT_MS = 30_000

/**
 * The options of each view. No pnpmfile runs, and a failed fetch ends the view at once.
 */
const viewArgs = (spec: string): string[] => [
  'view',
  spec,
  '--json',
  '--config.ignore-pnpmfile=true',
  '--config.fetch-retries=0',
]

export interface ViewOptions {
  /**
   * The root of the project.
   */
  root: string
  /**
   * The name of the package. It passed the checks of `core`.
   */
  name: string
  /**
   * The range or the tag. It passed the checks of `core`.
   */
  range: string
  /**
   * Stops the view.
   */
  signal?: AbortSignal
  /**
   * The time in milliseconds after which the view stops. It covers each run of pnpm. The default is 30000.
   */
  limitMs?: number
}

interface Manifest {
  version?: unknown
  versions?: unknown
  time?: unknown
  'dist-tags'?: unknown
  dist?: unknown
  dependencies?: unknown
  scripts?: unknown
  gypfile?: unknown
  hasInstallScript?: unknown
}

type Run = { ok: true; manifest: Manifest } | { ok: false; reason: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const property = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined)

/**
 * The reason of a failed run: the message of the JSON error of pnpm (with its code), or the last line of stderr.
 */
const failureReason = (stdout: string, stderr: string, code: number | null): string => {
  try {
    const error = property(JSON.parse(stdout), 'error')
    const message = property(error, 'message')
    if (typeof message === 'string') {
      const errorCode = property(error, 'code')
      return typeof errorCode === 'string' && !message.includes(errorCode) ? `${errorCode}: ${message}` : message
    }
  } catch {
    // The output is not JSON.
  }
  const last = stderr
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .at(-1)
  return last ?? `pnpm ended with the exit code ${String(code)}.`
}

const hasInstallScript = (manifest: Manifest): boolean =>
  ['preinstall', 'install', 'postinstall'].some((key) => typeof property(manifest.scripts, key) === 'string') ||
  manifest.gypfile === true ||
  manifest.hasInstallScript === true

/**
 * The version that the install takes for the range, or undefined when no version is old enough.
 */
const pickVersion = (manifest: Manifest, range: string): string | undefined => {
  const oldEnough = (version: string) => {
    const published = property(manifest.time, version)
    return typeof published !== 'string' || Date.now() - Date.parse(published) >= MINIMUM_RELEASE_AGE_MS
  }
  if (semver.validRange(range) === null) {
    const tagged = property(manifest['dist-tags'], range)
    return typeof tagged === 'string' && oldEnough(tagged) ? tagged : undefined
  }
  const versions = Array.isArray(manifest.versions) ? manifest.versions : [manifest.version]
  const candidates = versions.filter((version): version is string => typeof version === 'string' && oldEnough(version))
  return semver.maxSatisfying(candidates, range) ?? undefined
}

/**
 * Reads the metadata of a package with the pinned pnpm (`view <name>@<range> --json`) in the root of the project.
 * The view runs with no shell and in its own process group, with no pnpmfile and no fetch retry. One limit covers
 * each run of pnpm. The result holds the values of the highest version of the range that is old enough for the install.
 * The environment `WISHEM_TEST_PNPM` names a file that runs in place of `bin/pnpm.mjs`. Only tests set it.
 * Never rejects: the result says why the view failed.
 */
export const viewPackage = async (options: ViewOptions): Promise<ViewResult> => {
  const { root, name, range, signal, limitMs = VIEW_LIMIT_MS } = options
  let file: string
  try {
    file = process.env.WISHEM_TEST_PNPM ?? pnpmBin().file
  } catch (error) {
    return { ok: false, reason: `pnpm did not start: ${error instanceof Error ? error.message : String(error)}.` }
  }
  const stop = new AbortController()
  const stopReason = () =>
    stop.signal.reason === 'limit' ?
      `The view did not end in ${String(limitMs / 1000)} seconds.`
    : 'The view was stopped.'
  const limitTimer = setTimeout(() => {
    stop.abort('limit')
  }, limitMs)
  const onAbort = () => {
    stop.abort('signal')
  }
  if (signal?.aborted === true) {
    onAbort()
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  const run = (spec: string): Promise<Run> =>
    new Promise<Run>((resolve) => {
      if (stop.signal.aborted) {
        resolve({ ok: false, reason: stopReason() })
        return
      }
      let stdout = ''
      let stderr = ''
      const child = spawn(process.execPath, [file, ...viewArgs(spec)], {
        cwd: root,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      })
      const killGroup = () => {
        try {
          process.kill(-(child.pid ?? 0), 'SIGKILL')
        } catch {
          // The group has ended.
        }
      }
      stop.signal.addEventListener('abort', killGroup, { once: true })
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })
      child.on('error', (error) => {
        stop.signal.removeEventListener('abort', killGroup)
        resolve({ ok: false, reason: `pnpm did not start: ${error.message}.` })
      })
      child.on('close', (code) => {
        stop.signal.removeEventListener('abort', killGroup)
        killGroup()
        if (stop.signal.aborted) {
          resolve({ ok: false, reason: stopReason() })
          return
        }
        if (code !== 0) {
          resolve({ ok: false, reason: failureReason(stdout, stderr, code) })
          return
        }
        try {
          const json: unknown = JSON.parse(stdout)
          const last: unknown = Array.isArray(json) ? json.at(-1) : json
          resolve(isRecord(last) ? { ok: true, manifest: last } : { ok: false, reason: `The registry has no ${spec}.` })
        } catch {
          resolve({ ok: false, reason: `The registry has no ${spec}.` })
        }
      })
    })

  try {
    const first = await run(`${name}@${range}`)
    if (!first.ok) {
      return first
    }
    const version = pickVersion(first.manifest, range)
    if (version === undefined) {
      const none = typeof first.manifest.version === 'string' || Array.isArray(first.manifest.versions)
      return none ?
          { ok: false, young: true, reason: `No version of ${name} in ${range} is older than 24 hours.` }
        : { ok: false, reason: `The registry has no ${name}@${range}.` }
    }
    let manifest = first.manifest
    if (version !== first.manifest.version) {
      const second = await run(`${name}@${version}`)
      if (!second.ok) {
        return second
      }
      manifest = second.manifest
    }
    const published = property(first.manifest.time, version) ?? property(manifest.time, version)
    const size = property(manifest.dist, 'unpackedSize')
    return {
      ok: true,
      version,
      size: typeof size === 'number' && Number.isInteger(size) && size >= 0 ? size : null,
      dependencies: isRecord(manifest.dependencies) ? Object.keys(manifest.dependencies).length : 0,
      installScript: hasInstallScript(manifest),
      published: typeof published === 'string' ? published : null,
    }
  } finally {
    clearTimeout(limitTimer)
    signal?.removeEventListener('abort', onAbort)
  }
}
