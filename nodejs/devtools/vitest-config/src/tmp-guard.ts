import { chmodSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** The part of a vitest `TestProject` that the guard reads. */
export interface TmpGuardProject {
  config?: { provide?: Record<string, unknown> }
}

/** Entries that Node.js itself makes in the temporary folder; strict mode does not report them. */
const RUNTIME_ENTRIES = new Set(['node-compile-cache'])

/** Name of the file in a run folder that holds the PID of its run; strict mode does not report it. */
export const PID_FILE = '.vitest-run-pid'

const RUN_FOLDER_PREFIX = 'vitest-run-'
const STALE_AGE_MS = 60 * 60 * 1000

/** Replaceable parts of the guard, for tests. */
export interface TmpGuardDeps {
  /** Tells if the process with this PID runs. */
  isAlive?: (pid: number) => boolean
  /** Time in ms that the strict teardown waits for entries to go away. Default: 5000. */
  settleMs?: number
}

const SETTLE_MS = 5000
const POLL_MS = 100

const sleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/** The entries of `folder` that strict mode reports, sorted. */
const listLeftovers = (folder: string): string[] =>
  readdirSync(folder)
    .filter((name) => name !== PID_FILE && !RUNTIME_ENTRIES.has(name))
    .sort()

/** Path and last change of the newest file (or empty folder) at or below `entry`; undefined when it is gone. */
const newest = (entry: string): { file: string; mtimeMs: number } | undefined => {
  try {
    const stat = lstatSync(entry)
    let best: { file: string; mtimeMs: number } | undefined
    if (stat.isDirectory()) {
      for (const name of readdirSync(entry)) {
        const child = newest(path.join(entry, name))
        if (child !== undefined && (best === undefined || child.mtimeMs > best.mtimeMs)) {
          best = child
        }
      }
    }
    return best ?? { file: entry, mtimeMs: stat.mtimeMs }
  } catch {
    return undefined
  }
}

/** Waits until no entry is left, or the wait ends; gives the entries that remain. */
const settle = (folder: string, waitMs: number): string[] => {
  const end = Date.now() + waitMs
  let left = listLeftovers(folder)
  while (left.length > 0 && Date.now() < end) {
    sleep(POLL_MS)
    left = listLeftovers(folder)
  }
  return left
}

/** One entry: its name, its newest file, and the age of the last change. */
const describeEntry = (folder: string, name: string, before: Map<string, number>): string => {
  const found = newest(path.join(folder, name))
  if (found === undefined) {
    return `  ${name}`
  }
  const age = Math.max(0, Math.round((Date.now() - found.mtimeMs) / 1000))
  const live = before.get(name) !== found.mtimeMs ? ' (still changing: a process writes to it)' : ''
  return `  ${name}\n    newest: ${path.relative(folder, found.file) || '.'}, changed ${String(age)} s ago${live}`
}

const processRuns = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Make `dir` and everything below it writable so `rmSync` can remove it. */
const makeWritable = (dir: string): void => {
  chmodSync(dir, 0o700)
  for (const name of readdirSync(dir)) {
    const entry = path.join(dir, name)
    const stat = lstatSync(entry)
    if (stat.isDirectory()) {
      makeWritable(entry)
    } else if (!stat.isSymbolicLink()) {
      chmodSync(entry, 0o600)
    }
  }
}

/** Remove each run folder in `base` that is older than 1 hour and whose PID file names a process that does not run. */
const sweepStale = (base: string, isAlive: (pid: number) => boolean): void => {
  for (const name of readdirSync(base)) {
    if (!name.startsWith(RUN_FOLDER_PREFIX)) {
      continue
    }
    const dir = path.join(base, name)
    try {
      if (!statSync(dir).isDirectory() || Date.now() - statSync(dir).mtimeMs < STALE_AGE_MS) {
        continue
      }
      const pid = Number.parseInt(readFileSync(path.join(dir, PID_FILE), 'utf8'), 10)
      if (Number.isNaN(pid) || isAlive(pid)) {
        continue
      }
      makeWritable(dir)
      rmSync(dir, { force: true, recursive: true })
    } catch {
      // a folder with no PID file or a folder of another run stays
    }
  }
}

/**
 * Vitest global setup. Makes a fresh folder for the test run and points `TMPDIR`, `TEMP` and
 * `TMP` at it before the workers start, so `os.tmpdir()` gives that folder in tests, workers
 * and child processes. The teardown removes the folder, also when it holds read-only files.
 *
 * In strict mode (env `VITEST_TMP_STRICT=1`, or the project value `tmpStrict`) the teardown
 * throws and lists each entry that the run left in the folder, with its newest file and the
 * age of that file. Before it throws, it waits up to 5 s for the entries to go away, so a
 * removal that is still in progress does not fail the run.
 *
 * The folder holds a PID file. At setup, the guard removes each other run folder in the base
 * temporary folder that is older than 1 hour and whose PID file names a process that does not
 * run. A `SIGINT` or `SIGTERM` removes the folder and exits with the code of the signal.
 */
export default function setupTmpGuard(project?: TmpGuardProject, deps: TmpGuardDeps = {}): () => void {
  const base = tmpdir()
  try {
    sweepStale(base, deps.isAlive ?? processRuns)
  } catch {
    // an unreadable base folder is not a failure of the run
  }
  const folder = mkdtempSync(path.join(base, RUN_FOLDER_PREFIX))
  writeFileSync(path.join(folder, PID_FILE), String(process.pid))
  process.env.TMPDIR = folder
  process.env.TEMP = folder
  process.env.TMP = folder

  const removeHandlers = () => {
    process.removeListener('SIGINT', onSigint)
    process.removeListener('SIGTERM', onSigterm)
  }
  const onSignal = (code: number) => {
    removeHandlers()
    try {
      makeWritable(folder)
      rmSync(folder, { force: true, recursive: true })
    } finally {
      process.exit(code)
    }
  }
  const onSigint = () => {
    onSignal(130)
  }
  const onSigterm = () => {
    onSignal(143)
  }
  process.on('SIGINT', onSigint)
  process.on('SIGTERM', onSigterm)

  return () => {
    removeHandlers()
    const strict = process.env.VITEST_TMP_STRICT === '1' || project?.config?.provide?.tmpStrict === true
    // an entry of a removal that is in progress goes away during the wait
    const first = listLeftovers(folder)
    const before = new Map(first.map((name) => [name, newest(path.join(folder, name))?.mtimeMs ?? 0]))
    const leftovers = strict && first.length > 0 ? settle(folder, deps.settleMs ?? SETTLE_MS) : first
    const report = leftovers.map((name) => describeEntry(folder, name, before))
    makeWritable(folder)
    rmSync(folder, { force: true, recursive: true })

    if (strict && leftovers.length > 0) {
      // vitest only logs a teardown error, so fail the process status here
      process.exitCode = 1
      throw new Error(
        `The test run left ${String(leftovers.length)} entries in its temporary folder:\n` + report.join('\n'),
      )
    }
  }
}
