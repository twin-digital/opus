import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import { liveInputs } from '../runner/undo.js'
import { AGENT_ID } from '../wishes/ids.js'
import type { AgentPart } from '../wishes/wish-list.js'
import { changesInputs } from './change-list.js'
import type { ChangesPart, ChangeStep } from './change-list.js'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import { lastStep } from './last-step.js'

/**
 * The ID of the output port of the change runner.
 */
export const CHANGE_RUNNER_READER_ID = 'change-runner-reader'

export interface ChangeUndoOptions {
  hub: Hub
  /**
   * Gets each line for the terminal. Default: `console.log`.
   */
  log?: (line: string) => void
}

export interface ChangeUndoRunner {
  /**
   * Ends the chain of the runner. The runner sends no input after it. It gives the same promise on each call.
   */
  close(): Promise<void>
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const problemsOf = (result: Extract<SubmitResult, { ok: false }>): string =>
  result.problems.length === 0 ? result.reason : result.problems.map((problem) => problem.message).join('; ')

const sameStep = (a: ChangeStep | undefined, b: ChangeStep | undefined): boolean =>
  a === undefined || b === undefined ?
    a === b
  : a.seq === b.seq &&
    a.first === b.first &&
    a.source === b.source &&
    a.items.length === b.items.length &&
    a.items.every((item, index) => item === b.items[index])

/**
 * Attaches the input `change-runner` and the output `change-runner-reader` to the hub. The runner reports the last
 * change that no wish made, and it sends one `hub/rewind` for each `changes/undo` that the part holds as pending.
 * Throws when an ID is in use.
 */
export const attachChangeUndo = (options: ChangeUndoOptions): ChangeUndoRunner => {
  const { hub } = options
  const log =
    options.log ??
    ((line: string): void => {
      console.log(line)
    })
  const input = hub.attach({ id: CHANGE_RUNNER_ID, kind: 'input' })
  let reader: Port
  try {
    reader = hub.attach({ id: CHANGE_RUNNER_READER_ID, kind: 'output' })
  } catch (error) {
    input.close()
    throw error
  }

  let chain: Promise<void> = Promise.resolve()
  let closed = false
  let closing: Promise<void> | undefined

  const partOf = (): ChangesPart => reader.read()[CHANGES_ID] as ChangesPart

  const stepNow = (): ChangeStep | undefined => lastStep(liveInputs(hub.record()), hub.recordStart().seq)

  const wishRuns = (): boolean => {
    const agent = reader.read()[AGENT_ID] as AgentPart | undefined
    return agent?.wishes.some((entry) => entry.status === 'running' || entry.status === 'stopping') ?? false
  }

  const reportLast = async (): Promise<void> => {
    const last = stepNow()
    if (closed || sameStep(last, partOf().last)) {
      return
    }
    const result = await input.submit(changesInputs.report({ kind: 'last', ...(last === undefined ? {} : { last }) }))
    if (!result.ok) {
      log(`wishem: changes: the report was refused: ${problemsOf(result)}`)
    }
  }

  const reportUndo = async (
    undo: { seq: number; step: number },
    result: { status: 'done'; rewind: number } | { status: 'refused'; problem: string },
  ): Promise<void> => {
    if (closed) {
      return
    }
    const sent = await input.submit(changesInputs.report({ kind: 'undo', seq: undo.seq, step: undo.step, ...result }))
    if (!sent.ok) {
      log(`wishem: changes: the report was refused: ${problemsOf(sent)}`)
    }
  }

  const handleUndo = async (recorded: RecordedInput): Promise<void> => {
    const { undo } = partOf()
    if (closed || undo?.status !== 'pending' || undo.seq !== recorded.seq) {
      return
    }
    const refuse = (problem: string): Promise<void> => reportUndo(undo, { status: 'refused', problem })
    if (wishRuns()) {
      await refuse('Stop the wish before you undo a change.')
      return
    }
    const step = stepNow()
    if (step?.seq !== undo.step) {
      await refuse('The last change is not the same now.')
      return
    }
    const rewind = await input.submit(hubInputs.rewind(step.first - 1))
    if (!rewind.ok) {
      await refuse(problemsOf(rewind))
      return
    }
    log(`wishem: changes: undid the change ${step.seq}`)
    await reportUndo(undo, { status: 'done', rewind: rewind.seq })
  }

  const handle = async (recorded: RecordedInput): Promise<void> => {
    if (recorded.type === 'changes/undo') {
      await handleUndo(recorded)
      return
    }
    await reportLast()
  }

  const start = async (): Promise<void> => {
    const { undo } = partOf()
    if (undo?.status === 'pending') {
      await reportUndo(undo, { status: 'refused', problem: 'The workbench restarted.' })
    }
    await reportLast()
  }

  const enqueue = (task: () => Promise<void>): void => {
    chain = chain.then(task).catch((error: unknown) => {
      log(`wishem: changes: ${messageOf(error)}`)
    })
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type !== 'applied' || event.input.type === 'changes/report') {
      return
    }
    const { input: recorded } = event
    enqueue(() => handle(recorded))
  })
  enqueue(start)

  return {
    close: () => {
      closing ??= (async () => {
        closed = true
        unsubscribe()
        await chain
        input.close()
        reader.close()
      })()
      return closing
    },
  }
}
