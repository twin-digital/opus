import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import type { ChangeStep } from './last-step.js'

export type { ChangeStep } from './last-step.js'

/**
 * The undo of the last change. `seq` is the `seq` of the input `changes/undo`, and `step` is the `seq` of the step.
 */
export interface ChangeUndo {
  seq: number
  step: number
  status: 'pending' | 'done' | 'refused'
  problem?: string
  rewind?: number
}

export interface ChangesPart {
  last?: ChangeStep
  undo?: ChangeUndo
}

export type ChangesReport =
  | { kind: 'last'; last?: ChangeStep }
  | { kind: 'undo'; seq: number; step: number; status: 'done' | 'refused'; problem?: string; rewind?: number }

type Fields = Record<string, unknown>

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
  const { seq, first, source, items } = value
  if (
    !isInteger(seq) ||
    !isInteger(first) ||
    typeof source !== 'string' ||
    !Array.isArray(items) ||
    !(items as unknown[]).every((item) => typeof item === 'string')
  ) {
    return undefined
  }
  return { seq, first, source, items: [...(items as string[])] }
}

const parseReport = (payload: unknown): ChangesReport | undefined => {
  if (!isFields(payload)) {
    return undefined
  }
  if (payload.kind === 'last') {
    if (payload.last === undefined) {
      return { kind: 'last' }
    }
    const last = parseStep(payload.last)
    return last === undefined ? undefined : { kind: 'last', last }
  }
  const { seq, step, status, problem, rewind } = payload
  if (
    payload.kind !== 'undo' ||
    !isInteger(seq) ||
    !isInteger(step) ||
    (status !== 'done' && status !== 'refused') ||
    (problem !== undefined && typeof problem !== 'string') ||
    (rewind !== undefined && !isInteger(rewind))
  ) {
    return undefined
  }
  return {
    kind: 'undo',
    seq,
    step,
    status,
    ...(problem === undefined ? {} : { problem }),
    ...(rewind === undefined ? {} : { rewind }),
  }
}

const applyUndo = (part: ChangesPart, input: RecordedInput): ChangesPart => {
  const seq = (input.payload as { seq?: unknown } | null)?.seq
  const path = ['payload', 'seq']
  if (!isInteger(seq)) {
    return refuse('The seq of the change is not correct.', path)
  }
  if (part.last === undefined) {
    return refuse('There is no change to undo.', path)
  }
  if (part.last.seq !== seq) {
    return refuse('The last change is not the same now.', path)
  }
  if (part.undo?.status === 'pending') {
    return refuse('An undo is pending.', path)
  }
  return { ...part, undo: { seq: input.seq, step: part.last.seq, status: 'pending' } }
}

const applyReport = (part: ChangesPart, input: RecordedInput): ChangesPart => {
  if (input.source !== CHANGE_RUNNER_ID) {
    return refuse('Only the change subsystem can report a change.')
  }
  const report = parseReport(input.payload)
  if (report === undefined) {
    return refuse('The report is not correct.', ['payload'])
  }
  if (report.kind === 'last') {
    const { last: _last, ...rest } = part
    return report.last === undefined ? rest : { ...rest, last: report.last }
  }
  const { kind: _kind, ...undo } = report
  return { ...part, undo }
}

/**
 * The model subsystem `changes`. Its part holds the last change step that no wish made (`last`) and the pending or
 * last undo (`undo`). Only the source `change-runner` can send `changes/report`.
 */
export const createChangeList = (): ModelSubsystem<ChangesPart> => ({
  id: CHANGES_ID,
  inputs: ['changes/undo', 'changes/report'],
  initial: {},
  apply: (part, input) => (input.type === 'changes/undo' ? applyUndo(part, input) : applyReport(part, input)),
})

export const changesInputs = {
  /**
   * The input `changes/undo`. `seq` is the `seq` of `last`.
   */
  undo: (seq: number): Input => ({ type: 'changes/undo', payload: { seq } }),
  /**
   * The input `changes/report`. Only the source `change-runner` can send it.
   */
  report: (payload: ChangesReport): Input => ({ type: 'changes/report', payload }),
}
