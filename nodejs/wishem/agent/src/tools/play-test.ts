import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { isCodeFileName, storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, CodePart, Model } from '@thrashplay/wishem-core'
import type { Input, InputProblem } from '@thrashplay/wishem-hub'
import { SESSION_CLOSED } from './change.js'
import type { PlayTestArgs } from './schemas.js'
import type {
  PlayTestConstruct,
  PlayTestOptions,
  PlayTestResult,
  PlayTestRunner,
  PlayTestValue,
  Tool,
  ToolContext,
  ToolResult,
} from './types.js'

const CANNOT_RUN = 'This workbench cannot run a play-test.'
const BUSY = 'A play-test runs. Call playTest again after it ends.'
const NOT_WRITTEN = 'The script files of the product are not written yet. Call playTest again.'
const DEFAULT_FILES_LIMIT_MS = 5000
const FILES_POLL_MS = 50
const MAX_TICKS = 10_000
const MAX_FAULTS = 20
const DEFAULT_LIMIT_MS = 60_000
const DEFAULT_STEP_WAIT_MS = 5000
const DEFAULT_TICK_MS = 50

/**
 * The fields of the part `time` of the construct that a play-test reads.
 */
interface TimeState {
  ticks: number
  now: number
  stepMs?: number
}

/**
 * The fields of the part `update` of the construct that a play-test reads.
 */
interface UpdateState {
  begun: boolean
  fault: (Omit<PlayTestResult['faults'][number], 'step'> & { seq: number }) | null
  marks: readonly { seq: number; component: string; script: string; event: { type: string } }[]
}

/**
 * The reason that a run ends early. The reason `closed` is the close of the session.
 */
class Stop extends Error {
  readonly reason: NonNullable<PlayTestResult['stopped']>['reason'] | 'closed'
  readonly problems: InputProblem[] | undefined

  constructor(reason: Stop['reason'], message: string, problems?: InputProblem[]) {
    super(message)
    this.reason = reason
    this.problems = problems
  }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * Waits for a promise, and rejects with the reason of the signal when it aborts first.
 */
const abortable = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const abort = () => {
      reject(signal.reason as Error)
    }
    if (signal.aborted) {
      abort()
    } else {
      signal.addEventListener('abort', abort, { once: true })
    }
    void promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', abort)
    })
  })

const valuesOf = (model: Model, read: readonly string[]): PlayTestValue[] =>
  read.flatMap((id) =>
    model.entities.flatMap((entity) =>
      entity.components
        .filter((component) => component.id === id)
        .map((component) => {
          const definition = model.definitions.find((candidate) => candidate.id === component.type)
          return {
            id,
            entity: entity.id,
            type: component.type,
            typeLabel: definition?.label ?? component.type,
            enabled: component.enabled,
            fields: (definition?.fields ?? [])
              .filter((field) => field.id in component.fields)
              .map((field) => ({ id: field.id, label: field.label, value: component.fields[field.id] })),
          }
        }),
    ),
  )

/**
 * Runs the steps in a construct that started, and gives the result. Throws `Stop` for a close of the session.
 */
