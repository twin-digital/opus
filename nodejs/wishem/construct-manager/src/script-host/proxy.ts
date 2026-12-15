import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { InputProblem, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { TASKS_ID, TASKS_RESULT, UPDATE_ID, UPDATE_RELOAD, UPDATE_RESUME, UPDATE_SEND } from '@thrashplay/wishem-update'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import type { ByteIndexPart } from '@thrashplay/wishem-core'
import type { CallResult } from './call-sync.js'
import type { ApplyRequest, HostReply, HostState } from './protocol.js'

const STORE_ID = 'store'
const TIME_ID = 'time'
const WORKBENCH_SCRIPTS = 'workbench scripts'
const NOT_RUNNING = 'The workbench script process is not running. Restart the workbench.'

export interface UpdateProxyOptions {
  /**
   * The part `update` of the script process at its start.
   */
  initial: UpdatePart
  /**
   * The input types of the update subsystem of the script process.
   */
  inputs: readonly string[]
  /**
   * The ID of the byte index. With it, the request holds its part.
   */
  byteIndex?: string
  /**
   * The IDs of the other stores. With them, the request holds the part of each store and its byte index `<ID>-bytes`.
   */
  targets?: readonly string[]
  /**
   * True for the source of an action of a person. With it, the request holds its result as `person`.
   */
  isPerson?: (source: string) => boolean
  /**
   * One synchronous call to the script process.
   */
  call: (request: ApplyRequest, limitMs: number) => CallResult<HostReply>
  /**
   * The limit of one call.
   */
  callTimeoutMs: number
  /**
   * Called one time, with the message of the failure, when the script process does not answer or ends.
   */
  onDown?: (message: string) => void
  /**
   * Called for each answer `refused`, before the proxy throws `InputRefusedError`.
   */
  onRefused?: (input: RecordedInput, problems: readonly InputProblem[]) => void
}

export interface UpdateProxy {
  /**
   * A model subsystem with the ID `update`.
   */
  readonly update: ModelSubsystem<UpdatePart>
  readonly state: 'running' | 'down'
  /**
   * The message of the failure, when `state` is `down`.
   */
  readonly failure: string | undefined
  /**
   * Sends the next new `update/reload` to `call`. When it gives a part, each later input goes to `call`, the proxy
   * calls `onSwitch`, and a replayed input from before the reload gets only its kept answer. Else the reload is refused
   * and the earlier call stays. Gives a function that cancels the switch.
   */
  switchAt(call: UpdateProxyOptions['call'], onSwitch?: () => void): () => void
  /**
   * Goes down at once, with no call, when the script process ended. Has no effect when the proxy is down.
   */
  ended(code: number | null, signal: string | null): void
}

const seconds = (ms: number): string => {
  const value = ms / 1000
  return `${value} second${value === 1 ? '' : 's'}`
}

const endText = (code: number | null, signal: string | null): string =>
  code === null ?
    `The workbench script process ended with the signal ${signal ?? 'unknown'}.`
  : `The workbench script process ended with the exit code ${code}.`

/**
 * The failed outcome of a `tasks/result` input, so that the entry of the task does not stay `working`.
 */
const taskOutcome = (input: RecordedInput, error: string): UpdatePart['taskResult'] | undefined => {
  const { payload } = input
  if (input.type !== TASKS_RESULT || typeof payload !== 'object' || payload === null) {
    return undefined
  }
  const { component, seq } = payload as { component?: unknown; seq?: unknown }
  return typeof component === 'string' && typeof seq === 'number' ?
      { seq, component, error, cycle: null, made: null }
    : undefined
}

const restartedText = (seq: number): string =>
  `The workbench script process started again. The input ${seq} has no kept answer.`

/**
 * The proxy of the update subsystem: one synchronous call for each input, and the kept answers after a failure or a
 * switch of the process.
 */
export const createUpdateProxy = (options: UpdateProxyOptions): UpdateProxy => {
  const answers = new WeakMap<RecordedInput, UpdatePart>()
  let highest = 0
  let failure: string | undefined
  let nextId = 1
  let call = options.call
  /**
   * The sequence number of the reload of the last switch.
   */
  let switchedAt = 0
  let pending: { call: UpdateProxyOptions['call']; onSwitch: (() => void) | undefined } | undefined

  const keep = (input: RecordedInput, part: UpdatePart): UpdatePart => {
    answers.set(input, part)
    highest = Math.max(highest, input.seq)
    return part
  }

  const refuse = () => new InputRefusedError([{ message: NOT_RUNNING }])

  /**
   * The part of an input that no handler ran for.
   */
  const faulted = (part: UpdatePart, input: RecordedInput, message: string): UpdatePart => {
    const fault = part.fault ?? {
      script: WORKBENCH_SCRIPTS,
      event: input.type,
      entity: '',
      component: '',
      message,
      seq: input.seq,
    }
    const outcome = taskOutcome(input, fault.message)
    return part.fault === fault && part.writes.length === 0 && part.marks.length === 0 && outcome === undefined ?
        part
      : { ...part, fault, writes: [], marks: [], ...(outcome === undefined ? {} : { taskResult: outcome }) }
  }

  const stateOf = (joined: Readonly<Record<string, unknown>>): HostState => ({
    store: joined[STORE_ID] as HostState['store'],
    ...(TIME_ID in joined ? { time: joined[TIME_ID] } : {}),
    ...(TASKS_ID in joined ? { tasks: joined[TASKS_ID] as TasksPart } : {}),
    ...(options.byteIndex !== undefined && options.byteIndex in joined ?
      { bytes: joined[options.byteIndex] as ByteIndexPart }
    : {}),
    ...Object.fromEntries(
      (options.targets ?? []).flatMap((id) =>
        [id, `${id}-bytes`].filter((part) => part in joined).map((part) => [part, joined[part]] as const),
      ),
    ),
  })

  const goDown = (message: string): string => {
    if (failure !== undefined) {
      return failure
    }
    failure = message
    options.onDown?.(message)
    return message
  }

  /**
   * The message of a call that gave no part and no refusal.
   */
  const failureText = (result: CallResult<HostReply>): string => {
    switch (result.kind) {
      case 'timed-out':
        return `The workbench script process did not answer in ${seconds(options.callTimeoutMs)}.`
      case 'ended':
        return endText(result.code, result.signal)
      case 'closed':
        return 'The workbench script process is closed.'
      case 'reply':
        return result.reply.type === 'error' ?
            result.reply.message
          : `The workbench script process gave the answer ${result.reply.type}.`
    }
  }

  const send = (
    to: UpdateProxyOptions['call'],
    part: UpdatePart,
    input: RecordedInput,
    joined: Readonly<Record<string, unknown>>,
  ): CallResult<HostReply> =>
    to(
      {
        id: nextId++,
        type: 'apply',
        part,
        input,
        state: stateOf(joined),
        ...(options.isPerson === undefined ? {} : { person: options.isPerson(input.source) }),
      },
      options.callTimeoutMs,
    )

  const refusedBy = (input: RecordedInput, problems: InputProblem[]): InputRefusedError => {
    options.onRefused?.(input, problems)
    return new InputRefusedError(problems)
  }

  /**
   * The reload of a switch. A failure of the new process does not take the proxy down.
   */
  const switchTo = (
    next: NonNullable<typeof pending>,
    part: UpdatePart,
    input: RecordedInput,
    joined: Readonly<Record<string, unknown>>,
  ): UpdatePart => {
    pending = undefined
    const result = send(next.call, part, input, joined)
    if (result.kind === 'reply' && (result.reply.type === 'part' || result.reply.type === 'same')) {
      call = next.call
      switchedAt = input.seq
      next.onSwitch?.()
      return keep(input, result.reply.type === 'part' ? result.reply.part : part)
    }
    if (result.kind === 'reply' && result.reply.type === 'refused') {
      throw refusedBy(input, result.reply.problems)
    }
    throw new InputRefusedError([{ message: failureText(result) }])
  }

  /**
   * Goes down. Gives the kept answer of the input, or keeps and gives a faulted part for an input with none.
   */
  const failed = (part: UpdatePart, input: RecordedInput, message: string): UpdatePart => {
    const first = goDown(message)
    return answers.get(input) ?? keep(input, faulted(part, input, first))
  }

  const update: ModelSubsystem<UpdatePart> = {
    id: UPDATE_ID,
    inputs: options.inputs,
    initial: options.initial,
    apply: (part, input, context) => {
      if (failure !== undefined) {
        const kept = answers.get(input)
        if (kept !== undefined) {
          return kept
        }
        if (input.seq < highest || input.type === UPDATE_SEND || input.type === UPDATE_RESUME) {
          throw refuse()
        }
        return keep(input, faulted(part, input, failure))
      }
      if (input.seq < switchedAt) {
        const kept = answers.get(input)
        if (kept === undefined) {
          throw new InputRefusedError([{ message: restartedText(input.seq) }])
        }
        return kept
      }
      if (pending !== undefined && input.type === UPDATE_RELOAD && input.seq > highest) {
        return switchTo(pending, part, input, context.read())
      }
      const result = send(call, part, input, context.read())
      if (result.kind === 'reply') {
        switch (result.reply.type) {
          case 'part':
            return keep(input, result.reply.part)
          case 'same':
            return keep(input, part)
          case 'refused':
            throw refusedBy(input, result.reply.problems)
        }
      }
      return failed(part, input, failureText(result))
    },
  }

  return {
    update,
    get state() {
      return failure === undefined ? 'running' : 'down'
    },
    get failure() {
      return failure
    },
    switchAt: (to, onSwitch) => {
      const next = { call: to, onSwitch }
      pending = next
      return () => {
        if (pending === next) {
          pending = undefined
        }
      }
    },
    ended: (code, signal) => {
      goDown(endText(code, signal))
    },
  }
}
