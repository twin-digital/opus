import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { modelHashes } from '@thrashplay/wishem-core'
import type { ByteEntry, ByteIndexPart, Model, ModelHash, Problem } from '@thrashplay/wishem-core'
import { ASSETS_FOLDER, assetValues, parseAssetFileMap } from './asset-files.js'
import { byteFileHashes, listByteFiles, readFirstByteFile } from './byte-files.js'
import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'

/**
 * The entry of the map `asset-files.json` for one `bytes` value of an asset.
 */
export interface AssetFileEntry {
  path: string
  asset: string
  component: string
  field: string
}

/**
 * An asset file that changed while no construct ran.
 */
export interface AssetFileEdit {
  path: string
  /**
   * The hash of the new bytes of the file.
   */
  hash: string
}

/**
 * The result of the read of the asset files for a first model.
 */
export interface ModelBytes {
  /**
   * The entry of each hash of the model that has bytes.
   */
  entries: ByteIndexPart
  /**
   * The hash of each path of `assets/` that is the file of a value. For an edit, the hash of `state.json`.
   */
  files: ReadonlyMap<string, string>
  /**
   * The path of each name in `assets/`, also of a file of no value.
   */
  existing: ReadonlySet<string>
  /**
   * The path of each byte file whose bytes agree with its hash, and that hash.
   */
  byteFiles: ReadonlyMap<string, string>
  /**
   * The entries of `asset-files.json` that name a `bytes` value of the model.
   */
  map: AssetFileEntry[]
  /**
   * The file that each `bytes` value of an asset holds, in model order. Also a missing file that a restore writes.
   */
  held: AssetFileEntry[]
  /**
   * The asset files that changed while no construct ran.
   */
  edits: AssetFileEdit[]
  /**
   * The entries whose file does not exist and whose bytes are in the hidden store.
   */
  restores: AssetFileEntry[]
  /**
   * The missing asset files whose bytes are nowhere, and the hashes with no bytes.
   */
  problems: Problem[]
  /**
   * The files of the hidden store that do not agree with their name.
   */
  warnings: Problem[]
}

const STATE_FILE = 'state.json'
const MAP_FILE = 'asset-files.json'

/**
 * A `bytes` value, or an item image, of a component of an entity or an asset.
 */
type Value = ModelHash

const isValueOf = (value: Value, entry: AssetFileEntry) =>
  value.list === 'assets' &&
  value.ownerId === entry.asset &&
  value.componentId === entry.component &&
  value.fieldId === entry.field

/**
 * Bytes that a file holds.
 */
interface Source {
  data: Uint8Array
  extension: string
}

interface MissingFile {
  entry: AssetFileEntry
  value: Value
  /**
   * The place of the entry in the list of the file.
   */
  index: number
}

/**
 * Finds the entry of each hash of the first model that has bytes, and the asset file of each asset value (D9, steps 1
 * to 4). Writes no file.
 */
