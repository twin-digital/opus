import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import type { StepLimit } from './classes.js'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'

/**
 * The last step that one undo removes.
 */
export interface ChangeStep {
  kind: 'change' | 'wish'
  /**
   * The last input of the step.
   */
  seq: number
  first: number
  source: string
  label: string
  /**
   * With `kind: 'wish'`: the ID of the wish.
   */
  wish?: string
}

/**
 * The step that one redo restores.
 */
export interface RedoStep {
  /**
   * The undo rewind.
   */
  seq: number
  target: number
  label: string
}

/**
 * The pending or last undo or redo. `seq` is the `seq` of the input `changes/undo` or `changes/redo`, and `step` is the
 * `seq` of `last` or of `next`.
 */
export interface ChangeAction {
  kind: 'undo' | 'redo'
  seq: number
  step: number
  status: 'pending' | 'done' | 'refused'
  problem?: string
  rewind?: number
}

export interface ChangesPart {
  last?: ChangeStep
  limit?: StepLimit
  next?: RedoStep
  action?: ChangeAction
}

export type ChangesReport =
  | { kind: 'state'; last?: ChangeStep; limit?: StepLimit; next?: RedoStep }
  | { kind: 'undo' | 'redo'; seq: number; step: number; status: 'done' | 'refused'; problem?: string; rewind?: number }

type Fields = Record<string, unknown>

const LIMITS: readonly string[] = ['start', 'packages', 'result', 'wish', 'record', 'group']

const MAX_LABEL = 60

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value)

const refuse = (message: string, path?: readonly (string | number)[]): never => {
  throw new InputRefusedError([path ? { message, path } : { message }])
}

const parseStep = (value: unknown): ChangeStep | undefined => {
  if (!isFields(value)) {
    return undefined
  }
  const { kind, seq, first, source, label, wish } = value
  if (
    (kind !== 'change' && kind !== 'wish') ||
    !isInteger(seq) ||
    !isInteger(first) ||
    typeof source !== 'string' ||
    typeof label !== 'string' ||
    (kind === 'wish' && typeof wish !== 'string')
  ) {
    return undefined
  }
  return { kind, seq, first, source, label, ...(kind === 'wish' ? { wish: wish as string } : {}) }
}

const parseNext = (value: unknown): RedoStep | undefined => {
  if (!isFields(value)) {
    return undefined
  }
  const { seq, target, label } = value
  return isInteger(seq) && isInteger(target) && typeof label === 'string' ? { seq, target, label } : undefined
}

const parseState = (payload: Fields): ChangesReport | undefined => {
  const { last, limit, next } = payload
  const parsedLast = last === undefined ? undefined : parseStep(last)
  const parsedNext = next === undefined ? undefined : parseNext(next)
  if (
    (last !== undefined && parsedLast === undefined) ||
    (next !== undefined && parsedNext === undefined) ||
    (limit !== undefined && (typeof limit !== 'string' || !LIMITS.includes(limit)))
  ) {
    return undefined
  }
  return {
    kind: 'state',
    ...(parsedLast === undefined ? {} : { last: parsedLast }),
    ...(limit === undefined ? {} : { limit: limit as StepLimit }),
    ...(parsedNext === undefined ? {} : { next: parsedNext }),
  }
}

const parseReport = (payload: unknown): ChangesReport | undefined => {
  if (!isFields(payload)) {
    return undefined
  }
  if (payload.kind === 'state') {
    return parseState(payload)
  }
  const { kind, seq, step, status, problem, rewind } = payload
  if (
    (kind !== 'undo' && kind !== 'redo') ||
    !isInteger(seq) ||
    !isInteger(step) ||
    (status !== 'done' && status !== 'refused') ||
    (problem !== undefined && typeof problem !== 'string') ||
    (rewind !== undefined && !isInteger(rewind))
  ) {
    return undefined
  }
  return {
    kind,
    seq,
    step,
    status,
    ...(problem === undefined ? {} : { problem }),
    ...(rewind === undefined ? {} : { rewind }),
  }
}

