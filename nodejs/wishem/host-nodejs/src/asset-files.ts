import { isAssetFilePath } from '@thrashplay/wishem-core'
import type { AssetFilesPart, Id, Model } from '@thrashplay/wishem-core'
import type { AssetFileEntry, ModelBytes } from './model-bytes.js'

/**
 * A `bytes` value of a component of an asset.
 */
export interface AssetValue {
  /**
   * Identifies the value: the asset, the component, and the field.
   */
  key: string
  hash: string
  asset: Id
  component: Id
  field: Id
  /**
   * The label of the component type.
   */
  typeLabel: string
}

export const ASSETS_FOLDER = 'assets'

/**
 * The media type of a hash with no entry.
 */
export const OCTET_STREAM = 'application/octet-stream'

const EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/
const MAX_NAME = 64

export const extensionOf = (mediaType: string) => EXTENSIONS[mediaType] ?? '.bin'

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_NAME)
    .replace(/-+$/, '')

const valueKey = (asset: string, component: string, field: string) => `${asset}|${component}|${field}`

const stemOf = (assetPath: string) => {
  const name = assetPath.slice(ASSETS_FOLDER.length + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

export interface AssetFileNameOptions {
  /**
   * The name that `put` gave for the hash.
   */
  name?: string
  componentTypeLabel: string
  assetId: string
  mediaType: string
  /**
   * The paths that a different hash or an existing file holds, for example `assets/iron-ring.png`.
   */
  taken: ReadonlySet<string>
}

/**
 * The path of a new asset file, for example `assets/iron-ring.png`.
 */
export const assetFileName = ({
  name,
  componentTypeLabel,
  assetId,
  mediaType,
  taken,
}: AssetFileNameOptions): string => {
  let stem = name === undefined ? '' : slug(name)
  if (stem === '') {
    const digits = (assetId.includes('_') ? assetId.slice(assetId.indexOf('_') + 1) : assetId).slice(0, 8).toLowerCase()
    stem = slug(`${slug(componentTypeLabel) || 'asset'}-${digits}`)
  }
  if (RESERVED.test(stem)) {
    stem = `${stem}-asset`
  }
  return uniquePath(stem, extensionOf(mediaType), taken)
}

const uniquePath = (stem: string, extension: string, taken: ReadonlySet<string>) => {
  let candidate = `${ASSETS_FOLDER}/${stem}${extension}`
  for (let count = 2; taken.has(candidate); count += 1) {
    candidate = `${ASSETS_FOLDER}/${stem}-${count}${extension}`
  }
  return candidate
}

/**
 * The `bytes` values of the components of the assets of a model, in the order of the model.
 */
export const assetValues = (model: Model): AssetValue[] => {
  const values: AssetValue[] = []
  for (const asset of model.assets) {
    for (const component of asset.components) {
      const type = model.definitions.find((definition) => definition.id === component.type)
      for (const field of type?.fields ?? []) {
        const hash = component.fields[field.id]
        if (field.type === 'bytes' && typeof hash === 'string') {
          values.push({
            key: valueKey(asset.id, component.id, field.id),
            hash,
            asset: asset.id,
            component: component.id,
            field: field.id,
            typeLabel: type?.label ?? '',
          })
        }
      }
    }
  }
  return values
}

/**
 * The text of `asset-files.json`.
 */
export const toAssetFileMap = (entries: readonly AssetFileEntry[]): string =>
  `${JSON.stringify({ files: entries.map(({ path, asset, component, field }) => ({ path, asset, component, field })) }, null, 2)}\n`

const isString = (value: unknown): value is string => typeof value === 'string'

/**
 * The entries of a map that name a `bytes` value of `values`. Leaves out an entry with a path that is not
 * `assets/<name>` and calls `onRefused` with its path. Gives `undefined` when the text is not a map.
 */
export const parseAssetFileMap = (
  text: string,
  values: readonly AssetValue[],
  onRefused?: (path: string) => void,
): AssetFileEntry[] | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  const list = typeof parsed === 'object' && parsed !== null ? (parsed as { files?: unknown }).files : undefined
  if (!Array.isArray(list)) {
    return undefined
  }
  const known = new Set(values.map((item) => item.key))
  const entries: AssetFileEntry[] = []
  for (const item of list as unknown[]) {
    const { path, asset, component, field } = (typeof item === 'object' && item !== null ? item : {}) as Record<
      string,
      unknown
    >
    if (!isString(path) || !isString(asset) || !isString(component) || !isString(field)) {
      return undefined
    }
    if (!isAssetFilePath(path)) {
      onRefused?.(path)
      continue
    }
    if (known.has(valueKey(asset, component, field))) {
      entries.push({ path, asset, component, field })
    }
  }
  return entries
}

export interface AssetPlan {
  /**
   * The map entries in the order of the values.
   */
  entries: AssetFileEntry[]
  /**
   * The text of the map.
   */
  text: string
  /**
   * The asset files to write: the hash differs from the file table, or the file does not exist.
   */
  writes: { path: string; hash: string }[]
  /**
   * The paths of the file table that no value uses.
   */
  removes: string[]
  /**
   * The path of each value, keyed by the value key `<asset>|<component>|<field>`.
   */
  paths: ReadonlyMap<string, string>
}

export interface PlanOptions {
  values: readonly AssetValue[]
  /**
   * The paths of the files that exist in `assets/`, for example `assets/iron-ring.png`.
   */
  existing: ReadonlySet<string>
  mediaTypeOf: (hash: string) => string
}

export interface FileTable {
  /**
   * The hash of each path that was last read from or written to it.
   */
  readonly files: Map<string, string>
  /**
   * Keeps the name that `put` gave for a hash.
   */
  setName(hash: string, name: string): void
  /**
   * The path of the asset file of a value, or `undefined` when the value has none.
   */
  pathOf(asset: string, component: string, field: string): string | undefined
  plan(options: PlanOptions): AssetPlan
  /**
   * Keeps the path of each value for the next plan.
   */
  commit(plan: AssetPlan): void
}

export interface FileTableStart {
  files?: ReadonlyMap<string, string>
  map?: readonly AssetFileEntry[]
  restores?: readonly AssetFileEntry[]
  /**
   * The file that each value holds at the start. `pathOf` gives these paths until the first commit.
   */
  held?: readonly AssetFileEntry[]
}

/**
 * The file table and the names of the asset files of one model folder (D6).
 */
export const createFileTable = (start: FileTableStart = {}): FileTable => {
  const files = new Map(start.files ?? [])
  const names = new Map<string, string>()
  const lastPaths = new Map<string, string>()
  const valuePaths = new Map<string, string>()
  for (const item of [...(start.map ?? []), ...(start.restores ?? [])]) {
    valuePaths.set(valueKey(item.asset, item.component, item.field), item.path)
  }
  const heldPaths = new Map(
    (start.held ?? []).map((item) => [valueKey(item.asset, item.component, item.field), item.path]),
  )

  const plan = ({ values, existing, mediaTypeOf }: PlanOptions): AssetPlan => {
    const assigned = new Map<string, string>()
    const used = new Set<string>()
    const oldPaths = new Set(valuePaths.values())
    const taken = () => new Set([...files.keys(), ...existing, ...used, ...oldPaths])
    const claim = (item: AssetValue, path: string) => {
      assigned.set(item.key, path)
      used.add(path)
    }

    const later: AssetValue[] = []
    for (const item of values) {
      const previous = valuePaths.get(item.key)
      if (previous === undefined || used.has(previous) || (existing.has(previous) && !files.has(previous))) {
        later.push(item)
        continue
      }
      const stem = stemOf(previous)
      const mediaType = mediaTypeOf(item.hash)
      const extension = extensionOf(mediaType)
      // A file of the same hash with no known media type keeps its extension.
      const unknown = mediaType === OCTET_STREAM && files.get(previous) === item.hash
      const same = unknown ? previous : `${ASSETS_FOLDER}/${stem}${extension}`
      if (same === previous) {
        claim(item, previous)
      } else if (!taken().has(same)) {
        claim(item, same)
      } else {
        claim(item, uniquePath(stem, extension, taken()))
      }
    }

    for (const item of later) {
      const last = lastPaths.get(item.key)
      if (last !== undefined && !used.has(last) && !files.has(last) && !existing.has(last)) {
        claim(item, last)
        continue
      }
      const filed = [...files].find(([path, known]) => known === item.hash && !used.has(path))
      if (filed !== undefined) {
        claim(item, filed[0])
        continue
      }
      const previous = valuePaths.get(item.key)
      claim(
        item,
        assetFileName({
          name: names.get(item.hash) ?? (previous === undefined ? undefined : stemOf(previous)),
          componentTypeLabel: item.typeLabel,
          assetId: item.asset,
          mediaType: mediaTypeOf(item.hash),
          taken: taken(),
        }),
      )
    }

    const entries = values.map(({ asset, component, field, key }) => ({
      path: assigned.get(key) as string,
      asset,
      component,
      field,
    }))
    const writes = values.flatMap(({ key, hash }) => {
      const path = assigned.get(key) as string
      return files.get(path) === hash && existing.has(path) ? [] : [{ path, hash }]
    })
    const removes = [...files.keys()].filter((path) => !used.has(path))
    return { entries, text: toAssetFileMap(entries), writes, removes, paths: assigned }
  }

  return {
    files,
    setName: (hash, name) => {
      names.set(hash, name)
    },
    pathOf: (asset, component, field) => heldPaths.get(valueKey(asset, component, field)),
    plan,
    commit: (result) => {
      for (const [key, path] of result.paths) {
        lastPaths.set(key, path)
      }
      valuePaths.clear()
      heldPaths.clear()
      for (const item of result.entries) {
        const key = valueKey(item.asset, item.component, item.field)
        valuePaths.set(key, item.path)
        heldPaths.set(key, item.path)
      }
    },
  }
}

/**
 * The paths of each asset of the entries, each path one time, in the order of the entries. Leaves out a path that is not
 * `assets/<name>`.
 */
export const groupPaths = (entries: readonly AssetFileEntry[]): AssetFilesPart => {
  const groups = new Map<Id, Set<string>>()
  for (const { asset, path } of entries) {
    if (isAssetFilePath(path)) {
      groups.set(asset, (groups.get(asset) ?? new Set()).add(path))
    }
  }
  return Object.fromEntries([...groups].map(([asset, paths]) => [asset, [...paths]]))
}

/**
 * The paths of the asset files of the first model. Writes no file.
 */
export const firstAssetPaths = (model: Model, bytes: ModelBytes): AssetFilesPart => {
  const { files, existing, map, restores, entries } = bytes
  const plan = createFileTable({ files, map, restores }).plan({
    values: assetValues(model),
    existing,
    mediaTypeOf: (hash) => (Object.hasOwn(entries, hash) ? entries[hash].mediaType : OCTET_STREAM),
  })
  return groupPaths(plan.entries)
}
