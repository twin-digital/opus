import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isBytesHash } from '@thrashplay/wishem-core'
import type { ByteEntry, Model } from '@thrashplay/wishem-core'
import type { Hub } from '@thrashplay/wishem-hub'
import { assetValues } from './asset-files.js'

const HISTORY_FILE = '.wishem/picture-history.json'
const LIMIT = 50

/**
 * One version of a `bytes` value of an asset.
 */
export interface PictureVersion {
  hash: string
  /**
   * The ISO 8601 time of the last change to this hash.
   */
  at: string
  /**
   * Whether the value has this hash now.
   */
  current: boolean
  /**
   * The byte index entry. Absent with `missing`.
   */
  entry?: ByteEntry
  /**
   * The version has no byte index entry: the hidden store has no bytes, or the hub refused the entry.
   */
  missing?: true
}

interface HistoryEntry {
  hash: string
  at: string
}

/**
 * The form of `.wishem/picture-history.json`.
 */
export interface PictureHistoryFile {
  version: 1
  /**
   * The key is `<asset>/<component>/<field>`. Each list has the newest entry first and at most 50 entries.
   */
  values: Record<string, HistoryEntry[]>
}

export interface PictureHistoryOptions {
  hub: Hub
  storeId: string
  /**
   * The model folder.
   */
  folder: string
  /**
   * For tests. Default `() => new Date()`.
   */
  now?: () => Date
  log: (line: string) => void
}

export interface PictureHistory {
  list(asset: string, component: string, field: string): readonly HistoryEntry[]
  /**
   * Resolves when each pending write ended.
   */
  idle(): Promise<void>
  /**
   * Stops the record of changes, and waits for each pending write.
   */
  close(): Promise<void>
}

const keyOf = (asset: string, component: string, field: string) => `${asset}/${component}/${field}`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The lists of the text of a history file, or `undefined` when the text does not have the form.
 */
const parseLists = (text: string): Map<string, HistoryEntry[]> | undefined => {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isRecord(data) || data.version !== 1 || !isRecord(data.values)) {
    return undefined
  }
  const lists = new Map<string, HistoryEntry[]>()
  for (const [key, list] of Object.entries(data.values)) {
    if (!Array.isArray(list) || !list.every((entry) => isRecord(entry) && typeof entry.at === 'string')) {
      return undefined
    }
    const entries = (list as { hash?: unknown; at: string }[]).flatMap(({ hash, at }) =>
      typeof hash === 'string' && isBytesHash(hash) ? [{ hash, at }] : [],
    )
    lists.set(key, entries.slice(0, LIMIT))
  }
  return lists
}

const readLists = (file: string, log: (line: string) => void): Map<string, HistoryEntry[]> => {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      log(`wishem: cannot read ${HISTORY_FILE}: ${message}`)
    }
    return new Map()
  }
  const lists = parseLists(text)
  if (lists === undefined) {
    log(`wishem: ${HISTORY_FILE} is not a picture history, so a new history starts`)
  }
  return lists ?? new Map<string, HistoryEntry[]>()
}

/**
 * The hash of each `bytes` value of an asset, by its key.
 */
const hashesOf = (model: Model) =>
  new Map(
    assetValues(model).flatMap(({ asset, component, field, hash }) =>
      isBytesHash(hash) ? [[keyOf(asset, component, field), hash] as const] : [],
    ),
  )

/**
 * Records each hash that a `bytes` value of an asset of the store gets, in `.wishem/picture-history.json`.
 */
export const attachPictureHistory = (options: PictureHistoryOptions): PictureHistory => {
  const { hub, storeId, folder, log, now = () => new Date() } = options
  const file = path.join(folder, HISTORY_FILE)
  const port = hub.attach({ id: `${storeId}-picture-history`, kind: 'output' })
  const lists = readLists(file, log)
  let queue: Promise<void> = Promise.resolve()

  const write = async () => {
    const data: PictureHistoryFile = { version: 1, values: Object.fromEntries(lists) }
    const temporary = `${file}.${randomBytes(4).toString('hex')}.tmp`
    try {
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`)
      await rename(temporary, file)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      log(`wishem: cannot write ${HISTORY_FILE}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const record = (changed: readonly (readonly [string, string])[]) => {
    if (changed.length === 0) {
      return
    }
    const at = now().toISOString()
    for (const [key, hash] of changed) {
      const rest = (lists.get(key) ?? []).filter((entry) => entry.hash !== hash)
      lists.set(key, [{ hash, at }, ...rest].slice(0, LIMIT))
    }
    queue = queue.then(write)
  }

  let model = hub.read()[storeId] as Model
  let seen = hashesOf(model)
  record([...seen].filter(([key, hash]) => lists.get(key)?.some((entry) => entry.hash === hash) !== true))

  port.subscribe((event) => {
    const next = hub.read()[storeId] as Model
    if (event.type !== 'applied' || next === model) {
      return
    }
    const hashes = hashesOf(next)
    record([...hashes].filter(([key, hash]) => seen.get(key) !== hash))
    model = next
    seen = hashes
  })

  const idle = async () => {
    let last: Promise<void>
    do {
      last = queue
      await last
    } while (last !== queue)
  }

  return {
    list: (asset, component, field) => lists.get(keyOf(asset, component, field)) ?? [],
    idle,
    close: () => {
      port.close()
      return idle()
    },
  }
}