const SEQ_PATH = ['payload', 'seq']

const applyAction = (part: ChangesPart, input: RecordedInput): ChangesPart => {
  const undo = input.type === 'changes/undo'
  const seq = (input.payload as { seq?: unknown } | null)?.seq
  if (!isInteger(seq)) {
    return refuse('The seq of the change is not correct.', SEQ_PATH)
  }
  const target = undo ? part.last : part.next
  if (target === undefined) {
    return refuse(undo ? 'There is no change to undo.' : 'There is no change to redo.', SEQ_PATH)
  }
  if (undo && part.last?.kind === 'wish') {
    return refuse('The last step is a wish. Undo it with agent/undo.', SEQ_PATH)
  }
  if (target.seq !== seq) {
    return refuse(undo ? 'The last change is not the same now.' : 'The next change is not the same now.', SEQ_PATH)
  }
  if (part.action?.status === 'pending') {
    return refuse('An action is pending.', SEQ_PATH)
  }
  return { ...part, action: { kind: undo ? 'undo' : 'redo', seq: input.seq, step: target.seq, status: 'pending' } }
}

const checkGroup = (input: RecordedInput): void => {
  const message = 'The group mark is not correct.'
  if (!isFields(input.payload)) {
    refuse(message, ['payload'])
    return
  }
  const { open, label } = input.payload
  if (typeof open !== 'boolean') {
    refuse(message, ['payload', 'open'])
  }
  const wrong =
    open === true ?
      label !== undefined && (typeof label !== 'string' || label.length < 1 || label.length > MAX_LABEL)
    : label !== undefined
  if (wrong) {
    refuse(message, ['payload', 'label'])
  }
}

const applyReport = (part: ChangesPart, input: RecordedInput): ChangesPart => {
  if (input.source !== CHANGE_RUNNER_ID) {
    return refuse('Only the change subsystem can report a change.')
  }
  const report = parseReport(input.payload)
  if (report === undefined) {
    return refuse('The report is not correct.', ['payload'])
  }
  if (report.kind === 'state') {
    const { kind: _kind, ...state } = report
    return { ...state, ...(part.action === undefined ? {} : { action: part.action }) }
  }
  const { ...action } = report
  return { ...part, action }
}

/**
 * The model subsystem `changes`. Its part holds the last step of the undo (`last`), the reason that the undo stops
 * (`limit`), the next step of the redo (`next`), and the pending or last action (`action`). Only the source
 * `change-runner` can send `changes/report`.
 */
export const createChangeList = (): ModelSubsystem<ChangesPart> => ({
  id: CHANGES_ID,
  inputs: ['changes/undo', 'changes/redo', 'changes/group', 'changes/report'],
  initial: {},
  apply: (part, input) => {
    switch (input.type) {
      case 'changes/undo':
      case 'changes/redo':
        return applyAction(part, input)
      case 'changes/group':
        checkGroup(input)
        return part
      default:
        return applyReport(part, input)
    }
  },
})

export const changesInputs = {
  /**
   * The input `changes/undo`. `seq` is the `seq` of `last`.
   */
  undo: (seq: number): Input => ({ type: 'changes/undo', payload: { seq } }),
  /**
   * The input `changes/redo`. `seq` is the `seq` of `next`.
   */
  redo: (seq: number): Input => ({ type: 'changes/redo', payload: { seq } }),
  /**
   * The input `changes/group`. An open mark and the next close mark of one source group its change inputs in one step.
   */
  group: (mark: { open: true; label?: string } | { open: false }): Input => ({
    type: 'changes/group',
    payload: mark,
  }),
  /**
   * The input `changes/report`. Only the source `change-runner` can send it.
   */
  report: (payload: ChangesReport): Input => ({ type: 'changes/report', payload }),
}
