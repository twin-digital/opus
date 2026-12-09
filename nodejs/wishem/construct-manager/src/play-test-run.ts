import { storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, FieldValue, Model } from '@thrashplay/wishem-core'
import type { Input, InputProblem, Port } from '@thrashplay/wishem-hub'
import type { PlayTestStep } from './play-test-step.js'

const DEFAULT_LIMIT_MS = 60_000
const DEFAULT_STEP_WAIT_MS = 5000
const DEFAULT_TICK_MS = 50
const MAX_FAULTS = 20

/**
 * The part of a launched construct that a play-test uses. `LaunchedConstruct` meets it.
 */
export interface PlayTestConstruct {
  readonly input: Port
  /**
   * Resolves with a message when the construct ended with no call of `close()`.
   */
  readonly ended: Promise<string>
  close(): Promise<void>
}

/**
 * Starts the construct of one play-test. `ProductConstructLauncher` meets it.
 */
export type PlayTestLauncher = (
  start: { id: string; model: Model; running: false; bytes?: ByteIndexPart; playTest: { input: string } },
  hooks?: { onLine?: (line: string) => void },
) => Promise<PlayTestConstruct>

/**
 * A component of the construct of a play-test, in the form of a component of `query`.
 */
export interface PlayTestValue {
  id: string
  entity: string
  type: string
  typeLabel: string
  enabled: boolean
  fields: { id: string; label: string; value: FieldValue }[]
}

/**
 * The result of a play-test. The step `0` is the start of the construct.
 */
export interface PlayTestResult {
  construct: string
  start: PlayTestValue[]
  steps: (
    | { step: number; kind: 'set' | 'send'; ok: true }
    | { step: number; kind: 'advance'; ok: true; time: { ticks: number; now: number }; values: PlayTestValue[] }
  )[]
  faults: { step: number; script: string; event: string; entity: string; component: string; message: string }[]
  tasks: { step: number; component: string; script: string; event: string }[]
  stopped?: { step: number; reason: 'refused' | 'faults' | 'limit' | 'ended'; text: string; problems?: InputProblem[] }
}

export interface RunPlayTestOptions {
  launch: PlayTestLauncher
  start: { id: string; model: Model; bytes?: ByteIndexPart; input: string }
  steps: readonly PlayTestStep[]
  /**
   * The IDs of the components whose values the result gives.
   */
  read: readonly string[]
  /**
   * An abort rejects the run with the reason of the signal, and closes the construct.
   */
  signal?: AbortSignal
  onLine?: (line: string) => void
  /**
   * The limit of one run, in ms from the end of the launch. Default 60000.
   */
  limitMs?: number
  /**
   * The limit of the wait for one input, in ms. Default 5000.
   */
  stepWaitMs?: number
}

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
 * The reason that a run ends early.  */
class Stop extends Error {
  readonly reason: NonNullable<PlayTestResult['stopped']>['reason']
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

/**
 * Runs the steps in a construct that started, and gives the result.
 */
const runSteps = async (
  construct: PlayTestConstruct,
  id: string,
  steps: readonly PlayTestStep[],
  read: readonly string[],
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
  const values = () => valuesOf(input.read().store as Model, read)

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
    for (const item of steps) {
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
    if (!(error instanceof Stop)) {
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
 * The value items of the components of `read` that the entities of the model have, in the order of `read`.
 */
export const valuesOf = (model: Model, read: readonly string[]): PlayTestValue[] =>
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
 * Launches a construct for the play-test, runs the steps, and closes the construct.
 * Rejects only at an abort of `signal`. A launch error, a limit, and the end of the construct give `{ ok: false, text }`
 * or a `stopped` result.
 */
export const runPlayTest = async (
  options: RunPlayTestOptions,
): Promise<{ ok: true; result: PlayTestResult } | { ok: false; text: string }> => {
  const { launch, start, steps, read, signal, onLine } = options
  let construct: PlayTestConstruct
  try {
    construct = await launch(
      {
        id: start.id,
        model: start.model,
        running: false,
        ...(start.bytes === undefined ? {} : { bytes: start.bytes }),
        playTest: { input: start.input },
      },
      { ...(onLine === undefined ? {} : { onLine }) },
    )
  } catch (error) {
    return { ok: false, text: messageOf(error) }
  }
  const controller = new AbortController()
  const abort = () => {
    controller.abort(signal?.reason)
  }
  if (signal?.aborted === true) {
    abort()
  } else {
    signal?.addEventListener('abort', abort, { once: true })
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
    const result = await runSteps(construct, start.id, steps, read, stepWaitMs, controller.signal, checkLimit)
    return { ok: true, result }
  } catch (error) {
    if (signal?.aborted === true) {
      throw error
    }
    return { ok: false, text: messageOf(error) }
  } finally {
    clearTimeout(limit)
    signal?.removeEventListener('abort', abort)
    await construct.close().catch((error: unknown) => {
      onLine?.(messageOf(error))
    })
  }
}
