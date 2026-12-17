import { existsSync, watch } from 'node:fs'
import path from 'node:path'
import type { FSWatcher } from 'node:fs'
import {
  assetFilesInputs,
  byteIndexInputs,
  isEqual,
  isModelLoaded,
  PRODUCT_ASSET_FILES_ID,
  PRODUCT_LOAD_ID,
  PRODUCT_LOADER_ID,
  storeInputs,
} from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model, Problem, ProblemList, ProductProblem } from '@thrashplay/wishem-core'
import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub, InputProblem, Port } from '@thrashplay/wishem-hub'
import { firstAssetPaths } from './asset-files.js'
import { createByteStore } from './byte-store.js'
import type { StoredBytes } from './byte-store.js'
import { describeCounts, formatProblem } from './format.js'
import type { ModelBytes } from './model-bytes.js'
import { HELD_MESSAGE, modelProblemRows } from './model-problems.js'
import { toAbsoluteSources } from './read-model-folder.js'
import { keepFiles, readModelState } from './read-product.js'
import type { ModelState } from './read-product.js'

export const PRODUCT_LOADER_READER_ID = 'product-loader-reader'

const PRODUCT_ID = 'product'
const PRODUCT_BYTES_ID = 'product-bytes'
const SETTLE_MS = 50
const HIDDEN_FOLDER = '.wishem'
const DEFINITIONS_FOLDER = 'definitions'
const NOT_CORRECT = 'the model of the product is not correct'

export interface ProductLoaderOptions {
  folder: string
  hub: Hub
  log: (line: string) => void
  problems?: ProblemList
  targets: () => readonly Model[]
  onLoaded: (first: { model: Model; bytes: ModelBytes }) => void
  onWatchError?: (error: Error) => void
  /**
   * For tests: called when each read ends, with its result.
   */
  onRead?: (result: 'held' | 'loaded' | 'refused') => void
  /**
   * For tests: called inside each read, after the files are read and before the result is applied. The read waits for
   * the promise.
   */
  beforeApply?: () => Promise<void>
}

export interface ProductLoader {
  /**
   * Starts the watch and the first read.
   */
  watch(): void
  readonly bytes: StoredBytes
  /**
   * Sets the bytes of the storage after the first load.
   */
  useBytes(bytes: StoredBytes): void
  /**
   * Stops the watch, waits for the running read, and closes the ports. Gives the same promise on each call.
   */
  close(): Promise<void>
}

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Holds the folder of a product model until its files are correct, and then loads it: the bytes, the model, and the
 * paths of the asset files. It writes no file of the folder, and it sends no input before a load.
 */
