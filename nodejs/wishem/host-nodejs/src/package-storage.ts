import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import {
  manifestEntries,
  PACKAGE_LIMITS,
  PACKAGES_FILES_ID,
  PACKAGES_ID,
  packageNameProblem,
  packagesInputs,
  rangeProblem,
} from '@thrashplay/wishem-core'
import type {
  InstalledVersions,
  InstallState,
  PackageFile,
  PackageFiles,
  PackageRef,
  PackagesPart,
  PackageSide,
} from '@thrashplay/wishem-core'
import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, Port } from '@thrashplay/wishem-hub'

import { makeReplacedFolder } from './replace-file.js'

const FILES: readonly PackageFile[] = ['workbench/package.json', 'product/package.json', 'pnpm-lock.yaml']
const MANIFESTS = ['workbench/package.json', 'product/package.json'] as const
const ROOT_MANIFESTS = ['package.json', 'package.json5', 'package.yaml'] as const
const SIDES: readonly PackageSide[] = ['workbench', 'product']
const DEFAULT_QUIET_MS = 50
const INSTALL_TYPE = `${PACKAGES_ID}/install`

/**
 * The result of one pnpm run. `stopped` means that the signal ended the run.
 */
export type PnpmRun =
  { ok: true } | { ok: false; message: string; lines: readonly string[] } | { ok: false; stopped: true }

export interface InstallOutcome {
  run: PnpmRun
  installed: InstalledVersions
  restart: readonly PackageRef[]
}

export type PackageInstall = (request: { force: boolean; signal: AbortSignal }) => Promise<InstallOutcome>

/**
 * The package storage of a construct.
 */
export interface ConstructPackages {
  /**
   * The root of the project. It holds `pnpm-lock.yaml`, `workbench/`, and `product/`.
   */
  root: string
  /**
   * The text of `pnpm-workspace.yaml` that the workbench writes.
   */
  workspaceText: string
  /**
   * The text of `.npmrc` of the root before the start install, or `undefined` for no file.
   */
  npmrcText: string | undefined
  first: { install: InstallState; installed: InstalledVersions }
  install: PackageInstall
  /**
   * Tests: the job waits for it after `running` and before `install`.
   */
  holdInstall?: () => Promise<void>
  /**
   * Tests: called after each job. `installed` tells that `install` ran.
   */
  onJob?: (job: { force: boolean; installed: boolean; lockSent: boolean }) => void
  /**
   * Tests: called after each read of the three files.
   */
  onSync?: () => void
}

export interface PackageStorage {
  /**
   * Removes the entries of `side` from `restart` of the install status, with a new `packages/report`.
   */
  loaded(side: PackageSide): Promise<void>
  watch(): void
  close(): Promise<void>
}

export interface PackageStorageOptions extends Omit<ConstructPackages, 'first'> {
  hub: Hub
  /**
   * The model folder. Its `.wishem/replaced/` keeps the copy of a replaced hand edit.
   */
  modelFolder: string
  log: (line: string) => void
  quietMs?: number
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

const limitOf = (file: PackageFile) =>
  file === 'pnpm-lock.yaml' ? PACKAGE_LIMITS.lockfileBytes : PACKAGE_LIMITS.manifestBytes

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex')

const readText = (file: string): string | null => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
}

/**
 * Reads `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml` of the project root. A file that
 * does not exist gives `null`.
 */
export const readPackageFiles = (root: string): PackageFiles => ({
  'workbench/package.json': readText(path.join(root, 'workbench', 'package.json')),
  'product/package.json': readText(path.join(root, 'product', 'package.json')),
  'pnpm-lock.yaml': readText(path.join(root, 'pnpm-lock.yaml')),
})

/**
 * Writes a temporary file in the folder of the target, and renames it over the target. `null` removes it.
 */
