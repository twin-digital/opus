// The model subsystem of the export of a game. The page imports this file, so it uses no API of Node.js.
import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'

export const EXPORT_ID = 'export'
export const EXPORT_RUNNER_ID = 'export-runner'

export type ExportState =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly startSeq: number; readonly step: 'build' | 'electron' | 'zip' }
  | { readonly status: 'done'; readonly file: string }
  | { readonly status: 'failed'; readonly lines: readonly string[] }

export interface ExportPart {
  readonly state: ExportState
}

export type ExportReport =
  { startSeq: number; status: 'done'; file: string } | { startSeq: number; status: 'failed'; lines: string[] }

const START = `${EXPORT_ID}/start`
const STEP = `${EXPORT_ID}/step`
const REPORT = `${EXPORT_ID}/report`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const refuse = (message: string, path: (string | number)[]): never => {
  throw new InputRefusedError([{ message, path }])
}

const payloadOf = (input: RecordedInput): Record<string, unknown> =>
  isRecord(input.payload) ? input.payload : refuse('The payload is not an object', ['payload'])

/**
 * Gives the payload and the `startSeq` of an input that only the export runner sends.
 */
const runnerPayload = (input: RecordedInput) => {
  if (input.source !== EXPORT_RUNNER_ID) {
    return refuse(`Only the source "${EXPORT_RUNNER_ID}" reports an export`, ['source'])
  }
  const payload = payloadOf(input)
  const { startSeq } = payload
  if (typeof startSeq !== 'number' || !Number.isInteger(startSeq)) {
    return refuse('The startSeq is not an integer', ['payload', 'startSeq'])
  }
  return { payload, startSeq }
}

const isCurrent = (part: ExportPart, startSeq: number) =>
  part.state.status === 'running' && part.state.startSeq === startSeq

const start = (part: ExportPart, input: RecordedInput): ExportPart => {
  payloadOf(input)
  if (part.state.status === 'running') {
    return refuse('An export runs. One export runs at a time.', ['type'])
  }
  return { ...part, state: { status: 'running', startSeq: input.seq, step: 'build' } }
}

const step = (part: ExportPart, input: RecordedInput): ExportPart => {
  const { payload, startSeq } = runnerPayload(input)
  const { step: name } = payload
  if (name !== 'electron' && name !== 'zip') {
    return refuse('The step is not "electron" or "zip"', ['payload', 'step'])
  }
  return isCurrent(part, startSeq) ? { ...part, state: { status: 'running', startSeq, step: name } } : part
}

const reportedState = (payload: Record<string, unknown>): ExportState => {
  const { status, file, lines } = payload
  if (status === 'done') {
    return typeof file === 'string' ? { status, file } : refuse('The file is not a string', ['payload', 'file'])
  }
  if (status === 'failed') {
    if (!Array.isArray(lines)) {
      return refuse('The lines are not an array', ['payload', 'lines'])
    }
    const bad = lines.findIndex((line) => typeof line !== 'string')
    return bad === -1 ?
        { status, lines: [...(lines as string[])] }
      : refuse('The line is not a string', ['payload', 'lines', bad])
  }
  return refuse('The status is not "done" or "failed"', ['payload', 'status'])
}

const report = (part: ExportPart, input: RecordedInput): ExportPart => {
  const { payload, startSeq } = runnerPayload(input)
  const state = reportedState(payload)
  return isCurrent(part, startSeq) ? { ...part, state } : part
}

const handlers: Record<string, (part: ExportPart, input: RecordedInput) => ExportPart> = {
  [START]: start,
  [STEP]: step,
  [REPORT]: report,
}

/**
 * The model subsystem `export`. Its first part holds the state `idle`.
 */
export const createExportState = (): ModelSubsystem<ExportPart> => ({
  id: EXPORT_ID,
  inputs: Object.keys(handlers),
  initial: Object.freeze({ state: Object.freeze({ status: 'idle' as const }) }),
  apply: (part, input) => {
    const handler = Object.hasOwn(handlers, input.type) ? handlers[input.type] : undefined
    return handler === undefined ? refuse(`The part does not apply "${input.type}"`, ['type']) : handler(part, input)
  },
})

/**
 * The functions that make the inputs of the part `export`.
 */
export const exportInputs = {
  start: (): Input => ({ type: START, payload: {} }),
  step: (payload: { startSeq: number; step: 'electron' | 'zip' }): Input => ({ type: STEP, payload }),
  report: (payload: ExportReport): Input => ({ type: REPORT, payload }),
}