export const attachProductLoader = (options: ProductLoaderOptions): ProductLoader => {
  const { folder, hub, log } = options
  const files: Port = hub.attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
  let reader: Port
  try {
    reader = hub.attach({ id: PRODUCT_LOADER_READER_ID, kind: 'output' })
  } catch (error) {
    files.close()
    throw error
  }
  const hidden = createByteStore({ folder })
  const inputs = storeInputs(PRODUCT_ID)
  const bytesInputs = byteIndexInputs(PRODUCT_BYTES_ID)
  const definitionsFolder = path.join(folder, DEFINITIONS_FOLDER)

  let stored: StoredBytes | undefined
  let closed = false
  let closing: Promise<void> | undefined
  let first = true
  let timer: NodeJS.Timeout | undefined
  let running: Promise<void> | undefined
  let again = false
  let folderWatcher: FSWatcher | undefined
  let definitionsWatcher: FSWatcher | undefined
  // The rows of the last held read.
  let reported: readonly ProductProblem[] | undefined

  const isClosed = () => closed
  const wantsAgain = () => again
  const isLoaded = () => isModelLoaded(hub.read()[PRODUCT_LOAD_ID])

  const bytes: StoredBytes = {
    put: (data, putOptions) =>
      stored !== undefined && isLoaded() ? stored.put(data, putOptions) : Promise.reject(new Error(NOT_CORRECT)),
    ensure: (hash) => (stored !== undefined && isLoaded() ? stored.ensure(hash) : Promise.resolve(undefined)),
    read: (hash) => (stored ?? hidden).read(hash),
    fileOf: (asset, component, field) => stored?.fileOf(asset, component, field),
  }

  const heldRows = (problems: readonly Problem[], data: unknown): ProductProblem[] => [
    ...modelProblemRows({ problems, data, stays: false }),
    { severity: 'message', message: HELD_MESSAGE, source: 'model' },
  ]

  /**
   * Sets the rows of a held read. The lines print only when the rows changed.
   */
  const hold = async (problems: Problem[], data: unknown) => {
    const rows = heldRows(problems, data)
    const changed = reported === undefined || !isEqual(rows, reported)
    reported = rows
    if (changed) {
      toAbsoluteSources(problems, folder).forEach((problem) => {
        log(formatProblem(problem))
      })
      log('wishem: product: the product stays empty until its files are correct')
    }
    await options.problems?.set('model', rows)
  }

  const refusal = (problems: readonly InputProblem[]): Problem[] =>
    problems.map((problem) => ({ severity: 'error', message: problem.message, path: [] }))

  /**
   * The five steps of the load (D5). Gives `undefined` when the loader closed or the hub stopped.
   */
  const load = async (state: ModelState): Promise<'loaded' | 'refused' | undefined> => {
    const { model, bytes: found } = state
    if (model === undefined || found === undefined) {
      return undefined
    }
    const stop = (problems: Problem[]) => hold(problems, state.data).then(() => 'refused' as const)
    try {
      await keepFiles(folder, found)
    } catch (error) {
      return stop([{ severity: 'error', message: `the files cannot be kept: ${describeError(error)}`, path: [] }])
    }
    const index = (hub.read()[PRODUCT_BYTES_ID] ?? {}) as ByteIndexPart
    for (const [hash, entry] of Object.entries(found.entries)) {
      if (Object.hasOwn(index, hash)) {
        continue
      }
      if (isClosed()) {
        return undefined
      }
      const added = await files.submit(bytesInputs.add({ hash, ...entry }))
      if (!added.ok) {
        return added.reason === 'not-running' ? undefined : stop(refusal(added.problems))
      }
    }
    if (isClosed()) {
      return undefined
    }
    const replaced = await files.submit(inputs.replaceModel(model))
    if (!replaced.ok) {
      return replaced.reason === 'not-running' ? undefined : stop(refusal(replaced.problems))
    }
    if (isClosed()) {
      return undefined
    }
    await files.submit(assetFilesInputs(PRODUCT_ASSET_FILES_ID).set(firstAssetPaths(model, found)))
    reported = undefined
    toAbsoluteSources(state.warnings, folder).forEach((warning) => {
      log(formatProblem(warning))
    })
    await options.problems?.set('model', modelProblemRows({ problems: state.warnings, data: state.data, stays: false }))
    if (first) {
      first = false
      try {
        options.onLoaded({ model, bytes: found })
      } catch (error) {
        log(`wishem: product: cannot keep the model folder: ${describeError(error)}`)
      }
    }
    log(`wishem: product: the model is correct: ${describeCounts(model)}`)
    return 'loaded'
  }

  const readOnce = async () => {
    if (closed || isLoaded()) {
      return
    }
    try {
      const state = await readModelState(folder, { targets: options.targets() })
      await options.beforeApply?.()
      if (isClosed() || isLoaded()) {
        return
      }
      if (state.model === undefined || state.problems.length > 0) {
        await hold(state.problems, state.data)
        options.onRead?.('held')
        return
      }
      const result = await load(state)
      if (result !== undefined) {
        options.onRead?.(result)
      }
    } catch (error) {
      log(`wishem: product: cannot read the model: ${describeError(error)}`)
    }
  }

  /**
   * Runs one read at a time. A request during a read gives one more read after it.
   */
  const request = () => {
    if (closed) {
      return
    }
    if (running !== undefined) {
      again = true
      return
    }
    running = (async () => {
      try {
        do {
          again = false
          await readOnce()
        } while (wantsAgain() && !isClosed())
      } finally {
        running = undefined
      }
    })()
  }

  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(request, SETTLE_MS)
  }

  const reportWatchError = (error: Error) => {
    log(`wishem: product: the watch of the model folder stopped: ${error.message}`)
    options.onWatchError?.(error)
  }

  const observe = (target: string, onName?: (name: string | null) => void) => {
    const created = watch(target, { recursive: false }, (_event, name) => {
      if (closed || name === HIDDEN_FOLDER) {
        return
      }
      onName?.(name)
      schedule()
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

  const unsubscribe = reader.subscribe((event) => {
    if (event.type === 'applied' && event.input.type === REWIND_INPUT_TYPE && !isLoaded()) {
      request()
    }
  })

  return {
    bytes,
    useBytes: (value) => {
      stored = value
    },
    watch: () => {
      folderWatcher = observe(folder, (name) => {
        if (name === DEFINITIONS_FOLDER || name === null) {
          try {
            watchDefinitions()
          } catch (error) {
            reportWatchError(error instanceof Error ? error : new Error(String(error)))
          }
        }
      })
      watchDefinitions()
      request()
    },
    close: () => {
      closing ??= (async () => {
        closed = true
        clearTimeout(timer)
        folderWatcher?.close()
        definitionsWatcher?.close()
        unsubscribe()
        await running
        files.close()
        reader.close()
      })()
      return closing
    },
  }
}
