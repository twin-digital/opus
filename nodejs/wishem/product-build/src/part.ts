import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'

export const BUILD_ID = 'build'
export const BUILD_RUNNER_ID = 'build-runner'

export type BuildState =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly startSeq: number }
  | { readonly status: 'done'; readonly folder: string }
  | { readonly status: 'failed'; readonly lines: readonly string[] }

export interface BuildPart {
  /**
   * The name of the project folder, with no path.
   */
  readonly project: string
  readonly state: BuildState
}

export type BuildReport =
  { startSeq: number; status: 'done'; folder: string } | { startSeq: number; status: 'failed'; lines: string[] }

const START = `${BUILD_ID}/start`
const REPORT = `${BUILD_ID}/report`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const refuse = (message: string, path: (string | number)[]): never => {
  throw new InputRefusedError([{ message, path }])
}

const payloadOf = (input: RecordedInput): Record<string, unknown> =>
  isRecord(input.payload) ? input.payload : refuse('The payload is not an object', ['payload'])

const start = (part: BuildPart, input: RecordedInput): BuildPart => {
  payloadOf(input)
  if (part.state.status === 'running') {
    return refuse('A build runs. One build runs at a time.', ['type'])
  }
  return { ...part, state: { status: 'running', startSeq: input.seq } }
}

const reportedState = (payload: Record<string, unknown>): BuildState => {
  const { status, folder, lines } = payload
  if (status === 'done') {
    return typeof folder === 'string' ? { status, folder } : refuse('The folder is not a string', ['payload', 'folder'])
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

const report = (part: BuildPart, input: RecordedInput): BuildPart => {
  if (input.source !== BUILD_RUNNER_ID) {
    return refuse(`Only the source "${BUILD_RUNNER_ID}" reports a build`, ['source'])
  }
  const payload = payloadOf(input)
  const { startSeq } = payload
  if (typeof startSeq !== 'number' || !Number.isInteger(startSeq)) {
    return refuse('The startSeq is not an integer', ['payload', 'startSeq'])
  }
  const state = reportedState(payload)
  if (part.state.status !== 'running' || part.state.startSeq !== startSeq) {
    return part
  }
  return { ...part, state }
}

const handlers: Record<string, (part: BuildPart, input: RecordedInput) => BuildPart> = {
  [START]: start,
  [REPORT]: report,
}

/**
 * The model subsystem `build`. Its first part holds the project and the state `idle`.
 */
export const createBuildState = (options: { project: string }): ModelSubsystem<BuildPart> => ({
  id: BUILD_ID,
  inputs: Object.keys(handlers),
  initial: Object.freeze({ project: options.project, state: Object.freeze({ status: 'idle' as const }) }),
  apply: (part, input) => {
    const handler = Object.hasOwn(handlers, input.type) ? handlers[input.type] : undefined
    return handler === undefined ? refuse(`The part does not apply "${input.type}"`, ['type']) : handler(part, input)
  },
})

/**
 * The functions that make the inputs of the part `build`.
 */
export const buildInputs = {
  start: (): Input => ({ type: START, payload: {} }),
  report: (payload: BuildReport): Input => ({ type: REPORT, payload }),
}
