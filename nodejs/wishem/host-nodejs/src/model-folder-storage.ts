import { existsSync, watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { isEqual, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Asset, Entity, Model, Problem } from '@thrashplay/wishem-core'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { describeCounts, formatProblem } from './format.js'
import { readModelFolder, toAbsoluteSources, withSource } from './read-model-folder.js'

export const FILES_ID = 'files'
export const FILES_WRITER_ID = 'files-writer'

const DEFAULT_STORE_ID = 'store'
const STATE_FILE = 'state.json'
const DEFINITIONS_FOLDER = 'definitions'
const SETTLE_MS = 50

export interface ModelFolderStorageOptions {
  folder: string
  hub: Hub
  /** The model of the first read. It is the first value of the last sync. */
  first: Model
  log: (line: string) => void
  onWatchError?: (error: Error) => void
  /** The ID of the store that this storage subsystem keeps. Default `store`. */
  storeId?: string
  /** Default `{ input: 'files', output: 'files-writer' }`. */
  subsystemIds?: { input: string; output: string }
  /** When `true`, the source of each problem is the absolute path of its file. Default `false`. */
  absoluteSources?: boolean
  /** For tests: called each time the queue of reads and writes becomes empty. */
  onIdle?: () => void
}

export interface ModelFolderStorage {
  /** Starts the watch and the quiet read. */
  watch(): void
  /**
   * Closes the watch, and waits for the running read and write. Gives the same promise on each call.
   * Prints a line when the model folder does not hold the last changes of the store.
   */
  close(): Promise<void>
}

type Definitions = Model['definitions']
type Definition = Definitions[number]

/** The content of a model folder after a step of a write job. */
interface Snapshot {
  definitions: Definitions
  entities: readonly Entity[]
  assets: readonly Asset[]
}

type Step = { kind: 'definition'; definition: Definition } | { kind: 'state' } | { kind: 'remove'; id: string }

/** The folders that a write job leaves, from the folder before the first step to the folder after the last step. */
interface Job {
  known: Snapshot[]
  /** The number of steps that ended. */
  done: number
}

const sameDefinition = (a: Definition, b: Definition) =>
  a === b || isEqual({ definitions: [a], entities: [], assets: [] }, { definitions: [b], entities: [], assets: [] })
/** Compares by ID, with no order. */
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

/** The folder after a step. */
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

/** Puts first each step after which the folder gives a correct model. Keeps the order for each other step. */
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

/** Writes a file in one step: a temporary file in the same folder, and a rename. */
const writeAtomic = async (target: string, text: string) => {
  const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${randomBytes(4).toString('hex')}.tmp`)
  try {
    await writeFile(temporary, text)
    await rename(temporary, target)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined)
    throw error
  }
}

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Attaches an input subsystem and an output subsystem (default `files` and `files-writer`) to the hub. */
export const attachModelFolderStorage = (options: ModelFolderStorageOptions): ModelFolderStorage => {
  const { folder, hub, log, storeId = DEFAULT_STORE_ID, absoluteSources = false } = options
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

  /** The folder as the storage subsystem last read or wrote it. */
  let synced = options.first
  // The definitions of the folder: `synced.definitions`.
  let disk = options.first.definitions
  // The file of each definition of the folder, relative to the model folder. Absent until the first need.
  let definitionFiles: Map<string, string> | undefined
  let folderWatcher: FSWatcher | undefined
  let definitionsWatcher: FSWatcher | undefined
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

  /** Reads the folder. `quiet` skips the warnings when the model did not change. */
  const read = async (quiet: boolean) => {
    if (closed) {
      return
    }
    const job = activeJob
    const version = jobVersion
    try {
      const result = await readModelFolder(folder)
      const validation = result.data === undefined ? undefined : validateModel(result.data)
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
        logProblems(problems)
        log('wishem: the last correct model stays')
        correct = false
        return
      }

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
        const outcome = await files.submit(inputs.replaceModel(next))
        if (!outcome.ok) {
          if (outcome.reason !== 'not-running') {
            logProblems(
              outcome.problems.flatMap((problem) =>
                withSource([{ severity: 'error', message: problem.message, path: [...(problem.path ?? [])] }], result),
              ),
            )
            log('wishem: the last correct model stays')
            correct = false
          }
          return
        }
        changed = true
      }
      synced = read
      if (!quiet || changed) {
        logProblems(withSource(validation.warnings, result))
      }
      if (!correct) {
        log(`wishem: the model is correct: ${describeCounts(current())}`)
      }
      correct = true
      requestWrite()
    } catch (error) {
      log(`wishem: cannot read the model: ${String(error)}`)
    }
  }

  /** The files of `definitions` and the IDs that they hold. */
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

  /** Does one step of a write job. Prints a line and gives `false` when the step fails. */
  const perform = async (step: Step, target: Model): Promise<boolean> => {
    let name = stateName
    try {
      if (step.kind === 'state') {
        const { entities, assets } = target
        await writeAtomic(stateFile, toJson(assets.length === 0 ? { entities } : { entities, assets }))
        synced = { ...synced, entities, assets }
      } else if (step.kind === 'definition') {
        const { definition } = step
        const file = definitionFiles?.get(definition.id) ?? path.join(DEFINITIONS_FOLDER, `${definition.id}.json`)
        name = displayName(file)
        await mkdir(definitionsFolder, { recursive: true })
        await writeAtomic(
          path.join(folder, file),
          toJson({ id: definition.id, label: definition.label, fields: definition.fields }),
        )
        definitionFiles?.set(definition.id, file)
        disk = applyStep({ ...synced, definitions: disk }, step, target).definitions
        synced = { ...synced, definitions: disk }
      } else {
        const file = definitionFiles?.get(step.id) ?? path.join(DEFINITIONS_FOLDER, `${step.id}.json`)
        name = displayName(file)
        await rm(path.join(folder, file), { force: true })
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

  const write = async () => {
    writeQueued = false
    await windowReads
    const store = current()
    if (checked?.store === store && checked.disk === disk) {
      return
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
    if (early.length === 0 && late.length === 0 && stateStep.length === 0) {
      checked = { store, disk }
      return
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
    const job: Job = { known, done: 0 }
    activeJob = job
    jobVersion += 1
    try {
      for (const [index, step] of steps.entries()) {
        if (!(await perform(step, store))) {
          if (index < earlySteps.length) {
            if (!held) {
              log(
                `wishem: the definitions of the store differ from the files in definitions, so ${STATE_FILE} is not written`,
              )
              held = true
            }
            checked = { store, disk }
          }
          return
        }
        job.done += 1
        jobVersion += 1
      }
      if (held) {
        log('wishem: the definitions of the store are equal to the files in definitions again')
        held = false
      }
      checked = { store, disk }
    } finally {
      activeJob = undefined
      jobVersion += 1
    }
  }

  const requestWrite = () => {
    if (!writeQueued) {
      writeQueued = true
      enqueue(write)
    }
  }

  writer.subscribe((event) => {
    if (event.type === 'applied') {
      requestWrite()
    }
  })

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

  const observe = (target: string, onName?: (name: string | null) => void) => {
    const created = watch(target, { recursive: false }, (_event, name) => {
      if (!closed) {
        onName?.(name)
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

  /** Attaches the watcher again after the start. A failure goes to `onWatchError`. */
  const rewatchDefinitions = () => {
    try {
      watchDefinitions()
    } catch (error) {
      reportWatchError(error instanceof Error ? error : new Error(String(error)))
    }
  }

  return {
    watch: () => {
      // Watches by name, so a replaced `state.json` stays watched.
      folderWatcher = observe(folder, (name) => {
        if (name === DEFINITIONS_FOLDER || name == null) {
          rewatchDefinitions()
        }
      })
      watchDefinitions()
      // Picks up a change made between the first read and the start of the watch.
      scheduleRead(true)
    },
    close: () => {
      closing ??= (async () => {
        closed = true
        clearTimeout(timer)
        folderWatcher?.close()
        definitionsWatcher?.close()
        let seen: [Promise<void>, Promise<void>]
        do {
          seen = [queue, windowReads]
          await Promise.all(seen)
        } while (seen[0] !== queue || seen[1] !== windowReads)
        if (!sameDefinitionList(current().definitions, disk)) {
          log('wishem: the process stops, and the model folder does not hold the last changes of the store')
        }
        files.close()
        writer.close()
      })()
      return closing
    },
  }
}
