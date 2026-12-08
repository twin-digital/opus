import { constructInputs, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { TASKS_STOP } from '@thrashplay/wishem-core'
import type { Input, SubmitResult } from '@thrashplay/wishem-hub'
import type { InputPort, PortReader } from '@thrashplay/wishem-renderer-react'
import { SEND_INPUT } from '@thrashplay/wishem-scripts'

const CONSTRUCT = 'play'
const WAIT_MS = 5000

/**
 * The last `constructs/send` of `play` that the construct manager reports.
 */
export const lastSendOf = (port: PortReader) =>
  (port.read().constructs as ConstructList | undefined)?.constructs[CONSTRUCT]?.lastSend

/**
 * Waits until `lastSend` has this sequence number or a larger one, for at most 5 seconds.
 */
export const waitForSend = (port: PortReader, seq: number): Promise<ReturnType<typeof lastSendOf>> =>
  new Promise((resolve) => {
    const done = (): boolean => {
      const last = lastSendOf(port)
      if (last && last.seq >= seq) {
        finish(last)
        return true
      }
      return false
    }
    const timer = setTimeout(() => {
      finish(undefined)
    }, WAIT_MS)
    const unsubscribe = port.subscribe(() => {
      done()
    })
    function finish(value: ReturnType<typeof lastSendOf>) {
      clearTimeout(timer)
      unsubscribe()
      resolve(value)
    }
    done()
  })

/**
 * The text of a result that is not accepted.
 */
export const reasonOf = (result: NonNullable<ReturnType<typeof lastSendOf>>['result']): string => {
  if (result.ok) {
    return ''
  }
  if (result.reason === 'error') {
    return result.message
  }
  return result.problems[0]?.message ?? result.reason
}

export interface StageInputOptions {
  /**
   * The input port of the page. With no value, each input is `not-permitted`.
   */
  input: InputPort | undefined
  /**
   * The port of the workbench, which reads the part `constructs`.
   */
  port: PortReader
  /**
   * Called once for each input that the stage refuses because its type is not `update/send` or `tasks/stop`.
   */
  onRefused?: () => void
}

const refuse = (reason: Extract<SubmitResult, { ok: false }>['reason']): SubmitResult => ({
  ok: false,
  reason,
  problems: [],
})

/**
 * The input port of the stage. It accepts only `update/send` and `tasks/stop`, sends each to `play`, and gives the result of the construct.
 */
export const createStageInput = ({ input, port, onRefused }: StageInputOptions): InputPort => ({
  submit: async (message: Input): Promise<SubmitResult> => {
    if (message.type !== SEND_INPUT && message.type !== TASKS_STOP) {
      onRefused?.()
      return refuse('not-permitted')
    }
    if (!input) {
      return refuse('not-permitted')
    }
    const sent = await input.submit(constructInputs.send(CONSTRUCT, message))
    if (!sent.ok) {
      return sent
    }
    const last = await waitForSend(port, sent.seq)
    if (last?.seq !== sent.seq) {
      return { ok: false, reason: 'invalid', problems: [{ message: 'The product gave no answer.' }] }
    }
    const { result } = last
    if (result.ok) {
      return result
    }
    return result.reason === 'error' ?
        { ok: false, reason: 'invalid', problems: [{ message: result.message }] }
      : result
  },
})
