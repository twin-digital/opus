import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { lstat, mkdir, readdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import {
  assetFilesInputs,
  byteIndexInputs,
  isEqual,
  modelHashes,
  storeInputs,
  validateModel,
} from '@thrashplay/wishem-core'
import type { Asset, ByteIndexPart, Entity, Model, Problem, ProductProblem } from '@thrashplay/wishem-core'
import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port } from '@thrashplay/wishem-hub'
import { ASSETS_FOLDER, assetValues, createFileTable, groupPaths, OCTET_STREAM } from './asset-files.js'
import {
  BYTE_FILES_FOLDER,
  byteFileHash,
  byteFileHashes,
  byteFileName,
  groupByteFiles,
  readByteFile,
  readByteFolder,
  readFirstByteFile,
  writeByteFile,
} from './byte-files.js'
import type { AssetPlan, AssetValue } from './asset-files.js'
import { createByteStore } from './byte-store.js'
import type { PutBytesOptions, PutBytesResult, StoredBytes } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import { describeCounts, formatProblem } from './format.js'
import { attachPictureHistory } from './picture-history.js'
import type { PictureVersion } from './picture-history.js'
import type { ModelBytes } from './model-bytes.js'
import { modelProblemRows, problemFile } from './model-problems.js'
import { locateProblems, readModelFolder, toAbsoluteSources, withSource } from './read-model-folder.js'
import { copyMoved, hasHardLinks, keepMoved, makeReplacedFolder, prepareChange } from './replace-file.js'
import type { CommitStep, OnCommitStep } from './replace-file.js'

export const FILES_ID = 'files'
export const FILES_WRITER_ID = 'files-writer'

const DEFAULT_STORE_ID = 'store'
const STATE_FILE = 'state.json'
const ASSET_MAP_FILE = 'asset-files.json'
const DEFINITIONS_FOLDER = 'definitions'
const SETTLE_MS = 50
const HIDDEN_FOLDER = '.wishem'
// The prefix of the files that the probe for hard links makes.
const HIDDEN_PROBE = `${HIDDEN_FOLDER}.`
const ASSET_MAP_TEMPORARY = `.${ASSET_MAP_FILE}.`
const BYTE_FILES_ATTRIBUTES = '.gitattributes'
const BYTE_FILES_ATTRIBUTES_TEXT = '* -text\n'

/**
 * The plan of the byte files for one run of the write job.
 */
interface BytePlan {
  /**
   * The files to write: the hash and the path.
   */
  writes: { hash: string; path: string }[]
  /**
   * The files of a hash that no value needs.
   */
  removes: string[]
  /**
   * The temporary files of a stopped write, for the first job of a session.
   */
  temporaries: string[]
  /**
   * Whether `bytes/.gitattributes` is to be written.
   */
  attributes: boolean
}

export interface ModelFolderStorageOptions {
  folder: string
  hub: Hub
  /**
   * The model of the first read. It is the first value of the last sync.
   */
  first: Model
  log: (line: string) => void
  onWatchError?: (error: Error) => void
  /**
   * The ID of the store that this storage subsystem keeps. Default `store`.
   */
  storeId?: string
  /**
   * Default `{ input: 'files', output: 'files-writer' }`.
   */
  subsystemIds?: { input: string; output: string }
  /**
   * When `true`, the source of each problem is the absolute path of its file. Default `false`.
   */
  absoluteSources?: boolean
  /**
   * The models that a `component` value can name besides the model of the folder. Each read calls it. Default: none.
   */
  targets?: () => readonly Model[]
  /**
   * The ID of the byte index of the store. With it, the storage subsystem keeps the bytes of the assets.
   */
  byteIndex?: string
  /**
   * The result of the read of the asset files for `first`. Necessary with `byteIndex`.
   */
  firstBytes?: ModelBytes
  /**
   * The ID of the part of the asset files of the store. After each write job, the part gets the paths of the map.
   * It has no effect with no `byteIndex`.
   */
  assetFilesPart?: string
  /**
   * For tests: called when each run of the write job ends.
   */
  onAssetWrite?: (write: AssetWrite) => void
  /**
   * For tests: called when each scan of the asset files ends.
   */
  onAssetScan?: (scan: AssetScan) => void
  /**
   * For tests: called each time the queue of reads and writes becomes empty.
   */
  onIdle?: () => void
  /**
   * For tests: awaited after a write of a model file or an asset file is prepared and before it is committed. `paths`
   * are relative to the model folder.
   */
  holdWrite?: (paths: readonly string[], change: 'write' | 'remove') => Promise<void>
  /**
   * For tests: a synchronous call between two steps of a commit.
   */
  onCommitStep?: OnCommitStep
  /**
   * Each change of the problems of the model files, as rows of the source `model`. It gets the full list after each
   * read that ends, and only when the list differs from the last call.
   */
  onProblems?: (problems: readonly ProductProblem[]) => void
}

/**
 * An asset file with new bytes and the values that hold its old hash.
 */
interface AssetSave {
  file: string
  data: Uint8Array
  hash: string
  holders: AssetValue[]
}

export interface AssetScan {
  /**
   * The asset files that the scan read, for example `assets/iron-ring.png`.
   */
  read: string[]
  /**
   * The inputs that the scan sent.
   */
  submitted: Input[]
}

export interface AssetWrite {
  /**
   * The asset files that the job wrote, for example `assets/iron-ring.png`.
   */
  written: string[]
  /**
   * The asset files that the job removed.
   */
  removed: string[]
  /**
   * The byte files that the job wrote, for example `bytes/sha256-….png`.
   */
  bytesWritten: string[]
  /**
   * The byte files that the job removed.
   */
  bytesRemoved: string[]
  /**
   * `true` when a failed write of a definition file stopped the job.
   */
  held: boolean
}

export interface ModelFolderStorage {
  /**
   * Starts the watch and the quiet read.
   */
  watch(): void
  /**
   * Closes the watch, and waits for the running read and write. Gives the same promise on each call.
   * Prints a line when the model folder does not hold the last changes of the store.
   */
  close(): Promise<void>
  /**
   * Present when the options give `byteIndex`.
   */
  readonly bytes?: StoredBytes
}

type Definitions = Model['definitions']
type Definition = Definitions[number]

/**
 * The content of a model folder after a step of a write job.
 */
interface Snapshot {
  definitions: Definitions
  entities: readonly Entity[]
  assets: readonly Asset[]
}

export type { CommitStep }

type Step = { kind: 'definition'; definition: Definition } | { kind: 'state' } | { kind: 'remove'; id: string }

/**
 * The folders that a write job leaves, from the folder before the first step to the folder after the last step.
 */
interface Job {
  known: Snapshot[]
  /**
   * The number of steps that ended.
   */
  done: number
}

const sameDefinition = (a: Definition, b: Definition) =>
  a === b || isEqual({ definitions: [a], entities: [], assets: [] }, { definitions: [b], entities: [], assets: [] })
