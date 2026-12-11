import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HResult } from './measure.js'
import type { Image } from './png.js'
import { writePng } from './png.js'

/**
 * The result of a run. The keys are in a fixed order. It holds no time and no absolute path.
 */
export interface JudgeResult {
  judgeVersion: string
  input: { set: string[]; manifest: string; brief: string; sha256: Record<string, string> }
  ignored: string[]
  slots: HResult['slots']
  set: HResult['set']
  floors: HResult['floors']
  totals: { h: number; s: number | null; rating: number | null }
  s: null
}

/**
 * Makes the result of a `measure` run: Part S is `null`.
 */
export const buildResult = ({
  judgeVersion,
  input,
  ignored,
  h,
}: {
  judgeVersion: string
  input: JudgeResult['input']
  ignored: string[]
  h: HResult
}): JudgeResult => ({
  judgeVersion,
  input: { set: input.set, manifest: input.manifest, brief: input.brief, sha256: input.sha256 },
  ignored,
  slots: h.slots,
  set: h.set,
  floors: h.floors,
  totals: { h: h.h, s: null, rating: null },
  s: null,
})

/**
 * The sha256 of a file, in hex.
 */
export const hashFile = async (file: string): Promise<string> =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')

const writeAtomic = async (file: string, bytes: string | Uint8Array) => {
  const temporary = `${file}.${process.pid}.tmp`
  await writeFile(temporary, bytes)
  await rename(temporary, file)
}

/**
 * Writes `result.json` and `sheet.png` in the folder, each through a temporary file and a rename.
 */
export const writeOutput = async (folder: string, result: JudgeResult, sheet: Image): Promise<void> => {
  await mkdir(folder, { recursive: true })
  await writeAtomic(join(folder, 'sheet.png'), writePng(sheet))
  await writeAtomic(join(folder, 'result.json'), `${JSON.stringify(result, null, 2)}\n`)
}
