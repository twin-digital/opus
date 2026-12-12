import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PartS } from './absolute.js'
import { totalS } from './absolute.js'
import type { HResult } from './measure.js'
import type { Comparison } from './pairwise.js'
import type { ResultPin } from './pin.js'
import type { Image } from './png.js'
import { writePng } from './png.js'

/**
 * The result of a run. The keys are in a fixed order. It holds no time and no absolute path.
 */
export interface JudgeResult {
  judgeVersion: string
  input: { set: string[]; manifest: string; brief: string; sha256: Record<string, string> }
  pin: ResultPin | null
  ignored: string[]
  slots: HResult['slots']
  set: HResult['set']
  floors: HResult['floors']
  totals: { h: number; s: number | null; rating: number | null }
  s: (PartS & { comparisons: Comparison[] }) | null
}

/**
 * Makes the result of a run. With no `s` (a `measure` run), Part S is `null`. With no `pairwise` (`--no-pairwise`), the rating is `null` and `comparisons` is empty.
 */
export const buildResult = ({
  judgeVersion,
  input,
  ignored,
  h,
  pin = null,
  s = null,
  pairwise = null,
}: {
  judgeVersion: string
  input: JudgeResult['input']
  ignored: string[]
  h: HResult
  pin?: ResultPin | null
  s?: PartS | null
  pairwise?: { rating: number | null; comparisons: Comparison[]; errors: string[] } | null
}): JudgeResult => ({
  judgeVersion,
  input: { set: input.set, manifest: input.manifest, brief: input.brief, sha256: input.sha256 },
  pin: pin === null ? null : { trial: pin.trial, tag: pin.tag, commit: pin.commit, sha256: pin.sha256 },
  ignored,
  slots: h.slots,
  set: h.set,
  floors: h.floors,
  totals: { h: h.h, s: s === null ? null : totalS(s), rating: pairwise?.rating ?? null },
  s:
    s === null ? null : (
      {
        sprites: s.sprites,
        set: s.set,
        seed: s.seed,
        comparisons: pairwise?.comparisons ?? [],
        errors: [...s.errors, ...(pairwise?.errors ?? [])],
      }
    ),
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