const runSteps = async (
  construct: PlayTestConstruct,
  id: string,
  args: PlayTestArgs,
  stepWaitMs: number,
  signal: AbortSignal,
  checkLimit: () => void,
): Promise<PlayTestResult> => {
  const { input } = construct
  const result: PlayTestResult = { construct: id, start: [], steps: [], faults: [], tasks: [] }
  const seenFaults = new Set<number>()
  const seenMarks = new Set<string>()
  let step = 0
  let applied = 0

  const update = () => input.read().update as UpdateState
  const time = () => input.read().time as TimeState
  const values = () => valuesOf(input.read().store as Model, args.read)

  /**
   * Waits until `check` is true, with its own limit.
   */
  const until = async (check: () => boolean): Promise<void> => {
    let unsubscribe: () => void = () => undefined
    let timer: NodeJS.Timeout | undefined
    try {
      await abortable(
        new Promise<void>((resolve, reject) => {
          if (check()) {
            resolve()
            return
          }
          unsubscribe = input.subscribe((event) => {
            if (event.type === 'applied' && check()) {
              resolve()
            }
          })
          timer = setTimeout(() => {
            reject(new Stop('ended', `The play-test construct did not apply step ${step}.`))
          }, stepWaitMs)
        }),
        signal,
      )
    } finally {
      unsubscribe()
      clearTimeout(timer)
    }
  }

  /**
   * The end of a construct can come after the rejection of a submit, and has the better message.
   */
  const rejected = async (error: unknown): Promise<never> => {
    let timer: NodeJS.Timeout | undefined
    try {
      await abortable(
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, stepWaitMs)
        }),
        signal,
      )
    } finally {
      clearTimeout(timer)
    }
    throw new Stop('ended', messageOf(error))
  }

  const submit = async (item: Input): Promise<void> => {
    checkLimit()
    signal.throwIfAborted()
    const sent = await abortable(input.submit(item), signal).catch(rejected)
    if (!sent.ok) {
      if (sent.reason === 'not-running') {
        return rejected(new Error('The play-test construct stopped.'))
      }
      throw new Stop('refused', `The hub refused step ${step}.`, sent.problems)
    }
    await until(() => applied >= sent.seq)
  }

  /**
   * Keeps the task marks and the faults of the last input, and resumes after each fault.
   */
  const settle = async (): Promise<void> => {
    for (;;) {
      await until(() => {
        const { begun, fault } = update()
        return fault === null ? begun : !seenFaults.has(fault.seq)
      })
      const { fault, marks } = update()
      for (const { seq, component, script, event } of marks) {
        const key = `${seq} ${component}`
        if (!seenMarks.has(key)) {
          seenMarks.add(key)
          result.tasks.push({ step, component, script, event: event.type })
        }
      }
      if (fault === null) {
        return
      }
      seenFaults.add(fault.seq)
      const { script, event, entity, component, message } = fault
      result.faults.push({ step, script, event, entity, component, message })
      if (result.faults.length === MAX_FAULTS) {
        throw new Stop('faults', `The play-test had ${MAX_FAULTS} faults.`)
      }
      await submit({ type: 'update/resume' })
    }
  }

  const send = async (item: Input): Promise<void> => {
    await submit(item)
    await settle()
  }

  const unsubscribe = input.subscribe((event) => {
    if (event.type === 'applied') {
      applied = event.input.seq
    }
  })
  try {
    await settle()
    result.start = values()
    for (const item of args.steps) {
      step += 1
      if ('set' in item) {
        await send(storeInputs('store').setField(item.set))
        result.steps.push({ step, kind: 'set', ok: true })
      } else if ('send' in item) {
        await send({ type: 'update/send', payload: item.send })
        result.steps.push({ step, kind: 'send', ok: true })
      } else {
        const ms = time().stepMs ?? DEFAULT_TICK_MS
        for (let tick = 0; tick < item.advance.ticks; tick += 1) {
          await send({ type: 'time/advance', payload: { ms } })
        }
        const { ticks, now } = time()
        result.steps.push({ step, kind: 'advance', ok: true, time: { ticks, now }, values: values() })
      }
    }
  } catch (error) {
    if (!(error instanceof Stop) || error.reason === 'closed') {
      throw error
    }
    const { reason, message: text, problems } = error
    result.stopped = { step, reason, text, ...(problems === undefined ? {} : { problems }) }
  } finally {
    unsubscribe()
  }
  return result
}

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
 * Launches the construct of one play-test, runs the steps, and closes the construct.
 */
const launchAndRun = async (
  context: ToolContext,
  options: PlayTestOptions,
  id: string,
  model: Model,
  args: PlayTestArgs,
  controller: AbortController,
): Promise<ToolResult> => {
  const bytes = context.port.read()[context.byteIndexes.product] as ByteIndexPart | undefined
  const onLine = (line: string) => {
    options.onLine?.(id, line)
  }
  let construct: PlayTestConstruct
  try {
    if (!(await filesWritten(context, options.filesLimitMs ?? DEFAULT_FILES_LIMIT_MS, controller.signal))) {
      return { ok: false, text: NOT_WRITTEN }
    }
    construct = await options.launch(
      {
        id,
        model,
        running: false,
        ...(bytes === undefined ? {} : { bytes }),
        playTest: { input: context.wish },
      },
      { onLine },
    )
  } catch (error) {
    return { ok: false, text: messageOf(error) }
  }
  const limitMs = options.limitMs ?? DEFAULT_LIMIT_MS
  const deadline = performance.now() + limitMs
  const expire = () => {
    controller.abort(new Stop('limit', `The play-test took more than ${limitMs} ms.`))
  }
  const limit = setTimeout(expire, limitMs)
  // Submits that settle in microtasks do not let the timer fire.
  const checkLimit = () => {
    if (performance.now() >= deadline) {
      expire()
    }
  }
  void construct.ended.then((text) => {
    controller.abort(new Stop('ended', text))
  })
  try {
    const stepWaitMs = options.stepWaitMs ?? DEFAULT_STEP_WAIT_MS
    const result = await runSteps(construct, id, args, stepWaitMs, controller.signal, checkLimit)
    return context.isOpen() ? { ok: true, value: { ...result } } : { ok: false, text: SESSION_CLOSED }
  } catch (error) {
    return { ok: false, text: messageOf(error) }
  } finally {
    clearTimeout(limit)
    await construct.close().catch((error: unknown) => {
      onLine(messageOf(error))
    })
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
 * Runs the steps in a new construct of the authored product, and changes nothing in the project.
 */
export const playTest: Tool<PlayTestArgs> = (context, args) => {
  const runner = context.playTest
  const model = context.port.read()[context.stores.product] as Model | undefined
  if (runner === undefined || model === undefined) {
    return Promise.resolve({ ok: false, text: CANNOT_RUN })
  }
  const problem = argumentProblem(model, args)
  if (problem !== undefined || runner.running !== undefined) {
    return Promise.resolve({ ok: false, text: problem ?? BUSY })
  }
  if (!context.isOpen()) {
    return Promise.resolve({ ok: false, text: SESSION_CLOSED })
  }
  const controller = new AbortController()
  const stop = () => {
    controller.abort(new Stop('closed', SESSION_CLOSED))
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
