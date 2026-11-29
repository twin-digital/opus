import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { ModelError, validateModel } from '@thrashplay/wishem-core'
import type { Model, Problem } from '@thrashplay/wishem-core'
import { startProductConstruct } from '@thrashplay/wishem-construct-manager/product-construct'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { createStaticFiles } from './static-files.js'

export const DEFAULT_PORT = 4770
const KILL_AFTER_MS = 5000

export interface ProductProcessOptions {
  /** The folder of the build. */
  root: string
  /** Default 4770. */
  port?: number
  paused?: boolean
  /** The program and the arguments before `--` of the application. */
  godot?: { command: string; args: readonly string[] }
  /** The scripts of the product. Default: none. */
  scripts?: readonly LoadedScript[]
  /** The time in milliseconds between SIGTERM and SIGKILL for the Godot application. Default 5000. */
  killAfterMs?: number
  log?: (line: string) => void
}

export interface ProductProcess {
  pageUrl?: string
  linkUrl: string
  /** Resolves when the Godot application ends, with its exit code. Absent with no Godot. */
  godotEnded?: Promise<number>
  /** Stops Godot, the clock, the hub, and the server. Gives the same promise on each call. */
  close(): Promise<void>
}

export type ProductProcessErrorReason = 'manifest' | 'no-godot' | 'godot-start'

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

interface GodotRun {
  child: ChildProcess
  ended: Promise<number>
  /** Sends SIGTERM, then SIGKILL after `killAfterMs`. Resolves when the program ended. */
  stop(): Promise<void>
}

const startGodot = async (
  command: string,
  args: readonly string[],
  log: (line: string) => void,
  killAfterMs: number,
): Promise<GodotRun> => {
  const child = spawn(command, [...args], { stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise<void>((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('error', reject)
  }).catch((error: unknown) => {
    throw new ProductProcessError(
      'godot-start',
      `cannot start Godot: ${error instanceof Error ? error.message : String(error)}`,
    )
  })
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', log)
  }
  let stopping = false
  const ended = new Promise<number>((resolve) => {
    child.once('close', (code) => {
      if (!stopping) {
        log(`wishem: the Godot application ended (exit code ${String(code ?? 1)})`)
      }
      resolve(code ?? 1)
    })
  })
  return {
    child,
    ended,
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) {
        await ended
        return
      }
      stopping = true
      child.kill('SIGTERM')
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
      }, killAfterMs)
      try {
        await ended
      } finally {
        clearTimeout(timer)
      }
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
  if (options.godot !== undefined && !manifest.godot) {
    throw new ProductProcessError('no-godot', 'this build has no Godot application')
  }
  const model = await readModel(root, log)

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

  let godot: GodotRun | undefined
  if (options.godot !== undefined) {
    try {
      godot = await startGodot(
        options.godot.command,
        ['--main-pack', join(root, 'godot', 'product.pck'), ...options.godot.args, '--', '--link', construct.linkUrl],
        log,
        options.killAfterMs ?? KILL_AFTER_MS,
      )
    } catch (error) {
      await construct.close()
      throw error
    }
    log(`wishem: Godot runs in the process ${String(godot.child.pid)}`)
  }

  let closing: Promise<void> | undefined
  return {
    ...(pageUrl === undefined ? {} : { pageUrl }),
    linkUrl: construct.linkUrl,
    ...(godot === undefined ? {} : { godotEnded: godot.ended }),
    close: () => {
      closing ??= (async () => {
        try {
          await godot?.stop()
        } finally {
          await construct.close()
        }
      })()
      return closing
    },
  }
}
