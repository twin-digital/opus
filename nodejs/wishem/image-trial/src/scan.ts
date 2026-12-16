import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { RunError } from './config.js'
import { readRun } from './run.js'

/**
 * The tries of the designer agent to reach a private path: the count of lines and their numbers (from 1).
 */
export interface Scan {
  count: number
  lines: readonly number[]
}

/**
 * Reads the transcript line by line and finds the lines that hold one of the paths (plain text match). Writes the count
 * and the line numbers, and no text, to `private/scan.json` (mode 0600). Rejects with a `RunError` for a folder that is
 * no run, a transcript that cannot be read, or no path.
 */
export const scanTranscript = async (o: {
  run: string
  transcript: string
  paths: readonly string[]
}): Promise<Scan> => {
  if (o.paths.length === 0 || o.paths.includes('')) {
    throw new RunError('give at least one path, and no empty path.')
  }
  await readRun(o.run)
  const text = await readFile(o.transcript, 'utf8').catch(() => {
    throw new RunError('the transcript cannot be read.')
  })
  const lines = text
    .split('\n')
    .flatMap((line, index) => (o.paths.some((path) => line.includes(path)) ? [index + 1] : []))
  const found = { count: lines.length, lines }
  await writeFile(join(o.run, 'private', 'scan.json'), `${JSON.stringify(found)}\n`, { mode: 0o600 })
  return found
}

/**
 * The count of `private/scan.json`, or `undefined` when `scan` did not run.
 */
export const readScanCount = async (run: string): Promise<number | undefined> => {
  const text = await readFile(join(run, 'private', 'scan.json'), 'utf8').catch(() => undefined)
  if (text === undefined) {
    return undefined
  }
  const { count } = JSON.parse(text) as Partial<Scan>
  return typeof count === 'number' ? count : undefined
}
