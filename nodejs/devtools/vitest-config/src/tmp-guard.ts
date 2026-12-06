import { chmodSync, lstatSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** The part of a vitest `TestProject` that the guard reads. */
export interface TmpGuardProject {
  config?: { provide?: Record<string, unknown> }
}

/** Entries that Node.js itself makes in the temporary folder; strict mode does not report them. */
const RUNTIME_ENTRIES = new Set(['node-compile-cache'])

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

/**
 * Vitest global setup. Makes a fresh folder for the test run and points `TMPDIR`, `TEMP` and
 * `TMP` at it before the workers start, so `os.tmpdir()` gives that folder in tests, workers
 * and child processes. The teardown removes the folder, also when it holds read-only files.
 *
 * In strict mode (env `VITEST_TMP_STRICT=1`, or the project value `tmpStrict`) the teardown
 * throws and lists each entry that the run left in the folder.
 */
export default function setupTmpGuard(project?: TmpGuardProject): () => void {
  const folder = mkdtempSync(path.join(tmpdir(), 'vitest-run-'))
  process.env.TMPDIR = folder
  process.env.TEMP = folder
  process.env.TMP = folder

  return () => {
    const strict = process.env.VITEST_TMP_STRICT === '1' || project?.config?.provide?.tmpStrict === true
    const leftovers = readdirSync(folder)
      .filter((name) => !RUNTIME_ENTRIES.has(name))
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