/**
 * Compares by ID, with no order.
 */
const sameDefinitionList = (a: Definitions, b: Definitions) =>
  a.length === b.length &&
  a.every((definition) => {
    const other = b.find((candidate) => candidate.id === definition.id)
    return other !== undefined && sameDefinition(definition, other)
  })
const sameDefinitions = (a: Model, b: Model) => sameDefinitionList(a.definitions, b.definitions)
const sameEntities = (a: readonly Entity[], b: readonly Entity[]) =>
  isEqual({ definitions: [], entities: [...a], assets: [] }, { definitions: [], entities: [...b], assets: [] })
const sameAssets = (a: readonly Asset[], b: readonly Asset[]) =>
  isEqual({ definitions: [], entities: [], assets: [...a] }, { definitions: [], entities: [], assets: [...b] })
const sameSnapshot = (a: Snapshot, b: Snapshot) =>
  sameDefinitionList(a.definitions, b.definitions) &&
  sameEntities(a.entities, b.entities) &&
  sameAssets(a.assets, b.assets)

const removesField = (before: Definition, after: Definition) =>
  before.fields.some((field) => !after.fields.some((candidate) => candidate.id === field.id))

/**
 * The folder after a step.
 */
const applyStep = (snapshot: Snapshot, step: Step, target: Snapshot): Snapshot => {
  if (step.kind === 'state') {
    return { ...snapshot, entities: target.entities, assets: target.assets }
  }
  if (step.kind === 'remove') {
    return { ...snapshot, definitions: snapshot.definitions.filter((definition) => definition.id !== step.id) }
  }
  const { definition } = step
  const known = snapshot.definitions.some((candidate) => candidate.id === definition.id)
  return {
    ...snapshot,
    definitions:
      known ?
        snapshot.definitions.map((candidate) => (candidate.id === definition.id ? definition : candidate))
      : [...snapshot.definitions, definition],
  }
}

/**
 * Puts first each step after which the folder gives a correct model. Keeps the order for each other step.
 */
const orderSteps = (start: Snapshot, steps: Step[], target: Snapshot): Step[] => {
  const left = [...steps]
  const ordered: Step[] = []
  let current = start
  while (left.length > 0) {
    const found = left.length > 1 ? left.findIndex((step) => validateModel(applyStep(current, step, target)).ok) : 0
    const [step] = left.splice(Math.max(found, 0), 1)
    ordered.push(step)
    current = applyStep(current, step, target)
  }
  return ordered
}

const toJson = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

/**
 * The hashes of each `bytes` value and of each item image of the entities and the assets of a model.
 */
const bytesHashes = (model: Model): string[] => modelHashes(model).map(({ hash }) => hash)

const isTemporary = (name: string) => name.startsWith('.') && name.endsWith('.tmp')

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Attaches an input subsystem and an output subsystem (default `files` and `files-writer`) to the hub.
 */