export const readModelBytes = async (folder: string, model: Model): Promise<ModelBytes> => {
  const warnings: Problem[] = []
  const problems: Problem[] = []
  const hiddenStore = createByteStore({
    folder,
    onWarning: (problem) => {
      warnings.push(problem)
    },
  })
  const assetsFolder = path.join(folder, ASSETS_FOLDER)
  const values = modelHashes(model)
  const assets = values.filter((value) => value.list === 'assets' && value.item === undefined)

  const cache = new Map<string, { data: Uint8Array; hash: string } | undefined>()
  const readAsset = async (file: string) => {
    if (!cache.has(file)) {
      const data = await readFile(path.join(folder, file)).then(
        (content) => new Uint8Array(content),
        () => undefined,
      )
      cache.set(file, data === undefined ? undefined : { data, hash: contentHash(data) })
    }
    return cache.get(file)
  }

  const assetNames = await readdir(assetsFolder).catch(() => [] as string[])

  // Step 1: the map and the file of each entry.
  const mapText = await readFile(path.join(folder, MAP_FILE), 'utf8').catch(() => undefined)
  let map: AssetFileEntry[] = []
  let rawList: Partial<AssetFileEntry>[] = []
  if (mapText !== undefined) {
    const parsed = parseAssetFileMap(mapText, assetValues(model), (refused) => {
      warnings.push({
        severity: 'warning',
        message: `the path "${refused}" is not a path "assets/<name>", so its entry is ignored`,
        path: [],
        source: MAP_FILE,
      })
    })
    if (parsed === undefined) {
      warnings.push({
        severity: 'warning',
        message: 'the map of the asset files is not valid, so it is ignored',
        path: [],
        source: MAP_FILE,
      })
    } else {
      map = parsed
      rawList = (JSON.parse(mapText) as { files: Partial<AssetFileEntry>[] }).files
    }
  }

  const files = new Map<string, string>()
  const sources = new Map<string, Source>()
  const edits: AssetFileEdit[] = []
  const missing: MissingFile[] = []
  const withEntry = new Set<Value>()
  const holds = new Map<Value, string>()
  // The values of an asset file that changed: a hash with no bytes gives no problem.
  const exempt = new Set<Value>()

  const claim = (file: string, hash: string, data: Uint8Array) => {
    files.set(file, hash)
    if (!sources.has(hash)) {
      sources.set(hash, { data, extension: path.extname(file) })
    }
  }

  // The entries in the order of the values of the model.
  const paired: { entry: AssetFileEntry; value: Value }[] = []
  const matched = new Set<Value>()
  for (const entry of map) {
    const value = assets.find((candidate) => isValueOf(candidate, entry) && !matched.has(candidate))
    if (value !== undefined) {
      matched.add(value)
      paired.push({ entry, value })
    }
  }
  paired.sort((left, right) => assets.indexOf(left.value) - assets.indexOf(right.value))
  const entryOf = new Map<Value, AssetFileEntry>()
  for (const { entry, value } of paired) {
    // A path that an earlier value holds is no entry of this value.
    if (files.has(entry.path)) {
      continue
    }
    withEntry.add(value)
    entryOf.set(value, entry)
    const file = await readAsset(entry.path)
    if (file === undefined) {
      const index = rawList.findIndex(
        (raw) =>
          raw.path === entry.path &&
          raw.asset === entry.asset &&
          raw.component === entry.component &&
          raw.field === entry.field,
      )
      missing.push({ entry, value, index })
    } else if (file.hash === value.hash) {
      claim(entry.path, value.hash, file.data)
      holds.set(value, entry.path)
    } else {
      holds.set(value, entry.path)
      edits.push({ path: entry.path, hash: file.hash })
      files.set(entry.path, value.hash)
      exempt.add(value)
    }
  }

  // Step 2: the search by hash, for a value with no entry and for the file of a missing entry.
  const entryPaths = new Set(map.map((entry) => entry.path))
  let searched: Map<string, string[]> | undefined
  const search = async () => {
    if (searched === undefined) {
      searched = new Map()
      const names = assetNames.filter((name) => !name.startsWith('.')).sort()
      for (const name of names) {
        const file = `${ASSETS_FOLDER}/${name}`
        const read = entryPaths.has(file) ? undefined : await readAsset(file)
        if (read !== undefined) {
          searched.set(read.hash, [...(searched.get(read.hash) ?? []), file])
        }
      }
    }
    return searched
  }
  /**
   * Claims the first file of a hash that no value claimed, and returns its path.
   */
  const findFile = async (hash: string) => {
    const file = (await search()).get(hash)?.find((candidate) => !files.has(candidate))
    const read = file === undefined ? undefined : await readAsset(file)
    if (file === undefined || read === undefined) {
      return undefined
    }
    claim(file, hash, read.data)
    return file
  }
  const unresolved: MissingFile[] = []
  for (const item of missing) {
    const moved = await findFile(item.value.hash)
    if (moved === undefined) {
      unresolved.push(item)
    } else {
      map = map.map((entry) => (entry === item.entry ? { ...entry, path: moved } : entry))
      holds.set(item.value, moved)
    }
  }
  for (const value of assets) {
    if (!withEntry.has(value)) {
      const found = await findFile(value.hash)
      if (found !== undefined) {
        holds.set(value, found)
      }
    }
  }

  // Steps 3a and 3: the byte files, then the hidden store, for each other hash.
  const entries: Record<string, ByteEntry> = {}
  const byteFiles = new Map<string, string>()
  const needed = byteFileHashes(model)
  let listed: ReadonlyMap<string, readonly string[]> | undefined
  for (const { hash } of values) {
    if (Object.hasOwn(entries, hash)) {
      continue
    }
    const found = sources.get(hash)
    let data = found?.data
    let extension = found?.extension
    if (data === undefined && needed.has(hash)) {
      listed ??= await listByteFiles(folder)
      const read = await readFirstByteFile(folder, listed.get(hash) ?? [], hash, (problem) => {
        warnings.push(problem)
      })
      if (read !== undefined) {
        byteFiles.set(read.path, hash)
        data = read.data
        extension = path.extname(read.path)
      }
    }
    data ??= await hiddenStore.read(hash)
    if (data !== undefined) {
      entries[hash] = describeBytes(data, { extension })
    }
  }

  // Step 4: the entries, the restores, and the problems.
  const restores: AssetFileEntry[] = []
  const reported = new Set<Value>()
  for (const { entry, value, index } of unresolved.toSorted((left, right) => left.index - right.index)) {
    if (Object.hasOwn(entries, value.hash)) {
      restores.push(entry)
      holds.set(value, entry.path)
      continue
    }
    reported.add(value)
    problems.push({
      severity: 'error',
      message:
        `The asset file "${entry.path}" of the asset ${entry.asset}, the component ${entry.component}, ` +
        `and the field "${value.fieldLabel}" of "${value.typeLabel}" does not exist, ` +
        `and no file of the hidden store holds bytes with the hash "${value.hash}"`,
      path: ['files', index],
      source: MAP_FILE,
    })
  }
  for (const value of values) {
    if (Object.hasOwn(entries, value.hash) || exempt.has(value) || reported.has(value)) {
      continue
    }
    if (value.item !== undefined) {
      warnings.push({
        severity: 'warning',
        message:
          `${value.list === 'entities' ? 'Entity' : 'Asset'} ${value.ownerId} has the image "${value.hash}" ` +
          `at the index ${value.item} in the component ${value.componentId} for the field "${value.fieldLabel}" ` +
          `of "${value.typeLabel}", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash`,
        path: [
          value.list,
          value.ownerIndex,
          'components',
          value.componentIndex,
          'fields',
          value.fieldId,
          value.item,
          'image',
        ],
        source: path.resolve(folder, STATE_FILE),
      })
      continue
    }
    problems.push({
      severity: 'error',
      message:
        `${value.list === 'entities' ? 'Entity' : 'Asset'} ${value.ownerId} has the value "${value.hash}" ` +
        `in the component ${value.componentId} for the field "${value.fieldLabel}" of "${value.typeLabel}", ` +
        'and no asset file, no byte file, and no file of the hidden store holds bytes with that hash',
      path: [value.list, value.ownerIndex, 'components', value.componentIndex, 'fields', value.fieldId],
      source: STATE_FILE,
    })
  }

  const existing = new Set(assetNames.map((name) => `${ASSETS_FOLDER}/${name}`))
  const held = assets.flatMap((value) => {
    const file = holds.get(value)
    return file === undefined ?
        []
      : [{ path: file, asset: value.ownerId, component: value.componentId, field: value.fieldId }]
  })
  return { entries, files, existing, byteFiles, map, held, edits, restores, problems, warnings }
}
