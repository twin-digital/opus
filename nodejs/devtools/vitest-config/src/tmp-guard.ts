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
 * throws and lists each entry that the run left in the folder.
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
    const leftovers = readdirSync(folder)
      .filter((name) => name !== PID_FILE && !RUNTIME_ENTRIES.has(name))
      .sort()
    makeWritable(folder)
    rmSync(folder, { force: true, recursive: true })

    if (strict && leftovers.length > 0) {
      // vitest only logs a teardown error, so fail the process status here
      process.exitCode = 1
      throw new Error(
        `The test run left ${String(leftovers.length)} entries in its temporary folder:\n` +
          leftovers.map((name) => `  ${name}`).join('\n'),
      )
    }
  }
}
