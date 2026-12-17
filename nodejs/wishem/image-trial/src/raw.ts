import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import type { Id } from '@thrashplay/wishem-core'
import { ASSET_TYPE, GENERATE_TYPE, readPipelines, type PipelineView } from '@thrashplay/wishem-image-pipeline'
import { loadJudge, type JudgeResult, type ModelCall, type NamedPicture } from '@thrashplay/wishem-image-pipeline/node'
import { assetOfSlot, readCopy } from './made.js'
import type { RunFacts } from './run.js'

/**
 * The best raw generator picture of a slot: its hash and its judge result.
 */
export interface RawResult {
  sha256: string
  judge: JudgeResult
}

const BYTES = 'bytes'

/**
 * The hashes of each picture that a Generate stage of the pipeline of the asset made, in each run, and of the pipeline
 * that an Asset stage follows.
 */
const generated = (
  view: PipelineView,
  byAsset: ReadonlyMap<Id, PipelineView>,
  assetOf: ReadonlyMap<Id, Id>,
  visited: ReadonlySet<Id>,
): Set<string> => {
  const hashes = new Set<string>()
  if (visited.has(view.asset)) {
    return hashes
  }
  const seen = new Set(visited).add(view.asset)
  for (const stage of view.stages) {
    if (stage.type === GENERATE_TYPE) {
      for (const { image } of [...stage.runs, ...stage.output]) {
        hashes.add(image)
      }
    } else if (stage.type === ASSET_TYPE) {
      const follows = stage.references.flatMap(({ items }) => items).at(0)?.notes.follows
      const followed = typeof follows === 'string' ? byAsset.get(assetOf.get(follows) ?? '') : undefined
      if (followed !== undefined) {
        generated(followed, byAsset, assetOf, seen).forEach((hash) => hashes.add(hash))
      }
    }
  }
  return hashes
}

const readBytes = async (copy: string, hash: string): Promise<Uint8Array | undefined> => {
  for (const store of ['workbench', 'product']) {
    const folder = join(copy, store, 'model', BYTES)
    const name = (await readdir(folder).catch(() => [] as string[])).find((one) => one.startsWith(`${hash}.`))
    if (name !== undefined) {
      return readFile(join(folder, name)).catch(() => undefined)
    }
  }
  return undefined
}

const readPicture = (bytes: Uint8Array) => {
  try {
    return readPng(bytes)
  } catch {
    return undefined
  }
}

/**
 * The raw generator pictures of each slot that have a PNG file in the copy, by slot.
 */
export const rawPictures = async (
  copy: string,
  slots: readonly string[],
): Promise<ReadonlyMap<string, readonly { sha256: string; picture: NamedPicture['picture'] }[]>> => {
  const read = await readCopy(copy)
  if (read === undefined) {
    return new Map()
  }
  const views = readPipelines(read.state)
  const byAsset = new Map(views.map((view) => [view.asset, view]))
  const assetOf = new Map(
    views.flatMap((view) =>
      [view.result.component, ...view.stages.map(({ component }) => component)].map((id) => [id, view.asset] as const),
    ),
  )
  const entries = await Promise.all(
    slots.map(async (slot) => {
      const asset = assetOfSlot(read.files, slot)
      const view = asset === undefined ? undefined : byAsset.get(asset)
      const hashes = view === undefined ? [] : [...generated(view, byAsset, assetOf, new Set())]
      const found = await Promise.all(
        hashes.map(async (sha256) => {
          const bytes = await readBytes(copy, sha256)
          const picture = bytes === undefined ? undefined : readPicture(bytes)
          return picture === undefined ? [] : [{ sha256, picture }]
        }),
      )
      return [slot, found.flat()] as const
    }),
  )
  return new Map(entries)
}

/**
 * The best raw generator picture of each slot, judged with the settings, the model call, and the criteria of the final
 * check. A slot with no raw picture is not in the result. The best picture is the one with the highest score.
 */
export const judgeRaw = async (o: {
  run: RunFacts
  folder: string
  slots: readonly string[]
  call: ModelCall
  criteriaMark: string
}): Promise<ReadonlyMap<string, RawResult>> => {
  const pictures = await rawPictures(o.folder, o.slots)
  const flat = [...pictures].flatMap(([name, list]) => list.map(({ sha256, picture }) => ({ name, sha256, picture })))
  if (flat.length === 0) {
    return new Map()
  }
  const judge = await loadJudge()
  const results = await judge.judgePictures(
    flat.map(({ name, picture }) => ({ name, picture })),
    { call: o.call, criteriaMark: o.criteriaMark, settings: o.run.judge, encode: writePng },
  )
  const best = new Map<string, RawResult>()
  flat.forEach(({ name, sha256 }, index) => {
    const judged = results[index] as JudgeResult | undefined
    const current = best.get(name)
    if (judged !== undefined && (current === undefined || (judged.score ?? -1) > (current.judge.score ?? -1))) {
      best.set(name, { sha256, judge: judged })
    }
  })
  return best
}
