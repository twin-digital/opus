import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  isBytesHash,
  newPropMap,
  PRODUCT_ASSET_FILES_ID,
  TASKS_ID,
  type AssetFilesPart,
  type ByteEntry,
  type FieldValue,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import { PIPELINE_FIELDS } from './ids.js'
import { componentsOf, pipelineOf, readPipeline, RESTORE_OPEN, type PipelineState } from './read.js'
import type { HubReader } from './reconciler.js'
import { snapshotOf, type PipelineSnapshot, type StageSnapshot } from './snapshot.js'
import type { StageType } from './stage-types.js'

/**
 * The most states that the history keeps for one asset.
 */
export const HISTORY_LIMIT = 50

/**
 * The form of `.wishem/pipeline-history.json`.
 */
export interface PipelineHistoryFile {
  readonly version: 1
  /**
   * Key: the ID of the product asset. Newest first, at most 50.
   */
  readonly assets: Readonly<Record<Id, readonly PipelineSnapshot[]>>
}

export interface ListedState extends PipelineSnapshot {
  readonly current: boolean
  readonly entry?: ByteEntry
  readonly missing?: true
  /**
   * What differs from the state before it, for example `Flip turned off` or `prompt of Generate`.
   */
  readonly changes: readonly string[]
}

export interface PipelineHistory {
  list(asset: Id): readonly PipelineSnapshot[]
  listStates(asset: Id): Promise<readonly ListedState[]>
  /**
   * Each hash that a state of the asset names.
   */
  hashes(asset: Id): ReadonlySet<string>
  idle(): Promise<void>
  close(): void
}

export interface PipelineHistoryOptions {
  readonly reader: HubReader
  /**
   * The workbench model folder.
   */
  readonly folder: string
  readonly stageTypes: () => readonly StageType[]
  readonly ensure: (hash: string) => Promise<ByteEntry | undefined>
  readonly now?: () => Date
  readonly log: (line: string) => void
}

const UPDATE_ID = 'update'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSnapshot = (value: unknown): value is PipelineSnapshot =>
  isRecord(value) &&
  typeof value.key === 'string' &&
  typeof value.at === 'string' &&
  (value.active === undefined || typeof value.active === 'string') &&
  isRecord(value.size) &&
  typeof value.entity === 'string' &&
  isRecord(value.pipeline) &&
  typeof value.pipeline.component === 'string' &&
  isRecord(value.pipeline.fields) &&
  Array.isArray(value.stages) &&
  value.stages.every(
    (stage) =>
      isRecord(stage) &&
      typeof stage.component === 'string' &&
      typeof stage.type === 'string' &&
      typeof stage.enabled === 'boolean' &&
      isRecord(stage.fields),
  )

const isHistoryFile = (value: unknown): value is PipelineHistoryFile =>
  isRecord(value) &&
  value.version === 1 &&
  isRecord(value.assets) &&
  Object.values(value.assets).every((list) => Array.isArray(list) && list.every(isSnapshot))

/**
 * The fields of a snapshot that a person did not set: the results of a run, and the fields that other text gives.
 */
const NOT_A_CHANGE: readonly string[] = ['output', 'made', 'taken', 'problem', 'pushed', 'stages']

/**
 * The size of the pipeline component shows as `Size changed`.
 */
const SIZE_OF_PIPELINE: readonly string[] = ['width', 'height']

const textOf = (value: FieldValue | undefined): string => (typeof value === 'string' ? value : '')

/**
 * What differs between a state and the state before it, as short texts.
 */
