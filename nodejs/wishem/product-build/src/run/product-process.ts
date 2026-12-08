import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ModelError, validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model, Problem } from '@thrashplay/wishem-core'
import type { Port } from '@thrashplay/wishem-hub'
import { startProductConstruct } from '@thrashplay/wishem-construct-manager/product-construct'
import type { ReadBytes } from '@thrashplay/wishem-construct-manager/product-construct'
import { createModelBytesReader } from '@thrashplay/wishem-host-nodejs/model-files'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs/read-model-folder'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { taskWarnings } from '@thrashplay/wishem-scripts'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { TaskExecutor } from '@thrashplay/wishem-update'
import { PAGE_INPUT_SUFFIX, PAGE_VIEW_ID, PAGE_VIEW_SUFFIX, PROCESS_INPUT_ID } from '../link-ids.js'
import { createStaticFiles } from './static-files.js'
import type { TaskBytesStore } from './task-bytes.js'

export const DEFAULT_PORT = 4770

/**
 * The line that tells that the game waits for the player to press Start on the page.
 */
export const PLAYER_LINE = 'wishem: the game waits for Start on the page'

export interface ProductProcessOptions {
  /**
   * The folder of the build.
   */
  root: string
  /**
   * Default 4770.
   */
  port?: number
  /**
   * Start with the time stopped. Applies in each mode.
   */
  paused?: boolean
  /**
   * The Godot application draws this run. Default false.
   */
  godot?: boolean
  /**
   * The scripts of the product. Default: none.
   */
  scripts?: readonly LoadedScript[]
  log?: (line: string) => void
  /**
   * Runs the code of each task. With it, the construct attaches the task runner before `update/start`, and the
   * byte index starts empty when the build has no `bytes.json`. Default: no task runner.
   */
  execute?: TaskExecutor
  /**
   * The bytes that tasks put. With `execute`, the construct serves them from memory and gives the runner to the store.
   */
  taskBytes?: TaskBytesStore
  /**
   * For tests: `startProductConstruct` waits for it before `update/start`.
   */
  holdScriptsStart?: Promise<void>
}

export interface ProductProcess {
  pageUrl?: string
  linkUrl: string
  /**
   * Stops the clock, the hub, and the server. Gives the same promise on each call.
   */
  close(): Promise<void>
}

export type ProductProcessErrorReason = 'manifest' | 'bytes'

/**
 * An error with a message for the end user.
 */
export class ProductProcessError extends Error {
  readonly reason: ProductProcessErrorReason

  constructor(reason: ProductProcessErrorReason, message: string) {
    super(message)
    this.name = 'ProductProcessError'
    this.reason = reason
  }
}

interface TimeState {
  running?: boolean
}

interface ProductManifest {
  name: string
  stepMs: number
  page: boolean
  godot: boolean
}

