import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ModelError, validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model, Problem } from '@thrashplay/wishem-core'
import { startProductConstruct } from '@thrashplay/wishem-construct-manager/product-construct'
import { createModelBytesReader } from '@thrashplay/wishem-host-nodejs/model-files'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs/read-model-folder'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { createStaticFiles } from './static-files.js'

export const DEFAULT_PORT = 4770

export interface ProductProcessOptions {
  /** The folder of the build. */
  root: string
  /** Default 4770. */
  port?: number
  paused?: boolean
  /** The scripts of the product. Default: none. */
  scripts?: readonly LoadedScript[]
  log?: (line: string) => void
}

export interface ProductProcess {
  pageUrl?: string
  linkUrl: string
  /** Stops the clock, the hub, and the server. Gives the same promise on each call. */
  close(): Promise<void>
}

export type ProductProcessErrorReason = 'manifest' | 'bytes'

/** An error with a message for the end user. */
export class ProductProcessError extends Error {
  readonly reason: ProductProcessErrorReason

  constructor(reason: ProductProcessErrorReason, message: string) {
    super(message)
    this.name = 'ProductProcessError'
    this.reason = reason
  }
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

/** The entries of `bytes.json`, or `undefined` when the build has no such file. */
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
  const bytes = await readByteEntries(root)
  const readBytes = await createModelBytesReader({
    folder: join(root, 'model'),
    model,
    bytesFolder: join(root, 'bytes'),
  })

  log(`wishem: product ${manifest.name}`)
  log(`wishem: ${describeCounts(model)}`)
  const paused = options.paused === true
  if (paused) {
    log('wishem: the time of the product starts paused')
  }

  const pageHandler = manifest.page ? createStaticFiles(join(root, 'page')) : undefined
  const construct = await startProductConstruct({
    id: 'product',
    model,
    ...(bytes === undefined ? {} : { bytes }),
    readBytes,
    scripts: options.scripts ?? [],
    onFaultLine: (line) => {
      log(`wishem: ${line}`)
    },
    running: !paused,
    port: options.port ?? DEFAULT_PORT,
    stepMs: manifest.stepMs,
    ...(pageHandler === undefined ? {} : { handleRequest: pageHandler }),
    onError: (error) => {
      log(`wishem: a listener failed: ${error instanceof Error ? error.message : String(error)}`)
    },
  })

  const pageUrl = manifest.page ? `${construct.url}/` : undefined
  if (pageUrl !== undefined) {
    log(`wishem: page at ${pageUrl}`)
  }
  log(`wishem: link at ${construct.linkUrl}`)

  let closing: Promise<void> | undefined
  return {
    ...(pageUrl === undefined ? {} : { pageUrl }),
    linkUrl: construct.linkUrl,
    close: () => (closing ??= construct.close()),
  }
}