const replaceFile = (target: string, text: string | null) => {
  if (text === null) {
    fs.rmSync(target, { force: true })
    return
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const temporary = `${target}.${randomBytes(4).toString('hex')}.tmp`
  try {
    fs.writeFileSync(temporary, text)
    fs.renameSync(temporary, target)
  } catch (error) {
    fs.rmSync(temporary, { force: true })
    throw error
  }
}

/**
 * The first problem of the check of a `package.json` text before an install, or `undefined`.
 */
const manifestProblem = (text: string | null, side: PackageSide): string | undefined => {
  const entries = manifestEntries(text)
  if (entries === undefined) {
    return `${side}/package.json is not a JSON object. Correct the file.`
  }
  for (const { name, range } of entries) {
    if (packageNameProblem(name) !== undefined || rangeProblem(range) !== undefined) {
      return `${side}/package.json has "${name}": "${range}". While the workbench runs, it installs only packages of the registry. Correct the file, or restart the workbench to install it.`
    }
  }
  return undefined
}

/**
 * Keeps the part `packages`. It attaches the input port `packages-files` to the hub, sends a hand edit of a
 * package file as `packages/set-files`, and runs the install queue.
 */
export const attachPackageStorage = (options: PackageStorageOptions): PackageStorage => {
  const { hub, root, log, quietMs = DEFAULT_QUIET_MS } = options
  const input: Port = hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' })
  const part = () => hub.read()[PACKAGES_ID] as PackagesPart
  // The last text on which the disk and the part agreed.
  const synced: Record<PackageFile, string | null> = { ...part().files }
  const warned = new Set<PackageFile>()
  const watchers: fs.FSWatcher[] = []
  const workspaceLines = new Set(options.workspaceText.split('\n').map((line) => line.trimEnd()))
  const abort = new AbortController()
  let timer: NodeJS.Timeout | undefined
  let closed = false
  let queued: { force: boolean } | undefined
  let drain: Promise<void> | undefined
  let dirty = false
  // `true` from the start of a job until its last report.
  let busy = false
  const isClosed = () => closed
  let seenPart = part()
  // The hashes of the texts that the storage sent as hand edits, by file.
  const handTexts = new Map<PackageFile, Set<string>>()
  // The state that the storage reported last.
  let lastReport = { install: seenPart.install, installed: seenPart.installed }
  // The number before the last rewind that changed a file.
  let rewoundFrom: number | undefined

  const pathOf = (file: PackageFile) => path.join(root, ...file.split('/'))
  const submit = async (next: Parameters<Port['submit']>[0]) => {
    if (closed) {
      return false
    }
    try {
      return (await input.submit(next)).ok
    } catch (error) {
      log(`wishem: cannot send ${next.type}: ${message(error)}`)
      return false
    }
  }

  /**
   * Reads the three files. A file over the limit gives its line once and keeps `undefined`.
   */
  const readDisk = (): Partial<Record<PackageFile, string | null>> => {
    const files = readPackageFiles(root)
    const result: Partial<Record<PackageFile, string | null>> = {}
    for (const file of FILES) {
      const text = files[file]
      const bytes = text === null ? 0 : Buffer.byteLength(text)
      if (bytes > limitOf(file)) {
        if (!warned.has(file)) {
          warned.add(file)
          log(
            `wishem: ${file} has ${String(bytes)} bytes, and the limit is ${String(limitOf(file))}. The workbench does not keep it.`,
          )
        }
      } else {
        warned.delete(file)
        result[file] = text
      }
    }
    options.onSync?.()
    return result
  }

  /**
   * Sends each text of the disk that differs from `synced` as a hand edit.
   */
  const sendHandEdits = async (disk: Partial<Record<PackageFile, string | null>>, files: readonly PackageFile[]) => {
    const edits: Partial<Record<PackageFile, string | null>> = {}
    for (const file of files) {
      const text = disk[file]
      if (text !== undefined && text !== synced[file]) {
        edits[file] = text
      }
    }
    if (Object.keys(edits).length === 0) {
      return
    }
    // The hub applies the input before the promise resolves, so `synced` changes first.
    Object.assign(synced, edits)
    for (const [file, text] of Object.entries(edits) as [PackageFile, string | null][]) {
      if (text !== null) {
        handTexts.set(file, (handTexts.get(file) ?? new Set()).add(hashOf(text)))
      }
    }
    await submit(packagesInputs.setFiles(edits))
  }

  const sync = async () => {
    if (drain !== undefined) {
      dirty = true
      return
    }
    try {
      await sendHandEdits(readDisk(), FILES)
    } catch (error) {
      log(`wishem: cannot read the package files: ${message(error)}`)
    }
  }

  const restartTimer = () => {
    if (closed) {
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void sync()
    }, quietMs)
  }

  const watchFolder = (folder: string, name: string) => {
    try {
      const watcher = fs.watch(folder, { persistent: false }, (_event, changed) => {
        if (changed === null || changed === name) {
          restartTimer()
        }
      })
      watcher.on('error', (error: Error) => {
        log(`wishem: the watch of ${folder} failed: ${error.message}`)
        watcher.close()
      })
      watchers.push(watcher)
    } catch (error) {
      log(`wishem: cannot watch ${folder}: ${message(error)}`)
    }
  }

  const report = (install: InstallState, installed: InstalledVersions = part().installed) => {
    lastReport = { install, installed }
    return submit(packagesInputs.report({ install, installed }))
  }

  const filesDiffer = () => FILES.some((file) => part().files[file] !== synced[file])

  /**
   * The problem that stops an install, or `undefined`.
   */
  const problem = (basis: Record<PackageSide, string | null>): string | undefined => {
    for (const side of SIDES) {
      const found = manifestProblem(basis[side], side)
      if (found !== undefined) {
        return found
      }
    }
    for (const name of ROOT_MANIFESTS) {
      if (fs.existsSync(path.join(root, name))) {
        return `${name} at the root of the project is not part of a workbench project. Remove the file, or restart the workbench to install it.`
      }
    }
    if ((readText(path.join(root, '.npmrc')) ?? undefined) !== options.npmrcText) {
      return '.npmrc of the root changed while the workbench runs. Restore the file, or restart the workbench to install with it.'
    }
    const workspace = readText(path.join(root, 'pnpm-workspace.yaml'))
    for (const line of workspace?.split('\n').map((text) => text.trimEnd()) ?? []) {
      if (line.trim() !== '' && !line.trimStart().startsWith('#') && !workspaceLines.has(line)) {
        return `pnpm-workspace.yaml has the line "${line}", which the workbench did not write. Restore the file, or restart the workbench to install it.`
      }
    }
    return undefined
  }

  const writeFiles = () => {
    const current = part().files
    let folder: string | undefined
    const copied: PackageFile[] = []
    for (const file of FILES) {
      if (current[file] === synced[file]) {
        continue
      }
      const text = readText(pathOf(file))
      if (text !== null && (text !== synced[file] || handTexts.get(file)?.has(hashOf(text)) === true)) {
        folder ??= makeReplacedFolder(options.modelFolder)
        const copy = path.join(folder, 'packages', ...file.split('/'))
        fs.mkdirSync(path.dirname(copy), { recursive: true })
        fs.writeFileSync(copy, text)
        copied.push(file)
      }
      replaceFile(pathOf(file), current[file])
      synced[file] = current[file]
    }
    if (folder !== undefined && rewoundFrom !== undefined) {
      log(
        `wishem: the rewind replaced hand edits of ${copied.join(', ')}. They are in ${folder}. A rewind to ${String(rewoundFrom)} restores them.`,
      )
    }
    rewoundFrom = undefined
  }

  const finish = (outcome: { force: boolean; installed: boolean; lockSent: boolean }) => {
    busy = false
    options.onJob?.(outcome)
  }

  /**
   * One job: the steps of the install queue.
   */
  const job = async (first: boolean) => {
    let force = first
    for (;;) {
      busy = true
      const outcome = { force, installed: false, lockSent: false }
      try {
        writeFiles()
      } catch (error) {
        log(`wishem: cannot write the package files: ${message(error)}`)
        await report({ status: 'failed', message: `The package files were not written: ${message(error)}`, lines: [] })
        finish(outcome)
        return
      }
      const basis: Record<PackageSide, string | null> = {
        workbench: part().files['workbench/package.json'],
        product: part().files['product/package.json'],
      }
      const found = problem(basis)
      if (found !== undefined) {
        await report({ status: 'failed', message: found, lines: [] })
        finish(outcome)
        return
      }
      await report(force ? { status: 'running', force: true } : { status: 'running' })
      await options.holdInstall?.()
      if (closed) {
        return
      }
      let result: Awaited<ReturnType<PackageInstall>>
      try {
        result = await options.install({ force, signal: abort.signal })
      } catch (error) {
        result = {
          run: { ok: false, message: `pnpm did not start: ${message(error)}.`, lines: [] },
          installed: part().installed,
          restart: [],
        }
      }
      outcome.installed = true
      if (isClosed() || (!result.run.ok && 'stopped' in result.run)) {
        return
      }
      const disk = readDisk()
      const now = part().files
      if (now['workbench/package.json'] !== basis.workbench || now['product/package.json'] !== basis.product) {
        if (disk['pnpm-lock.yaml'] !== undefined) {
          synced['pnpm-lock.yaml'] = disk['pnpm-lock.yaml']
        }
        force = queued?.force ?? false
        queued = undefined
        finish(outcome)
        continue
      }
      const lockfile = disk['pnpm-lock.yaml']
      if (lockfile !== undefined) {
        synced['pnpm-lock.yaml'] = lockfile
        if (lockfile !== now['pnpm-lock.yaml']) {
          outcome.lockSent = await submit(packagesInputs.lock({ lockfile, basis }))
        }
      }
      const install: InstallState =
        result.run.ok ? { status: 'installed', ...(result.restart.length > 0 ? { restart: result.restart } : {}) }
        : 'message' in result.run ? { status: 'failed', message: result.run.message, lines: result.run.lines }
        : { status: 'failed', message: 'pnpm did not end.', lines: [] }
      await report(install, result.installed)
      await sendHandEdits(disk, MANIFESTS)
      finish(outcome)
      return
    }
  }

  const run = async () => {
    try {
      while (queued !== undefined && !closed) {
        const { force } = queued
        queued = undefined
        try {
          await job(force)
        } catch (error) {
          log(`wishem: the package install failed: ${message(error)}`)
        }
      }
    } finally {
      drain = undefined
      if (dirty && !closed) {
        dirty = false
        void sync()
      }
    }
  }

  const request = (force: boolean) => {
    if (closed) {
      return
    }
    queued = { force: (queued?.force ?? false) || force }
    drain ??= run()
  }

  const writer = hub.attach({ id: `${PACKAGES_FILES_ID}-writer`, kind: 'output' })
  writer.subscribe((event: HubEvent) => {
    if (event.type !== 'applied') {
      return
    }
    const current = part()
    const before = seenPart
    seenPart = current
    if (event.input.source === PACKAGES_FILES_ID) {
      return
    }
    if (event.input.type === INSTALL_TYPE) {
      request((event.input.payload as { force?: boolean } | undefined)?.force === true)
    } else if (current !== before) {
      const rewind = event.input.type === REWIND_INPUT_TYPE
      if (rewind && filesDiffer()) {
        rewoundFrom = event.input.seq - 1
      }
      if (filesDiffer() || current.install.status === 'pending') {
        request(false)
      } else if (
        rewind &&
        !busy &&
        !isDeepStrictEqual({ install: current.install, installed: current.installed }, lastReport)
      ) {
        void report(lastReport.install, lastReport.installed)
      }
    }
  })

  return {
    loaded: async (side) => {
      const { install, installed } = part()
      if (install.status !== 'installed' || install.restart?.some((ref) => ref.side === side) !== true) {
        return
      }
      const restart = install.restart.filter((ref) => ref.side !== side)
      await report({ status: 'installed', ...(restart.length > 0 ? { restart } : {}) }, installed)
    },
    watch: () => {
      watchFolder(root, 'pnpm-lock.yaml')
      watchFolder(path.join(root, 'workbench'), 'package.json')
      watchFolder(path.join(root, 'product'), 'package.json')
    },
    close: async () => {
      closed = true
      abort.abort()
      clearTimeout(timer)
      watchers.forEach((watcher) => {
        watcher.close()
      })
      await drain
      writer.close()
      input.close()
    },
  }
}