const readManifest = async (root: string): Promise<ProductManifest> => {
  let value: unknown
  try {
    value = JSON.parse(await readFile(join(root, 'product.json'), 'utf8'))
  } catch (error) {
    throw new ProductProcessError(
      'manifest',
      `product.json cannot be read: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  const manifest = value as Partial<Record<keyof ProductManifest, unknown>> | null
  if (
    typeof manifest?.name !== 'string' ||
    typeof manifest.stepMs !== 'number' ||
    !(manifest.stepMs > 0) ||
    typeof manifest.page !== 'boolean' ||
    typeof manifest.godot !== 'boolean'
  ) {
    throw new ProductProcessError('manifest', 'product.json is not correct')
  }
  return manifest as unknown as ProductManifest
}

/**
 * The entries of `bytes.json`, or `undefined` when the build has no such file.
 */
const readByteEntries = async (root: string): Promise<ByteIndexPart | undefined> => {
  let text: string
  try {
    text = await readFile(join(root, 'bytes.json'), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw new ProductProcessError('bytes', `bytes.json cannot be read: ${(error as Error).message}`)
  }
  try {
    return JSON.parse(text) as ByteIndexPart
  } catch {
    throw new ProductProcessError('bytes', 'bytes.json is not correct')
  }
}

const readModel = async (root: string, log: (line: string) => void): Promise<Model> => {
  const folder = join(root, 'model')
  const read = await readModelFolder(folder)
  const checked = read.data === undefined ? undefined : validateModel(read.data)
  if (checked?.ok !== true) {
    const problems: Problem[] = checked === undefined ? read.problems : withSource(checked.problems, read)
    throw new ModelError(problems)
  }
  withSource(checked.warnings, read).forEach((warning) => {
    log(formatProblem(warning))
  })
  return checked.model
}

/**
 * The number of pages in a list of link subsystem IDs: a view and an input with the same 16 hexadecimal digits.
 */
const countPages = (ids: readonly string[]): number => {
  const set = new Set(ids)
  return ids.filter(
    (id) => PAGE_VIEW_ID.test(id) && set.has(`${id.slice(0, -PAGE_VIEW_SUFFIX.length)}${PAGE_INPUT_SUFFIX}`),
  ).length
}

/**
 * Follows the page count of the link. `takePause` tells if the time must pause now:
 * the last page closed, no page is open now, and the time runs.
 */
export const createPageTracker = () => {
  let pages = 0
  let lastPageClosed = false
  return {
    change: (ids: readonly string[]): void => {
      const count = countPages(ids)
      lastPageClosed ||= pages > 0 && count === 0
      pages = count
    },
    takePause: (running: boolean | undefined): boolean => {
      const pause = lastPageClosed && pages === 0 && running === true
      lastPageClosed = false
      return pause
    },
  }
}

/**
 * Starts the product construct of a build folder and serves its link and its page on one port of 127.0.0.1.
 * Rejects with a `ModelError` for a model that is not correct, with a `ProductProcessError`, or with the error of the listen
 * (for example `EADDRINUSE`). A rejection leaves no port, no timer, and no program.
 */
export const startProductProcess = async (options: ProductProcessOptions): Promise<ProductProcess> => {
  const { root } = options
  const log =
    options.log ??
    ((line: string) => {
      console.log(line)
    })
  const manifest = await readManifest(root)
  const model = await readModel(root, log)
  const bytes = (await readByteEntries(root)) ?? (options.execute === undefined ? undefined : {})
  const readFiles = await createModelBytesReader({
    folder: join(root, 'model'),
    model,
    bytesFolder: join(root, 'bytes'),
  })
  const { taskBytes } = options
  const readBytes: ReadBytes = async (hash) => taskBytes?.read(hash) ?? (await readFiles(hash))

  log(`wishem: product ${manifest.name}`)
  log(`wishem: ${describeCounts(model)}`)
  const paused = options.paused === true
  const playerMode = manifest.page && options.godot !== true
  if (paused) {
    log('wishem: the time of the product starts paused')
  }
  if (playerMode) {
    log(PLAYER_LINE)
  }
  taskWarnings(options.scripts ?? []).forEach((warning) => {
    log(`wishem: ${warning}`)
  })

  const tracker = createPageTracker()
  let stopped = false
  let pauser: Port | undefined
  const pauseWhenLastPageClosed = () => {
    if (pauser === undefined || stopped) {
      return
    }
    if (tracker.takePause((pauser.read().time as TimeState | undefined)?.running)) {
      pauser.submit({ type: 'time/set-running', payload: { running: false } }).catch(() => undefined)
    }
  }

  const pageHandler = manifest.page ? createStaticFiles(join(root, 'page')) : undefined
  const construct = await startProductConstruct({
    id: 'product',
    model,
    ...(bytes === undefined ? {} : { bytes }),
    readBytes,
    scripts: options.scripts ?? [],
    ...(options.execute === undefined ? {} : { execute: options.execute }),
    onFaultLine: (line) => {
      log(`wishem: ${line}`)
    },
    running: !paused && !playerMode,
    ...(options.holdScriptsStart === undefined ? {} : { holdScriptsStart: options.holdScriptsStart }),
    ...(playerMode ?
      {
        onLinkSubsystems: (ids: readonly string[]) => {
          tracker.change(ids)
          pauseWhenLastPageClosed()
        },
      }
    : {}),
    port: options.port ?? DEFAULT_PORT,
    stepMs: manifest.stepMs,
    ...(pageHandler === undefined ? {} : { handleRequest: pageHandler }),
    onError: (error) => {
      log(`wishem: a listener failed: ${error instanceof Error ? error.message : String(error)}`)
    },
  })

  if (construct.tasks !== undefined) {
    taskBytes?.attach(construct.tasks, readFiles)
  }

  if (playerMode) {
    pauser = construct.hub.attach({ id: PROCESS_INPUT_ID, kind: 'input' })
    pauseWhenLastPageClosed()
  }

  const pageUrl = manifest.page ? `${construct.url}/` : undefined
  if (pageUrl !== undefined) {
    log(`wishem: page at ${pageUrl}`)
  }
  log(`wishem: link at ${construct.linkUrl}`)

  let closing: Promise<void> | undefined
  return {
    ...(pageUrl === undefined ? {} : { pageUrl }),
    linkUrl: construct.linkUrl,
    close: () => {
      stopped = true
      pauser?.close()
      return (closing ??= construct.close())
    },
  }
}
