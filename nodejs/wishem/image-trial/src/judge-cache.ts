import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { JudgeCache, JudgeResult } from '@thrashplay/wishem-image-pipeline/node'

const sha256 = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex')

const KEY = /^[0-9a-f]{64}$/

const isResult = (value: unknown): value is JudgeResult => {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const one = value as Record<string, unknown>
  return (
    typeof one.score === 'number' &&
    Array.isArray(one.notes) &&
    one.notes.every((note) => typeof note === 'string') &&
    typeof one.held === 'boolean' &&
    typeof one.refused === 'number' &&
    typeof one.tokens === 'number' &&
    typeof one.judge === 'string' &&
    Array.isArray(one.rawRefused)
  )
}

/**
 * The cache of the picture judge in a folder of a run. A key is the sha256 of the judge version (the models, the
 * samples, and the criteria mark), the model, the texts of the ask, and the sha256 of each picture. A result with a
 * problem is not kept. The cache keeps one file for each key and holds no link to another folder.
 */
export const createJudgeCache = (folder: string): JudgeCache => ({
  keyOf: (request, judge) =>
    sha256(
      JSON.stringify([
        judge,
        request.model,
        request.system,
        request.text,
        request.images.map((image) => sha256(image)),
      ]),
    ),
  get: async (key) => {
    if (!KEY.test(key)) {
      return undefined
    }
    try {
      const value: unknown = JSON.parse(await readFile(join(folder, `${key}.json`), 'utf8'))
      return isResult(value) ? value : undefined
    } catch {
      return undefined
    }
  },
  put: async (key, result) => {
    if (!KEY.test(key)) {
      return
    }
    const { cached: _cached, ...kept } = result
    await mkdir(folder, { recursive: true, mode: 0o700 })
    const temporary = join(folder, `${key}.${randomUUID()}.tmp`)
    await writeFile(temporary, JSON.stringify(kept), { mode: 0o600 })
    await rename(temporary, join(folder, `${key}.json`))
  },
})
