import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { RUN_HELD_MESSAGE } from '@thrashplay/wishem-construct-manager'
import { isCodeFileName, isModelLoaded, PRODUCT_LOAD_ID } from '@thrashplay/wishem-core'
import type { ByteIndexPart, CodePart, Model } from '@thrashplay/wishem-core'
import { runPlayTest } from '@thrashplay/wishem-construct-manager/node'
import { SESSION_CLOSED } from './change.js'
import type { PlayTestArgs } from './schemas.js'
import type { PlayTestOptions, PlayTestResult, PlayTestRunner, Tool, ToolContext } from './types.js'

export const CANNOT_RUN = 'This workbench cannot run a play-test.'
export const BUSY = 'A play-test runs. Call playTest again after it ends.'
const NOT_WRITTEN = 'The script files of the product are not written yet. Call playTest again.'
const DEFAULT_FILES_LIMIT_MS = 5000
const FILES_POLL_MS = 50
const MAX_TICKS = 10_000

/**
 * Tells whether the script files of the folder are the `scripts/` entries of the code part, with the same texts.
 */
const holdsCode = async (folder: string, part: CodePart): Promise<boolean> => {
  try {
    const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return []
      }
      throw error
    })
    const files = entries.filter((entry) => entry.isFile() && isCodeFileName('scripts', entry.name))
    if (files.length !== Object.keys(part).filter((path) => path.startsWith('scripts/')).length) {
      return false
    }
    for (const { name } of files) {
      if ((await readFile(join(folder, name), 'utf8')) !== part[`scripts/${name}`]) {
        return false
      }
    }
    return true
  } catch {
    // A file can change during the read.
    return false
  }
}

/**
 * Waits until the product scripts folder holds the code of the state. Gives `false` after the limit.
 * Gives `true` at once with no scripts folder or no code part.
 */
const filesWritten = async (context: ToolContext, limitMs: number, signal: AbortSignal): Promise<boolean> => {
  const folder = context.folders.product?.scripts
  const deadline = performance.now() + limitMs
  for (;;) {
    const part = context.port.read()[context.codeParts.product] as CodePart | undefined
    const written = folder === undefined || part === undefined || (await holdsCode(folder, part))
    signal.throwIfAborted()
    if (written || performance.now() >= deadline) {
      return written
    }
    // An abort ends the delay, and the next check throws.
    await delay(FILES_POLL_MS, undefined, { signal }).catch(() => undefined)
  }
}

/**
 * The end of a run: the result, or the text of an error.
 */
export type PlayTestRun = { ok: true; result: PlayTestResult } | { ok: false; text: string }

/**
 * Waits for the script files, runs the steps in a new construct, and closes the construct.
 */
const launchAndRun = async (
  context: ToolContext,
  options: PlayTestOptions,
  id: string,
  model: Model,
  args: PlayTestArgs,
  controller: AbortController,
): Promise<PlayTestRun> => {
  const bytes = context.port.read()[context.byteIndexes.product] as ByteIndexPart | undefined
  try {
    if (!(await filesWritten(context, options.filesLimitMs ?? DEFAULT_FILES_LIMIT_MS, controller.signal))) {
      return { ok: false, text: NOT_WRITTEN }
    }
    const run = await runPlayTest({
      launch: options.launch,
      start: { id, model, input: context.wish, ...(bytes === undefined ? {} : { bytes }) },
      steps: args.steps,
      read: args.read,
      signal: controller.signal,
      onLine: (line) => {
        options.onLine?.(id, line)
      },
      ...(options.limitMs === undefined ? {} : { limitMs: options.limitMs }),
      ...(options.stepWaitMs === undefined ? {} : { stepWaitMs: options.stepWaitMs }),
    })
    if (!run.ok) {
      return run
    }
    return context.isOpen() ? run : { ok: false, text: SESSION_CLOSED }
  } catch (error) {
    return { ok: false, text: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * The error of the arguments that the schema does not find, or `undefined`.
 */
const argumentProblem = (model: Model, { steps, read }: PlayTestArgs): string | undefined => {
  const components = new Set(model.entities.flatMap((entity) => entity.components.map((component) => component.id)))
  const unknown = read.find((id) => !components.has(id))
  if (unknown !== undefined) {
    return `The product has no component of an entity with the ID ${unknown}.`
  }
  const ticks = steps.reduce((sum, item) => sum + ('advance' in item ? item.advance.ticks : 0), 0)
  return ticks > MAX_TICKS ? `The steps have ${ticks} ticks. The limit is ${MAX_TICKS}.` : undefined
}

export const createPlayTestRunner = (options: PlayTestOptions): PlayTestRunner => ({ options, count: 0 })

/**
 * Stops the play-test that runs, and waits until its construct is closed. Never rejects.
 */
export const closePlayTest = async ({ running }: PlayTestRunner): Promise<void> => {
  running?.stop()
  await running?.done.catch(() => undefined)
}

/**
 * Runs the steps in a new construct of the product, one run at a time for the tool server. Gives an error result when
 * a run is active, when the session is closed, or when the launch fails.
 */
export const startRun = (context: ToolContext, runner: PlayTestRunner, model: Model, args: PlayTestArgs) => {
  if (runner.running !== undefined) {
    return Promise.resolve<PlayTestRun>({ ok: false, text: BUSY })
  }
  if (!context.isOpen()) {
    return Promise.resolve<PlayTestRun>({ ok: false, text: SESSION_CLOSED })
  }
  const controller = new AbortController()
  const stop = () => {
    controller.abort(new Error(SESSION_CLOSED))
  }
  void context.whenClosed.then(stop)
  runner.count += 1
  const id = `play-test-${runner.count}`
  const done = launchAndRun(context, runner.options, id, model, args, controller).finally(() => {
    runner.running = undefined
  })
  runner.running = { stop, done }
  return done
}

/**
 * Tells whether the product model on the disk is not loaded, so that no play-test can run.
 */
export const isProductHeld = (context: ToolContext): boolean => !isModelLoaded(context.port.read()[PRODUCT_LOAD_ID])

/**
 * Runs the steps in a new construct of the authored product, and changes nothing in the project.
 */
export const playTest: Tool<PlayTestArgs> = async (context, args) => {
  const runner = context.playTest
  const model = context.port.read()[context.stores.product] as Model | undefined
  if (runner === undefined || model === undefined) {
    return { ok: false, text: CANNOT_RUN }
  }
  if (isProductHeld(context)) {
    return { ok: false, text: RUN_HELD_MESSAGE }
  }
  const problem = argumentProblem(model, args)
  if (problem !== undefined) {
    return { ok: false, text: problem }
  }
  const run = await startRun(context, runner, model, args)
  return run.ok ? { ok: true, value: { ...run.result } } : run
}
