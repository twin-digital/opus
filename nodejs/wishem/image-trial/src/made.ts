import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validateModel, type AssetFilesPart, type Id, type Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { parseSessionLine, type SessionLine } from '@thrashplay/wishem-host-nodejs/session-log'
import {
  ASSET_TYPE,
  FILE_TYPE,
  GENERATE_TYPE,
  readPipelines,
  stageTypesOf,
  type PipelineState,
  type PipelineView,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { readStageFiles } from '@thrashplay/wishem-image-pipeline/node'
import { slotFile } from '@thrashplay/wishem-trial-game'

export type Made = 'ok' | 'drawn by code' | 'from a file' | 'from outside the pipeline' | 'not the result of a pipeline'

const NOT_A_RESULT: Made = 'not the result of a pipeline'

interface Walk {
  made: Made
  /**
   * The hashes of the Generate output and its references.
   */
  path: ReadonlySet<string>
}

const hashesOf = (items: readonly { image: string }[]): string[] => items.map(({ image }) => image)

/**
 * The outcome of the source of a pipeline. A pipeline with an enabled Generate stage that has output gives `ok`, at
 * any place in its stage list. With no such stage, the first enabled Asset stage with output gives the outcome of the
 * followed pipeline. With neither, the first enabled stage with output that is a File stage or has an empty input gives `from a file` or `drawn by
 * code`. Otherwise the outcome is `not the result of a pipeline`. A later stage, such as a hand edit or a written step,
 * does not change the outcome.
 */
const walkPipeline = (
  view: PipelineView,
  byAsset: ReadonlyMap<Id, PipelineView>,
  assetOf: ReadonlyMap<Id, Id>,
  visited: ReadonlySet<Id>,
): Walk => {
  const path = new Set<string>()
  const fail = (made: Made): Walk => ({ made, path })
  if (visited.has(view.asset) || !view.settled) {
    return fail(NOT_A_RESULT)
  }
  const seen = new Set(visited).add(view.asset)
  const stages = view.stages.filter(({ enabled, output }) => enabled && output.length > 0)
  const generates = stages.filter(({ type }) => type === GENERATE_TYPE)
  if (generates.length > 0) {
    for (const stage of generates) {
      hashesOf(stage.output).forEach((hash) => path.add(hash))
      for (const { items } of stage.references) {
        hashesOf(items).forEach((hash) => path.add(hash))
      }
    }
    return { made: 'ok', path }
  }
  const asset = stages.find(({ type }) => type === ASSET_TYPE)
  if (asset !== undefined) {
    const follows = asset.references.flatMap(({ items }) => items).at(0)?.notes.follows
    const followed = typeof follows === 'string' ? byAsset.get(assetOf.get(follows) ?? '') : undefined
    return followed === undefined ? fail(NOT_A_RESULT) : walkPipeline(followed, byAsset, assetOf, seen)
  }
  for (const stage of stages) {
    if (stage.type === FILE_TYPE) {
      return fail('from a file')
    }
    if (stage.input.length === 0) {
      return fail('drawn by code')
    }
  }
  return fail(NOT_A_RESULT)
}

/**
 * The hashes that the session lines name in an `image-call` line, and in the `picture` lines of an `import` line.
 */
const outsideHashes = (lines: readonly SessionLine[]): ReadonlySet<string> => {
  const imports = new Set(lines.flatMap((line) => (line.kind === 'import' ? [line.seq] : [])))
  return new Set(
    lines.flatMap((line) =>
      line.kind === 'image-call' || (line.kind === 'picture' && imports.has(line.seq)) ? [line.hash] : [],
    ),
  )
}

/**
 * The outcome of the made-in-Wishem check for the asset with the frozen picture `frozen`.
 */
export const madeOfSlot = (state: PipelineState, lines: readonly SessionLine[], asset: Id, frozen: string): Made => {
  const views = readPipelines(state)
  const byAsset = new Map(views.map((view) => [view.asset, view]))
  const assetOf = new Map(
    views.flatMap((view) =>
      [view.result.component, ...view.stages.map(({ component }) => component)].map((id) => [id, view.asset] as const),
    ),
  )
  const view = byAsset.get(asset)
  if (!view?.result.output.some(({ image }) => image === frozen)) {
    return NOT_A_RESULT
  }
  const { made, path } = walkPipeline(view, byAsset, assetOf, new Set())
  if (made !== 'ok') {
    return made
  }
  const outside = outsideHashes(lines)
  return [...path].some((hash) => outside.has(hash)) ? 'from outside the pipeline' : 'ok'
}

const readModel = async (folder: string, targets: readonly Model[] = []): Promise<Model | undefined> => {
  const read = await readModelFolder(folder)
  const checked = read.data === undefined ? undefined : validateModel(read.data, { targets })
  return checked?.ok === true ? checked.model : undefined
}

const readFolderTexts = async (folder: string): Promise<Record<string, string>> => {
  const names = await readdir(folder).catch(() => [] as string[])
  const entries = await Promise.all(
    names.map(async (name) => [name, await readFile(join(folder, name), 'utf8').catch(() => undefined)] as const),
  )
  return Object.fromEntries(entries.flatMap(([name, text]) => (text === undefined ? [] : [[name, text] as const])))
}

const readSessions = async (copy: string): Promise<SessionLine[]> => {
  const folder = join(copy, '.wishem', 'sessions')
  const names = (await readdir(folder).catch(() => [] as string[])).filter((name) => name.endsWith('.jsonl'))
  const texts = await Promise.all(names.map((name) => readFile(join(folder, name), 'utf8')))
  return texts.flatMap((text) =>
    text.split('\n').flatMap((line) => {
      const parsed = line === '' ? undefined : parseSessionLine(line)
      return parsed === undefined ? [] : [parsed]
    }),
  )
}

const readAssetFiles = async (folder: string): Promise<AssetFilesPart> => {
  const text = await readFile(join(folder, 'asset-files.json'), 'utf8').catch(() => '{}')
  const { files = [] } = JSON.parse(text) as { files?: { path: string; asset: Id }[] }
  const paths: Record<Id, string[]> = {}
  for (const { path, asset } of files) {
    paths[asset] = [...(paths[asset] ?? []), path]
  }
  return paths
}

const sha256Of = (bytes: Uint8Array): string => `sha256-${createHash('sha256').update(bytes).digest('hex')}`

/**
 * The pipelines of a copy: the state that `readPipelines` reads, the session lines, and the asset files of the product.
 * Gives no value when a model folder of the copy is not correct. The parts `tasks` and `update` are empty: the copy is
 * quiet.
 */
export const readCopy = async (
  copy: string,
): Promise<{ state: PipelineState; lines: readonly SessionLine[]; files: AssetFilesPart } | undefined> => {
  const productFolder = join(copy, 'product', 'model')
  const product = await readModel(productFolder)
  const workbench = product === undefined ? undefined : await readModel(join(copy, 'workbench', 'model'), [product])
  if (product === undefined || workbench === undefined) {
    return undefined
  }
  const [files, scripts, lines, builtIn] = await Promise.all([
    readAssetFiles(productFolder),
    readFolderTexts(join(copy, 'workbench', 'scripts')),
    readSessions(copy),
    readStageFiles(),
  ])
  const builtInTypes = stageTypesOf(builtIn, workbench.definitions, true)
  const known = new Set(builtInTypes.map(({ componentType }) => componentType))
  const stageTypes: readonly StageType[] = [
    ...builtInTypes,
    ...stageTypesOf(scripts, workbench.definitions, false).filter(({ componentType }) => !known.has(componentType)),
  ]
  return { state: { product, workbench, tasks: {}, digest: '', files, stageTypes }, lines, files }
}

/**
 * The asset of a slot: the asset that holds the slot file.
 */
export const assetOfSlot = (files: AssetFilesPart, slot: string): Id | undefined => {
  const assetPath = slotFile(slot).replace(/^product\/model\//, '')
  return Object.entries(files).find(([, paths]) => paths.includes(assetPath))?.[0]
}

/**
 * The made-in-Wishem outcome of each slot of a copy.
 * With `frozen`, the hash of a slot is the hash of its frozen bytes and the live slot file is not read.
 */
export const madeInWishem = async (
  copy: string,
  slots: readonly string[],
  frozen?: ReadonlyMap<string, Uint8Array>,
): Promise<ReadonlyMap<string, Made>> => {
  const read = await readCopy(copy)
  if (read === undefined) {
    return new Map(slots.map((slot) => [slot, NOT_A_RESULT]))
  }
  const { state, lines, files } = read
  const entries = await Promise.all(
    slots.map(async (slot) => {
      const asset = assetOfSlot(files, slot)
      const bytes =
        frozen === undefined ? await readFile(join(copy, slotFile(slot))).catch(() => undefined) : frozen.get(slot)
      const made =
        asset === undefined || bytes === undefined ? NOT_A_RESULT : madeOfSlot(state, lines, asset, sha256Of(bytes))
      return [slot, made] as const
    }),
  )
  return new Map(entries)
}