const changesOf = (state: PipelineState, now: PipelineSnapshot, before: PipelineSnapshot | undefined): string[] => {
  if (before === undefined) {
    return []
  }
  const changes: string[] = []
  const definitionOf = (type: Id) => state.workbench.definitions.find(({ id }) => id === type)
  const labelOf = (type: Id, field: Id): string =>
    definitionOf(type)?.fields.find(({ id }) => id === field)?.label ?? field
  const nameOf = ({ type, fields }: StageSnapshot): string => {
    const definition = definitionOf(type)
    const named = definition === undefined ? '' : textOf(fields[newPropMap(definition).props.name])
    return named === '' ? (definition?.label ?? type) : named
  }

  if (now.active !== before.active) {
    changes.push('Picture changed')
  }
  if (now.size.width !== before.size.width || now.size.height !== before.size.height) {
    changes.push('Size changed')
  }
  const names = now.stages.map(({ component }) => component)
  const earlier = before.stages.map(({ component }) => component)
  const kept = names.filter((component) => earlier.includes(component))
  if (kept.join() !== earlier.filter((component) => names.includes(component)).join()) {
    changes.push('Stage order changed')
  }
  for (const stage of now.stages.filter(({ component }) => !earlier.includes(component))) {
    changes.push(`${nameOf(stage)} added`)
  }
  for (const stage of before.stages.filter(({ component }) => !names.includes(component))) {
    changes.push(`${nameOf(stage)} removed`)
  }
  const compare = (
    type: Id,
    name: string,
    newer: Readonly<Record<Id, FieldValue>>,
    older: Readonly<Record<Id, FieldValue>>,
    leftOut: readonly string[] = NOT_A_CHANGE,
  ) => {
    const definition = state.workbench.definitions.find(({ id }) => id === type)
    const skipped = new Set(
      definition === undefined ? [] : leftOut.flatMap((field) => newPropMap(definition).props[field] ?? []),
    )
    const nameField = definition === undefined ? undefined : newPropMap(definition).props.name
    for (const field of new Set([...Object.keys(newer), ...Object.keys(older)])) {
      if (!skipped.has(field) && field !== nameField && JSON.stringify(newer[field]) !== JSON.stringify(older[field])) {
        changes.push(`${labelOf(type, field)} of ${name}`)
      }
    }
  }
  const pipelineType = componentsOf(state.workbench).get(now.pipeline.component)?.type
  if (pipelineType !== undefined) {
    compare(
      pipelineType,
      nameOf({ component: now.pipeline.component, type: pipelineType, enabled: true, fields: now.pipeline.fields }),
      now.pipeline.fields,
      before.pipeline.fields,
      [...NOT_A_CHANGE, ...SIZE_OF_PIPELINE],
    )
  }
  for (const stage of now.stages) {
    const other = before.stages.find(({ component }) => component === stage.component)
    if (other === undefined) {
      continue
    }
    const name = nameOf(stage)
    if (stage.enabled !== other.enabled) {
      changes.push(`${name} turned ${stage.enabled ? 'on' : 'off'}`)
    }
    compare(stage.type, name, stage.fields, other.fields)
  }
  return changes
}

/**
 * Every hash that a value holds, also inside lists and objects.
 */
const hashesIn = (value: unknown, found: Set<string>): void => {
  if (isBytesHash(value)) {
    found.add(value)
  } else if (Array.isArray(value)) {
    value.forEach((held) => {
      hashesIn(held, found)
    })
  } else if (isRecord(value)) {
    Object.values(value).forEach((held) => {
      hashesIn(held, found)
    })
  }
}

const hashesOf = (snapshot: PipelineSnapshot): Set<string> => {
  const found = new Set<string>()
  hashesIn([snapshot.active, snapshot.pipeline.fields, snapshot.stages.map(({ fields }) => fields)], found)
  return found
}

/**
 * Keeps the earlier states of each image asset of the product in `.wishem/pipeline-history.json` of the folder. It
 * records a state after an applied input when the pipeline of the asset is settled and its key is not the key of the
 * newest state, and at the attach in the same way. Attach it one time to a hub.
 *
 * `idle()` resolves when no check and no write is open. `close()` stops the checks.
 */