export const attachModelFolderStorage = (options: ModelFolderStorageOptions): ModelFolderStorage => {
  const { folder, hub, log, storeId = DEFAULT_STORE_ID, absoluteSources = false, byteIndex } = options
  if (byteIndex !== undefined && options.firstBytes === undefined) {
    throw new Error('the option firstBytes is necessary with the option byteIndex')
  }
  const ids = options.subsystemIds ?? { input: FILES_ID, output: FILES_WRITER_ID }
  const inputs = storeInputs(storeId)
  const stateFile = path.join(folder, STATE_FILE)
  const definitionsFolder = path.join(folder, DEFINITIONS_FOLDER)

  const stateName = absoluteSources ? path.resolve(stateFile) : STATE_FILE
  const logProblems = (problems: Problem[]) => {
    ;(absoluteSources ? toAbsoluteSources(problems, folder) : problems).forEach((problem) => {
      log(formatProblem(problem))
    })
  }

  const files: Port = hub.attach({ id: ids.input, kind: 'input' })
  let writer: Port
  try {
    writer = hub.attach({ id: ids.output, kind: 'output' })
  } catch (error) {
    files.close()
    throw error
  }

  const current = () => hub.read()[storeId] as Model

  const history = byteIndex === undefined ? undefined : attachPictureHistory({ hub, storeId, folder, log })

  const assetsFolder = path.join(folder, ASSETS_FOLDER)
  const mapFile = path.join(folder, ASSET_MAP_FILE)
  const hidden =
    byteIndex === undefined ? undefined : (
      createByteStore({
        folder,
        onWarning: (problem) => {
          logProblems([problem])
        },
      })
    )
  const table =
    byteIndex === undefined ? undefined : (
      createFileTable({
        files: options.firstBytes?.files,
        map: options.firstBytes?.map,
        restores: options.firstBytes?.restores,
        held: options.firstBytes?.held,
      })
    )
  // The content of `asset-files.json` that the storage subsystem last read or wrote. `null`: not read yet.
  let mapText: string | undefined | null = null
  // Whether the text of `asset-files.json` came from a read of a file that a person saved.
  let mapHand = false
  // The asset files whose content on the disk came from a save of a person, not from a write.
  const handFiles = new Set<string>()
  // The asset files that got the line for a hash with no bytes.
  const noBytes = new Set<string>()
  // The paths of the byte files whose bytes agree with their hash, by hash.
  const knownGood = new Map<string, Set<string>>()
  for (const [file, hash] of options.firstBytes?.byteFiles ?? []) {
    knownGood.set(hash, new Set([file]))
  }
  // The hashes that got the line for a byte file with no bytes.
  const noByteFileBytes = new Set<string>()
  // Whether the first job of the session has seen the temporary files of `bytes/`.
  let temporariesDone = false
  // The hash of each asset file whose save the store refused.
  const refused = new Map<string, string>()
  // The names in `assets/` that got the warning for a file that no asset has.
  const warned = new Set<string>()
  const bytesInputs = byteIndex === undefined ? undefined : byteIndexInputs(byteIndex)

  /**
   * The text of each model file (`state.json` and `definitions/*.json`) as the storage subsystem last read or wrote it.
   * `hand`: the text came from a read after the start, not from a write or the read at the start.
   */
  const texts = new Map<string, { text: string; hand: boolean }>()
  const readFirstText = (file: string) => {
    try {
      texts.set(file, { text: readFileSync(path.join(folder, file), 'utf8'), hand: false })
    } catch {
      // The file has no known text.
    }
  }
  readFirstText(STATE_FILE)
  try {
    for (const name of readdirSync(definitionsFolder)) {
      if (name.endsWith('.json')) {
        readFirstText(path.join(DEFINITIONS_FOLDER, name))
      }
    }
  } catch {
    // The folder has no definitions.
  }
  // Whether the folder has hard links. `undefined`: not known.
  let hardLinks: boolean | undefined
  // The number before the last rewind that no write job has handled.
  let rewoundFrom: number | undefined

  /**
   * The folder as the storage subsystem last read or wrote it.
   */
  let synced = options.first
  // The definitions of the folder: `synced.definitions`.
  let disk = options.first.definitions
  // The file of each definition of the folder, relative to the model folder. Absent until the first need.
  let definitionFiles: Map<string, string> | undefined
  let folderWatcher: FSWatcher | undefined
  let definitionsWatcher: FSWatcher | undefined
  let assetsWatcher: FSWatcher | undefined
  let scanTimer: NodeJS.Timeout | undefined
  // The names that the next scan reads, and whether it reads each file of `assets/`.
  const pendingNames = new Set<string>()
  let pendingAll = false
  let timer: NodeJS.Timeout | undefined
  let queue: Promise<void> = Promise.resolve()
  // The reads that run while a write job waits between two of its steps.
  let windowReads: Promise<void> = Promise.resolve()
  let writeQueued = false
  let correct = true
  let held = false
  // The store and the disk definitions at the last complete check of the writer.
  let checked: { store: Model; disk: Model['definitions'] } | undefined
  let activeJob: Job | undefined
  // Counts the steps and the ends of the write jobs.
  let jobVersion = 0
  let closed = false
  let closing: Promise<void> | undefined

  // The jobs that wait or run, in the queue and in the window reads.
  let pending = 0

  const tracked = (job: () => Promise<void>) => {
    pending += 1
    return async () => {
      try {
        await job()
      } finally {
        pending -= 1
        if (pending === 0) {
          options.onIdle?.()
        }
      }
    }
  }

  const enqueue = (job: () => Promise<void>) => {
    queue = queue.then(tracked(job))
  }

  const displayName = (file: string) => (absoluteSources ? path.resolve(folder, file) : file)

  /**
   * Sends the `add` input for each hash of the model that the byte index lacks and that a file holds (D10).
   */
  const addEntries = async (model: Model) => {
    if (hidden === undefined || byteIndex === undefined || bytesInputs === undefined) {
      return
    }
    const index = hub.read()[byteIndex] as ByteIndexPart
    const missing = new Set(bytesHashes(model).filter((hash) => !Object.hasOwn(index, hash)))
    if (missing.size === 0) {
      return
    }
    let names: string[] | undefined
    for (const hash of missing) {
      let data = await hidden.read(hash)
      let extension: string | undefined
      if (data === undefined) {
        names ??= (await readdir(assetsFolder).catch(() => [] as string[])).filter((name) => !name.startsWith('.'))
        for (const name of names) {
          const candidate = await readFile(path.join(assetsFolder, name)).then(
            (content) => new Uint8Array(content),
            () => undefined,
          )
          if (candidate !== undefined && contentHash(candidate) === hash) {
            data = candidate
            extension = path.extname(name)
            await hidden.write(candidate)
            break
          }
        }
      }
      if (data === undefined) {
        const byteFile = await readByteFile(folder, hash, (problem) => {
          logProblems([problem])
        })
        if (byteFile !== undefined) {
          data = byteFile.data
          extension = path.extname(byteFile.path)
          await hidden.write(data)
        }
      }
      if (data !== undefined) {
        await files.submit(bytesInputs.add({ hash, ...describeBytes(data, { extension }) }))
      }
    }
  }

  /**
   * Whether a write stopped for a file that a person edited, and whether the line for it is printed.
   */
  let editStopped = false
  let waitLogged = false

  /**
   * Keeps the parts of the store that a read replaces before they are saved, in a new replaced folder.
   */
  const keepPending = (store: Model, incoming: Model) => {
    const state =
      !sameEntities(incoming.entities, synced.entities) &&
      !sameEntities(store.entities, synced.entities) &&
      !sameEntities(store.entities, incoming.entities)
    const stateAssets =
      !sameAssets(incoming.assets, synced.assets) &&
      !sameAssets(store.assets, synced.assets) &&
      !sameAssets(store.assets, incoming.assets)
    const pendingDefinitions =
      sameDefinitions(incoming, synced) ?
        []
      : store.definitions.filter((definition) => {
          const saved = synced.definitions.find((candidate) => candidate.id === definition.id)
          const found = incoming.definitions.find((candidate) => candidate.id === definition.id)
          return (
            (saved === undefined || !sameDefinition(saved, definition)) &&
            (found === undefined || !sameDefinition(found, definition))
          )
        })
    if (!state && !stateAssets && pendingDefinitions.length === 0) {
      return
    }
    try {
      const place = path.join(makeReplacedFolder(folder), 'model')
      mkdirSync(path.join(place, DEFINITIONS_FOLDER), { recursive: true })
      if (state || stateAssets) {
        const { entities, assets } = store
        writeFileSync(path.join(place, STATE_FILE), toJson(assets.length === 0 ? { entities } : { entities, assets }))
      }
      for (const { id, label, fields } of pendingDefinitions) {
        writeFileSync(path.join(place, DEFINITIONS_FOLDER, `${id}.json`), toJson({ id, label, fields }))
      }
      log(`wishem: the model changes that were not saved are in ${place}`)
    } catch (error) {
      log(`wishem: cannot keep the model changes that were not saved: ${describeError(error)}`)
    }
  }

  // The rows of the last call of `onProblems`.
  let reported: readonly ProductProblem[] = []

  const reportProblems = (rows: readonly ProductProblem[]) => {
    if (options.onProblems === undefined || isEqual(rows, reported)) {
      return
    }
    reported = rows
    options.onProblems(rows)
  }

  /**
   * Reads the folder. `quiet` skips the warnings when the model did not change.
   */
  const read = async (quiet: boolean) => {
    if (closed) {
      return
    }
    const job = activeJob
    const version = jobVersion
    try {
      const result = await readModelFolder(folder)
      const validation =
        result.data === undefined ? undefined : validateModel(result.data, { targets: options.targets?.() })
      const overlapped = job !== undefined || jobVersion !== version
      if (overlapped && validation?.ok === true && job?.known.some((known) => sameSnapshot(known, validation.model))) {
        return
      }
      if (overlapped) {
        // The read saw a folder in the middle of a write job. The next read sees the end of the job.
        scheduleRead(quiet)
        return
      }
      if (validation?.ok !== true) {
        const problems = validation === undefined ? result.problems : withSource(validation.problems, result)
        const located = locateProblems(problems, result)
        logProblems(located)
        log('wishem: the last correct model stays')
        reportProblems(
          modelProblemRows({
            problems: located,
            data: result.data,
            stays: true,
            ...(editStopped ?
              { waitFile: problems.map(problemFile).find((file) => file !== undefined) ?? STATE_FILE }
            : {}),
          }),
        )
        if (editStopped && !waitLogged) {
          waitLogged = true
          log(
            `wishem: saves wait until ${problems.find((problem) => problem.source !== undefined)?.source ?? stateName} is fixed`,
          )
        }
        correct = false
        return
      }

      editStopped = false
      waitLogged = false
      const read = validation.model
      disk = read.definitions
      definitionFiles = new Map(
        read.definitions.map((definition, index) => [definition.id, result.definitionFiles[index]] as const),
      )
      const store = current()
      const next: Model = {
        definitions: sameDefinitions(read, synced) ? store.definitions : read.definitions,
        entities: sameEntities(read.entities, synced.entities) ? store.entities : read.entities,
        assets: sameAssets(read.assets, synced.assets) ? store.assets : read.assets,
      }
      let changed = false
      if (!isEqual(next, store)) {
        keepPending(store, read)
        await addEntries(next)
        const outcome = await files.submit(inputs.replaceModel(next))
        if (!outcome.ok) {
          if (outcome.reason !== 'not-running') {
            const refused = outcome.problems.flatMap((problem) =>
              withSource([{ severity: 'error', message: problem.message, path: [...(problem.path ?? [])] }], result),
            )
            const located = locateProblems(refused, result)
            logProblems(located)
            log('wishem: the last correct model stays')
            reportProblems(modelProblemRows({ problems: located, data: result.data, stays: true }))
            correct = false
          }
          return
        }
        changed = true
      }
      synced = read
      for (const file of [...texts.keys()]) {
        if (!result.texts.has(file)) {
          texts.delete(file)
        }
      }
      for (const [file, text] of result.texts) {
        if (texts.get(file)?.text !== text) {
          texts.set(file, { text, hand: true })
        }
      }
      const warnings = locateProblems(withSource(validation.warnings, result), result)
      if (!quiet || changed) {
        logProblems(warnings)
      }
      if (!correct) {
        log(`wishem: the model is correct: ${describeCounts(current())}`)
      }
      correct = true
      reportProblems(modelProblemRows({ problems: warnings, data: result.data, stays: false }))
      requestWrite()
    } catch (error) {
      log(`wishem: cannot read the model: ${String(error)}`)
    }
  }

  /**
   * The files of `definitions` and the IDs that they hold.
   */
  const listDefinitionFiles = async () => {
    const names = (await readdir(definitionsFolder).catch(() => [] as string[]))
      .filter((name) => name.endsWith('.json'))
      .sort()
    const map = new Map<string, string>()
    for (const name of names) {
      try {
        const { id } = JSON.parse(await readFile(path.join(definitionsFolder, name), 'utf8')) as { id?: unknown }
        if (typeof id === 'string' && !map.has(id)) {
          map.set(id, path.join(DEFINITIONS_FOLDER, name))
        }
      } catch {
        // A file that is not valid JSON has no ID.
      }
    }
    return map
  }

  /**
   * The files of the job whose previous hand edit a write replaced, with the folder that keeps their copies.
   */
  let handKept: { files: string[]; folder: string } | undefined

  /**
   * Keeps the file that a commit moved aside, when it is a hand edit. Gives the place of the copy.
   */
  const keepMovedFile = (moved: string, file: string, role: string, line: (place: string) => string) => {
    let place: string | undefined
    try {
      const target = path.join(folder, file)
      const move = { moved, target, folder: makeReplacedFolder(folder), role, modelFolder: folder }
      let kept = keepMoved(move)
      if (kept.crossDevice) {
        kept = copyMoved(move)
      }
      place = kept.place
      if (kept.error !== undefined || place === moved) {
        log(`wishem: the file before ${displayName(file)} stays in ${String(place)}`)
        return undefined
      }
    } catch (error) {
      log(`wishem: the file before ${displayName(file)} stays in ${moved}: ${describeError(error)}`)
      return undefined
    }
    if (place !== undefined) {
      log(line(place))
    }
    return place
  }

  /**
   * Writes or removes one file of the model folder with the commit step. A write keeps a second name of the file,
   * compares it with the last content, and renames the new file over the path. A removal moves the file aside and
   * compares it. `hashed`: the content is bytes, and `expected` is their hash. `hand`: the file on the disk came from a
   * person. Gives `edit` when the disk holds a version that the storage did not write.
   */
  const commitChange = async (change: {
    file: string
    content: string | Uint8Array | null
    expected: string | undefined
    hashed?: boolean
    hand: boolean
    role: string
  }): Promise<'done' | 'edit'> => {
    const { file, content, expected, hashed, hand, role } = change
    if (hardLinks === undefined) {
      hardLinks = await hasHardLinks(folder)
      if (hardLinks === false) {
        log(`wishem: the folder ${folder} has no hard links, so a save at the moment of a write can be lost`)
      }
    }
    const prepared = await prepareChange({
      target: path.join(folder, file),
      text: content,
      expected,
      hashed,
      hardLinks: hardLinks !== false,
      onStep: options.onCommitStep,
    })
    try {
      await options.holdWrite?.([file], content === null ? 'remove' : 'write')
    } catch (error) {
      prepared.discard()
      throw error
    }
    const result = prepared.commit()
    const newerLine = (place: string) =>
      `wishem: ${displayName(file)} has a newer file, so the file of a ${content === null ? 'removal' : 'write'} that did not end is in ${place}`
    if (result.aside !== undefined) {
      log(`wishem: cannot put back ${displayName(file)}: no way to put it back worked. The file is ${result.aside}`)
    }
    if (result.result === 'failed') {
      if (result.moved !== undefined) {
        keepMovedFile(result.moved, file, role, newerLine)
      }
      throw result.error ?? new Error('the write failed')
    }
    if (result.result === 'edit') {
      if (result.moved !== undefined) {
        keepMovedFile(result.moved, file, role, newerLine)
      }
      return 'edit'
    }
    if (result.moved !== undefined) {
      if (hand) {
        const place = keepMovedFile(
          result.moved,
          file,
          role,
          (kept) =>
            `wishem: ${content === null ? 'removed' : 'wrote'} ${displayName(file)} (the file before it: ${kept})`,
        )
        if (place !== undefined) {
          const replacedFolder = path.dirname(path.dirname(place))
          handKept = { files: [...(handKept?.files ?? []), file], folder: replacedFolder }
        }
      } else {
        try {
          unlinkSync(result.moved)
        } catch {
          // The moved name stays.
        }
      }
    }
    return 'done'
  }

  /**
   * Writes or removes one model file (`state.json` or a file of `definitions`) with the commit step.
   */
  const commitFile = async (file: string, text: string | null, role: string): Promise<'done' | 'edit'> => {
    const known = texts.get(file)
    const result = await commitChange({ file, content: text, expected: known?.text, hand: known?.hand === true, role })
    if (result === 'done') {
      if (text === null) {
        texts.delete(file)
      } else {
        texts.set(file, { text, hand: false })
      }
    }
    return result
  }

  /**
   * Does one step of a write job. Prints a line and gives `false` when the step fails.
   */
  const perform = async (step: Step, target: Model): Promise<boolean | 'edit'> => {
    let name = stateName
    try {
      if (step.kind === 'state') {
        const { entities, assets } = target
        const result = await commitFile(
          STATE_FILE,
          toJson(assets.length === 0 ? { entities } : { entities, assets }),
          'model',
        )
        if (result === 'edit') {
          return 'edit'
        }
        synced = { ...synced, entities, assets }
      } else if (step.kind === 'definition') {
        const { definition } = step
        const file = definitionFiles?.get(definition.id) ?? path.join(DEFINITIONS_FOLDER, `${definition.id}.json`)
        name = displayName(file)
        await mkdir(definitionsFolder, { recursive: true })
        const result = await commitFile(
          file,
          toJson({ id: definition.id, label: definition.label, fields: definition.fields }),
          'definitions',
        )
        if (result === 'edit') {
          return 'edit'
        }
        definitionFiles?.set(definition.id, file)
        disk = applyStep({ ...synced, definitions: disk }, step, target).definitions
        synced = { ...synced, definitions: disk }
      } else {
        const file = definitionFiles?.get(step.id) ?? path.join(DEFINITIONS_FOLDER, `${step.id}.json`)
        name = displayName(file)
        if ((await commitFile(file, null, 'definitions')) === 'edit') {
          return 'edit'
        }
        definitionFiles?.delete(step.id)
        disk = disk.filter((definition) => definition.id !== step.id)
        synced = { ...synced, definitions: disk }
      }
      return true
    } catch (error) {
      log(`wishem: cannot ${step.kind === 'remove' ? 'remove' : 'write'} ${name}: ${describeError(error)}`)
      return false
    }
  }

  const mediaTypeOf = (hash: string) => {
    const index = byteIndex === undefined ? undefined : (hub.read()[byteIndex] as ByteIndexPart | undefined)
    return (index !== undefined && Object.hasOwn(index, hash) ? index[hash].mediaType : undefined) ?? OCTET_STREAM
  }

  /**
   * The plan of the asset files for a store.
   */
  const planAssets = async (store: Model): Promise<AssetPlan | undefined> => {
    if (table === undefined) {
      return undefined
    }
    const values = assetValues(store)
    const names =
      values.length > 0 || table.files.size > 0 ? await readdir(assetsFolder).catch(() => [] as string[]) : []
    const existing = new Set(names.map((name) => `${ASSETS_FOLDER}/${name}`))
    return table.plan({ values, existing, mediaTypeOf })
  }

  /**
   * Whether the map file differs from the plan.
   */
  const mapDiffers = async (plan: AssetPlan) => {
    if (mapText === null) {
      mapText = await readFile(mapFile, 'utf8').catch(() => undefined)
    }
    return plan.entries.length > 0 || mapText !== undefined ? plan.text !== mapText : false
  }

  const present = (file: string) =>
    lstat(file).then(
      () => true,
      () => false,
    )

  /**
   * Writes `asset-files.json` when it differs from the plan. Gives `false` when a write fails or does not end.
   */
  const writeMap = async (plan: AssetPlan): Promise<boolean> => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (!(await mapDiffers(plan))) {
        return true
      }
      try {
        const result = await commitChange({
          file: ASSET_MAP_FILE,
          content: plan.text,
          expected: (await present(mapFile)) ? (mapText ?? undefined) : undefined,
          hand: mapHand,
          role: 'model',
        })
        if (result === 'done') {
          mapText = plan.text
          mapHand = false
          return true
        }
      } catch (error) {
        log(`wishem: cannot write ${displayName(ASSET_MAP_FILE)}: ${describeError(error)}`)
        return false
      }
      // A person saved the map. The next compare reads it.
      mapText = null
      mapHand = true
    }
    log(`wishem: ${displayName(ASSET_MAP_FILE)} was edited by hand at the same time, so it is not written`)
    return false
  }

  /**
   * Sends the paths of the map to the part of the asset files, when they differ.
   */
  const publishPaths = async (plan: AssetPlan) => {
    const { assetFilesPart } = options
    if (assetFilesPart === undefined) {
      return
    }
    const paths = groupPaths(plan.entries)
    if (isEqual(hub.read()[assetFilesPart], paths)) {
      return
    }
    const outcome = await files.submit(assetFilesInputs(assetFilesPart).set(paths))
    if (!outcome.ok && outcome.reason !== 'not-running') {
      const problems = outcome.problems.map((problem) => problem.message).join('; ')
      log(`wishem: the paths of the asset files are not published: ${problems}`)
    }
  }

  /**
   * Steps 2 to 4 of the write job (D7). Prints a line and gives `false` when a write fails.
   */
  const writeAssets = async (plan: AssetPlan, written: string[], skipped: string[]): Promise<boolean> => {
    if (table === undefined || hidden === undefined) {
      return true
    }
    table.commit(plan)
    let made = false
    for (const { path: target, hash } of plan.writes) {
      const data = await hidden.read(hash)
      if (data === undefined) {
        skipped.push(target)
        if (!noBytes.has(`${hash}|${target}`)) {
          noBytes.add(`${hash}|${target}`)
          log(`wishem: the hidden store has no bytes for ${hash}, so ${displayName(target)} is not written`)
        }
        continue
      }
      try {
        if (!made) {
          await mkdir(assetsFolder, { recursive: true })
          made = true
        }
        const known = table.files.get(target)
        const result = await commitChange({
          file: target,
          content: data,
          expected: known !== undefined && (await present(path.join(folder, target))) ? known : undefined,
          hashed: true,
          hand: handFiles.has(target),
          role: 'assets',
        })
        if (result === 'edit') {
          log(`wishem: ${displayName(target)} was edited by hand at the same time, so the edit stays`)
          // The store holds `hash`, so the scan finds the holders of the save.
          table.files.set(target, hash)
          scheduleScan(path.posix.basename(target))
          return false
        }
        handFiles.delete(target)
        table.files.set(target, hash)
        written.push(target)
      } catch (error) {
        log(`wishem: cannot write ${displayName(target)}: ${describeError(error)}`)
        return false
      }
    }
    return writeMap(plan)
  }

  /**
   * Removes one asset file with the commit step. A save of a person goes to the replaced folder.
   * A symbolic link is removed, and its target stays.
   * Gives `false` when a person saves the file at each try.
   */
  const removeAsset = async (target: string): Promise<boolean> => {
    let expected = table?.files.get(target)
    let hand = handFiles.has(target)
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const absolute = path.join(folder, target)
      if (lstatSync(absolute, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
        unlinkSync(absolute)
        return true
      }
      const result = await commitChange({
        file: target,
        content: null,
        expected,
        hashed: true,
        hand,
        role: 'assets',
      })
      if (result === 'done') {
        return true
      }
      const data = await readFile(path.join(folder, target)).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return undefined
        }
        throw error
      })
      if (data === undefined) {
        return true
      }
      expected = contentHash(data)
      hand = true
    }
    log(`wishem: ${displayName(target)} was edited by hand at the same time, so it is not removed`)
    return false
  }

  /**
   * Step 7 of the write job (D7).
   */
  const removeAssets = async (plan: AssetPlan, removed: string[]) => {
    for (const target of plan.removes) {
      try {
        if (await removeAsset(target)) {
          table?.files.delete(target)
          handFiles.delete(target)
          removed.push(target)
        }
      } catch (error) {
        log(`wishem: cannot remove ${displayName(target)}: ${describeError(error)}`)
      }
    }
  }

  /**
   * The plan of the byte files for a store: each needed hash gets a file whose bytes agree with it (D5).
   */
  const planBytes = async (store: Model): Promise<BytePlan | undefined> => {
    if (hidden === undefined) {
      return undefined
    }
    const needed = byteFileHashes(store)
    const names = await readByteFolder(folder)
    const listed = groupByteFiles(names ?? [])
    const writes: BytePlan['writes'] = []
    for (const hash of needed) {
      const present = listed.get(hash) ?? []
      const good = knownGood.get(hash)
      if (present.some((file) => good?.has(file) === true)) {
        continue
      }
      const agreed = await readFirstByteFile(folder, present, hash)
      if (agreed === undefined) {
        writes.push({ hash, path: present[0] ?? byteFileName(hash, mediaTypeOf(hash)) })
      } else {
        knownGood.set(hash, new Set([...(good ?? []), agreed.path]))
      }
    }
    const removes = [...listed].flatMap(([hash, present]) => (needed.has(hash) ? [] : present))
    const temporaries =
      temporariesDone ? [] : (names ?? []).filter(isTemporary).map((name) => `${BYTE_FILES_FOLDER}/${name}`)
    temporariesDone ||= temporaries.length === 0
    const attributes = (names !== undefined || writes.length > 0) && !(names ?? []).includes(BYTE_FILES_ATTRIBUTES)
    return { writes, removes, temporaries, attributes }
  }

  const hasByteWork = (plan: BytePlan | undefined) =>
    plan !== undefined &&
    (plan.writes.length > 0 || plan.removes.length > 0 || plan.temporaries.length > 0 || plan.attributes)

  /**
   * Writes `bytes/.gitattributes` and then each missing byte file. Prints a line and gives `false` when a write fails.
   */
  const writeBytes = async (plan: BytePlan, written: string[]): Promise<boolean> => {
    if (hidden === undefined) {
      return true
    }
    if (plan.attributes) {
      const target = `${BYTE_FILES_FOLDER}/${BYTE_FILES_ATTRIBUTES}`
      try {
        await writeByteFile(folder, target, new TextEncoder().encode(BYTE_FILES_ATTRIBUTES_TEXT))
      } catch (error) {
        log(`wishem: cannot write ${displayName(target)}: ${describeError(error)}`)
        return false
      }
    }
    for (const { hash, path: target } of plan.writes) {
      const data = await hidden.read(hash)
      if (data === undefined) {
        if (!noByteFileBytes.has(hash)) {
          noByteFileBytes.add(hash)
          log(`wishem: the hidden store has no bytes for ${hash}, so its byte file is not written`)
        }
        continue
      }
      try {
        await writeByteFile(folder, target, data)
        knownGood.set(hash, new Set([...(knownGood.get(hash) ?? []), target]))
        written.push(target)
      } catch (error) {
        log(`wishem: cannot write ${displayName(target)}: ${describeError(error)}`)
        return false
      }
    }
    return true
  }

  /**
   * Removes the byte files of a hash that no value needs, and the temporary files of the first job.
   */
  const removeBytes = async (plan: BytePlan, removed: string[]) => {
    for (const target of [...plan.removes, ...plan.temporaries]) {
      try {
        await rm(path.join(folder, target), { force: true })
        if (plan.removes.includes(target)) {
          removed.push(target)
          const hash = byteFileHash(path.basename(target))
          if (hash !== undefined) {
            knownGood.get(hash)?.delete(target)
          }
        }
      } catch (error) {
        log(`wishem: cannot remove ${displayName(target)}: ${describeError(error)}`)
      }
    }
    temporariesDone = true
  }

  const runJob = async (): Promise<AssetWrite> => {
    const written: string[] = []
    const removed: string[] = []
    const bytesWritten: string[] = []
    const bytesRemoved: string[] = []
    const skipped: string[] = []
    const outcome = (): AssetWrite => ({ written, removed, bytesWritten, bytesRemoved, held })
    const store = current()
    const plan = await planAssets(store)
    const bytePlan = await planBytes(store)
    const byteWork = hasByteWork(bytePlan)
    const assetWork =
      byteWork ||
      (plan !== undefined && (plan.writes.length > 0 || plan.removes.length > 0 || (await mapDiffers(plan))))
    // For an end where the asset files and the map agree with the plan.
    const published = async () => {
      if (plan !== undefined) {
        await publishPaths(plan)
      }
      return outcome()
    }
    if (checked?.store === store && checked.disk === disk && !assetWork) {
      return published()
    }
    const { definitions, entities, assets } = store
    const entitiesSame = entities === synced.entities || sameEntities(entities, synced.entities)
    const assetsSame = assets === synced.assets || sameAssets(assets, synced.assets)

    const early: Step[] = []
    const late: Step[] = []
    for (const definition of definitions) {
      const old = disk.find((candidate) => candidate.id === definition.id)
      if (old === undefined) {
        early.push({ kind: 'definition', definition })
      } else if (!sameDefinition(old, definition)) {
        ;(removesField(old, definition) ? late : early).push({ kind: 'definition', definition })
      }
    }
    for (const old of disk) {
      if (!definitions.some((candidate) => candidate.id === old.id)) {
        late.push({ kind: 'remove', id: old.id })
      }
    }
    const stateStep: Step[] = entitiesSame && assetsSame ? [] : [{ kind: 'state' }]

    if (early.length === 0 && held) {
      log('wishem: the definitions of the store are equal to the files in definitions again')
      held = false
    }
    if (early.length === 0 && late.length === 0 && stateStep.length === 0 && !assetWork) {
      checked = { store, disk }
      return published()
    }

    const target: Snapshot = { definitions, entities, assets }
    const start: Snapshot = { definitions: disk, entities: synced.entities, assets: synced.assets }
    const earlySteps = orderSteps(start, early, target)
    const afterEarly = earlySteps.reduce((snapshot, step) => applyStep(snapshot, step, target), start)
    const afterState = stateStep.reduce((snapshot, step) => applyStep(snapshot, step, target), afterEarly)
    const lateSteps = orderSteps(afterState, late, target)
    const steps = [...earlySteps, ...stateStep, ...lateSteps]
    const known = [start]
    let cursor = start
    for (const step of steps) {
      cursor = applyStep(cursor, step, target)
      known.push(cursor)
    }

    definitionFiles ??= await listDefinitionFiles()
    let edited = false
    const job: Job = { known, done: 0 }
    activeJob = job
    jobVersion += 1
    try {
      const writeFiles = async () =>
        (plan === undefined || (await writeAssets(plan, written, skipped))) &&
        (bytePlan === undefined || (await writeBytes(bytePlan, bytesWritten)))
      let assetsDone = plan === undefined && bytePlan === undefined
      for (const [index, step] of steps.entries()) {
        if (index === earlySteps.length && !assetsDone) {
          assetsDone = true
          if (!(await writeFiles())) {
            return outcome()
          }
        }
        const performed = await perform(step, store)
        if (performed === 'edit') {
          edited = true
          editStopped = true
          log('wishem: a file of the model folder was edited by hand at the same time, so the edit stays')
          if (!closed) {
            scheduleRead(false)
          }
          return outcome()
        }
        if (!performed) {
          if (index < earlySteps.length) {
            if (!held) {
              log(
                `wishem: the definitions of the store differ from the files in definitions, so ${STATE_FILE} is not written`,
              )
              held = true
            }
            checked = { store, disk }
          }
          return outcome()
        }
        job.done += 1
        jobVersion += 1
      }
      if (!assetsDone && !(await writeFiles())) {
        return outcome()
      }
      // A file stays while the bytes of a value are not in the hidden store.
      if (plan !== undefined && skipped.length === 0) {
        await removeAssets(plan, removed)
      }
      if (bytePlan !== undefined) {
        await removeBytes(bytePlan, bytesRemoved)
      }
      if (held) {
        log('wishem: the definitions of the store are equal to the files in definitions again')
        held = false
      }
      checked = { store, disk }
      return await published()
    } finally {
      activeJob = undefined
      jobVersion += 1
      if (handKept !== undefined && rewoundFrom !== undefined) {
        log(
          `wishem: the rewind replaced hand edits of ${handKept.files.sort().join(', ')}. They are in ${handKept.folder}. A rewind to ${String(rewoundFrom)} restores them.`,
        )
      }
      handKept = undefined
      if (!edited) {
        rewoundFrom = undefined
      }
    }
  }

  const write = async () => {
    writeQueued = false
    await windowReads
    const result = await runJob()
    if (byteIndex !== undefined) {
      options.onAssetWrite?.(result)
    }
  }

  const requestWrite = () => {
    if (!writeQueued) {
      writeQueued = true
      enqueue(write)
    }
  }

  // The store part and the byte index part at the last `applied` event.
  let seenStore: unknown = hub.read()[storeId]
  let seenIndex: unknown = byteIndex === undefined ? undefined : hub.read()[byteIndex]
  writer.subscribe((event) => {
    if (event.type === 'applied') {
      const rewind = event.input.type === REWIND_INPUT_TYPE
      if (rewind) {
        rewoundFrom ??= event.input.seq - 1
      }
      const parts = hub.read()
      const index = byteIndex === undefined ? undefined : parts[byteIndex]
      // A job that did not bring the folder to the store, for example after a failed write, runs again for each input.
      const behind =
        !editStopped && (checked === undefined || checked.store !== parts[storeId] || checked.disk !== disk)
      if (rewind || behind || parts[storeId] !== seenStore || index !== seenIndex) {
        seenStore = parts[storeId]
        seenIndex = index
        requestWrite()
      }
    }
  })

  /**
   * Sends the bytes of the saved asset files to each value that holds the old hash of each file (D8). One file sends
   * one input for each value. Two or more files send their values in one input, because a value with an old hash that
   * has no bytes refuses each input that changes another value.
   */
  const submitSaves = async (saves: AssetSave[], scanned: AssetScan) => {
    if (hidden === undefined || table === undefined || byteIndex === undefined || bytesInputs === undefined) {
      return
    }
    const send = async (input: Input, file: string) => {
      scanned.submitted.push(input)
      const outcome = await files.submit(input)
      if (!outcome.ok && outcome.reason !== 'not-running') {
        outcome.problems.forEach((problem) => {
          log(
            formatProblem({
              severity: 'error',
              message: problem.message,
              path: [...(problem.path ?? [])],
              source: displayName(file),
            }),
          )
        })
        log('wishem: the last correct model stays')
      }
      return outcome.ok
    }
    const refuse = (save: AssetSave) => {
      refused.set(save.file, save.hash)
    }
    const accept = (save: AssetSave) => {
      refused.delete(save.file)
      table.files.set(save.file, save.hash)
      handFiles.add(save.file)
    }
    for (const save of saves) {
      await hidden.write(save.data)
    }
    const added: AssetSave[] = []
    for (const save of saves) {
      const index = hub.read()[byteIndex] as ByteIndexPart
      if (!Object.hasOwn(index, save.hash)) {
        const entry = describeBytes(save.data, { extension: path.extname(save.file) })
        if (!(await send(bytesInputs.add({ hash: save.hash, ...entry }), save.file))) {
          refuse(save)
          continue
        }
      }
      added.push(save)
    }
    if (added.length > 1) {
      const changes = new Map(
        added.flatMap((save) =>
          save.holders.map(({ component, field }) => [`${component}/${field}`, save.hash] as const),
        ),
      )
      const model = current()
      const next: Model = {
        ...model,
        assets: model.assets.map((item) => ({
          ...item,
          components: item.components.map((component) => ({
            ...component,
            fields: Object.fromEntries(
              Object.entries(component.fields).map(([field, value]) => [
                field,
                changes.get(`${component.id}/${field}`) ?? value,
              ]),
            ),
          })),
        })),
      }
      const ok = await send(inputs.replaceModel(next), added[0].file)
      added.forEach(ok ? accept : refuse)
      return
    }
    for (const save of added) {
      let ok = true
      for (const { component, field } of save.holders) {
        ok = await send(inputs.setField({ component, field, value: save.hash }), save.file)
        if (!ok) {
          break
        }
      }
      ;(ok ? accept : refuse)(save)
    }
  }

  /**
   * Reads the asset files of the pending names, and sends the inputs of the files that changed (D8).
   */
  const scan = async () => {
    const all = pendingAll
    const selected = [...pendingNames]
    pendingAll = false
    pendingNames.clear()
    if (closed || table === undefined) {
      return
    }
    const scanned: AssetScan = { read: [], submitted: [] }
    try {
      const listed = all ? await readdir(assetsFolder).catch(() => [] as string[]) : selected
      const names = new Set(listed.filter((name) => !name.startsWith('.')))
      if (all) {
        for (const known of table.files.keys()) {
          names.add(path.posix.basename(known))
        }
      }
      const values = assetValues(current())
      const saves: AssetSave[] = []
      // A value follows only the file that its entry names.
      const onFile = (value: AssetValue, file: string) =>
        table.pathOf(value.asset, value.component, value.field) === file
      let missing = false
      for (const name of names) {
        const file = `${ASSETS_FOLDER}/${name}`
        const data = await readFile(path.join(assetsFolder, name)).then(
          (content) => new Uint8Array(content),
          () => undefined,
        )
        const known = table.files.get(file)
        if (data === undefined) {
          missing ||= known !== undefined && values.some((value) => value.hash === known && onFile(value, file))
          continue
        }
        scanned.read.push(file)
        const hash = contentHash(data)
        if (hash === known) {
          refused.delete(file)
        } else if (known === undefined) {
          if (!warned.has(name) && !values.some((value) => value.hash === hash)) {
            warned.add(name)
            logProblems([
              { severity: 'warning', message: 'no asset has this file, so it is ignored', path: [], source: file },
            ])
          }
        } else {
          const holders = values.filter((value) => value.hash === known && onFile(value, file))
          if (holders.length > 0 && refused.get(file) !== hash) {
            saves.push({ file, data, hash, holders })
          }
        }
      }
      await submitSaves(saves, scanned)
      if (missing) {
        requestWrite()
      }
    } catch (error) {
      log(`wishem: cannot read the asset files: ${describeError(error)}`)
    }
    options.onAssetScan?.(scanned)
  }

  const scheduleRead = (quiet: boolean) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (activeJob !== undefined && activeJob.done > 0) {
        // The job waits for a write, and its folder is known: the read does not wait for the job.
        windowReads = windowReads.then(tracked(() => read(quiet)))
      } else {
        enqueue(async () => {
          await windowReads
          await read(quiet)
        })
      }
    }, SETTLE_MS)
  }

  const reportWatchError = (error: Error) => {
    log(`wishem: the watch failed: ${error.message}`)
    options.onWatchError?.(error)
  }

  /**
   * `onName` gives `false` for an event that starts no read of `state.json`.
   */
  const observe = (target: string, onName?: (name: string | null) => boolean | undefined) => {
    const created = watch(target, { recursive: false }, (_event, name) => {
      if (!closed && onName?.(name) !== false) {
        scheduleRead(false)
      }
    })
    created.on('error', reportWatchError)
    return created
  }

  const watchDefinitions = () => {
    definitionsWatcher?.close()
    definitionsWatcher = undefined
    if (existsSync(definitionsFolder)) {
      definitionsWatcher = observe(definitionsFolder)
    }
  }

  /**
   * Attaches the watcher again after the start. A failure goes to `onWatchError`.
   */
  const rewatchDefinitions = () => {
    try {
      watchDefinitions()
    } catch (error) {
      reportWatchError(error instanceof Error ? error : new Error(String(error)))
    }
  }

  const scheduleScan = (name: string | null) => {
    if (name === null) {
      pendingAll = true
    } else {
      pendingNames.add(name)
    }
    clearTimeout(scanTimer)
    scanTimer = setTimeout(() => {
      enqueue(async () => {
        await windowReads
        await scan()
      })
    }, SETTLE_MS)
  }

  const watchAssets = () => {
    assetsWatcher?.close()
    assetsWatcher = undefined
    if (byteIndex !== undefined && existsSync(assetsFolder)) {
      assetsWatcher = observe(assetsFolder, (name) => {
        if (name?.startsWith('.') !== true) {
          scheduleScan(name)
        }
        return false
      })
    }
  }

  /**
   * Attaches the watcher of `assets/` again. A failure goes to `onWatchError`.
   */
  const rewatchAssets = () => {
    try {
      watchAssets()
    } catch (error) {
      reportWatchError(error instanceof Error ? error : new Error(String(error)))
    }
  }

  let putting: Promise<unknown> = Promise.resolve()
  const putBytes = async (data: Uint8Array, putOptions: PutBytesOptions = {}): Promise<PutBytesResult> => {
    if (hidden === undefined || table === undefined || byteIndex === undefined || bytesInputs === undefined) {
      throw new Error('the storage subsystem has no byte index')
    }
    const hash = await hidden.write(data)
    if (putOptions.name !== undefined) {
      table.setName(hash, putOptions.name)
    }
    const index = hub.read()[byteIndex] as ByteIndexPart
    if (Object.hasOwn(index, hash)) {
      return { ok: true, hash, entry: index[hash] }
    }
    const entry = describeBytes(data, { mediaType: putOptions.mediaType })
    const outcome = await files.submit(bytesInputs.add({ hash, ...entry }))
    return outcome.ok ? { ok: true, hash, entry } : { ok: false, reason: outcome.reason, problems: outcome.problems }
  }
  const put = (data: Uint8Array, putOptions?: PutBytesOptions) => {
    const result = putting.then(() => putBytes(data, putOptions))
    putting = result.catch(() => undefined)
    return result
  }

  /**
   * Gives the versions of a value, and adds the byte index entry of each version that has bytes and no entry.
   */
  const versionsOf = async (asset: string, component: string, field: string): Promise<PictureVersion[]> => {
    const now = assetValues(current()).find(
      (value) => value.asset === asset && value.component === component && value.field === field,
    )?.hash
    const versions: PictureVersion[] = []
    for (const { hash, at } of history?.list(asset, component, field) ?? []) {
      const data = await hidden?.read(hash)
      const added = data === undefined ? undefined : await put(data)
      versions.push({
        hash,
        at,
        current: hash === now,
        ...(added?.ok === true ? { entry: added.entry } : { missing: true }),
      })
    }
    return versions
  }

  const stored: StoredBytes | undefined =
    hidden === undefined ? undefined : (
      {
        put,
        read: (hash) => hidden.read(hash),
        fileOf: (asset, component, field) => table?.pathOf(asset, component, field),
        versions: versionsOf,
      }
    )

  return {
    ...(stored === undefined ? {} : { bytes: stored }),
    watch: () => {
      // Watches by name, so a replaced `state.json` stays watched.
      folderWatcher = observe(folder, (name) => {
        if (byteIndex !== undefined) {
          if (name === BYTE_FILES_FOLDER) {
            return false
          }
          if (name === ASSETS_FOLDER) {
            rewatchAssets()
            scheduleScan(null)
            return false
          }
          if (
            name !== null &&
            (name === HIDDEN_FOLDER ||
              name.startsWith(HIDDEN_PROBE) ||
              name === ASSET_MAP_FILE ||
              name.startsWith(ASSET_MAP_TEMPORARY))
          ) {
            return false
          }
        }
        if (name === DEFINITIONS_FOLDER || name == null) {
          rewatchDefinitions()
          if (byteIndex !== undefined) {
            rewatchAssets()
            scheduleScan(null)
          }
        }
        return true
      })
      watchDefinitions()
      if (byteIndex !== undefined) {
        watchAssets()
        pendingAll = true
        enqueue(scan)
      }
      // Picks up a change made between the first read and the start of the watch.
      scheduleRead(true)
    },
    close: () => {
      closing ??= (async () => {
        closed = true
        clearTimeout(timer)
        clearTimeout(scanTimer)
        folderWatcher?.close()
        definitionsWatcher?.close()
        assetsWatcher?.close()
        let seen: [Promise<void>, Promise<void>]
        do {
          seen = [queue, windowReads]
          await Promise.all(seen)
        } while (seen[0] !== queue || seen[1] !== windowReads)
        if (!sameDefinitionList(current().definitions, disk)) {
          log('wishem: the process stops, and the model folder does not hold the last changes of the store')
        }
        await history?.close()
        files.close()
        writer.close()
      })()
      return closing
    },
  }
}