export const attachPipelineHistory = (options: PipelineHistoryOptions): PipelineHistory => {
  const { reader, folder, stageTypes, ensure, log } = options
  const now = options.now ?? (() => new Date())
  const file = join(folder, '.wishem', 'pipeline-history.json')
  let lists = new Map<Id, readonly PipelineSnapshot[]>()
  let closed = false
  let dirty = false
  let running: Promise<void> | undefined
  let loaded = false
  let writes: Promise<void> = Promise.resolve()

  const state = (): PipelineState => {
    const joined = reader.read()
    return {
      product: joined.product as Model,
      workbench: joined.store as Model,
      tasks: joined[TASKS_ID],
      digest: (joined[UPDATE_ID] as { readonly digest: string } | undefined)?.digest ?? '',
      files: (joined[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined) ?? {},
      stageTypes: stageTypes(),
    }
  }

  const load = async () => {
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) {
        log(`wishem: the pipeline history file could not be read: ${(error as Error).message}`)
      }
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = undefined
    }
    if (isHistoryFile(parsed)) {
      lists = new Map(Object.entries(parsed.assets))
    } else {
      log('wishem: the pipeline history file is not correct. It starts again with the current states.')
    }
  }

  const write = () => {
    const content: PipelineHistoryFile = { version: 1, assets: Object.fromEntries(lists) }
    const text = `${JSON.stringify(content, null, 2)}\n`
    writes = writes.then(async () => {
      try {
        await mkdir(join(folder, '.wishem'), { recursive: true })
        const temporary = `${file}.${process.pid}.tmp`
        await writeFile(temporary, text)
        await rename(temporary, file)
      } catch (error) {
        log(`wishem: the pipeline history was not written: ${error instanceof Error ? error.message : String(error)}`)
      }
    })
  }

  const check = () => {
    const current = state()
    let changed = false
    for (const { id } of current.product.assets) {
      const view = readPipeline(current, id)
      const pushed = pipelineOf(current.product, current.workbench, id)?.component.fields[PIPELINE_FIELDS.pushed]
      const settled =
        view?.settled === true &&
        !view.problems.includes(RESTORE_OPEN) &&
        (typeof pushed !== 'string' || view.active === pushed)
      const snapshot = settled ? snapshotOf(current, id) : undefined
      const list = lists.get(id) ?? []
      if (snapshot === undefined || list.at(0)?.key === snapshot.key) {
        continue
      }
      const recorded = { ...snapshot, at: now().toISOString() }
      lists.set(id, [recorded, ...list.filter(({ key }) => key !== snapshot.key)].slice(0, HISTORY_LIMIT))
      changed = true
    }
    if (changed) {
      write()
    }
  }

  const loop = async () => {
    // The hub can be in the middle of an apply: the check starts after it.
    await Promise.resolve()
    if (!loaded) {
      loaded = true
      await load()
    }
    while (dirty && !closed) {
      dirty = false
      try {
        check()
      } catch (error) {
        log(
          `wishem: the check of the pipeline history failed: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    running = undefined
  }

  const schedule = () => {
    dirty = true
    running ??= loop()
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type !== 'stopping') {
      schedule()
    }
  })
  schedule()

  const idle = async () => {
    do {
      await running
      await writes
    } while (running !== undefined)
  }

  return {
    list: (asset) => lists.get(asset) ?? [],
    hashes: (asset) => new Set((lists.get(asset) ?? []).flatMap((snapshot) => [...hashesOf(snapshot)])),
    listStates: async (asset) => {
      const list = lists.get(asset) ?? []
      const current = state()
      const key = snapshotOf(current, asset)?.key
      return Promise.all(
        list.map(async (snapshot, index): Promise<ListedState> => {
          const entry = snapshot.active === undefined ? undefined : await ensure(snapshot.active)
          return {
            ...snapshot,
            current: snapshot.key === key,
            ...(entry === undefined ? {} : { entry }),
            ...(entry === undefined && snapshot.active !== undefined ? { missing: true as const } : {}),
            changes: changesOf(current, snapshot, list.at(index + 1)),
          }
        }),
      )
    },
    idle,
    close: () => {
      closed = true
      unsubscribe()
    },
  }
}
