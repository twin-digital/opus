import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import { liveInputs } from '../runner/undo.js'
import { AGENT_ID } from '../wishes/ids.js'
import type { AgentPart } from '../wishes/wish-list.js'
import { changesInputs } from './change-list.js'
import type { ChangeAction, ChangesPart, ChangeStep, RedoStep } from './change-list.js'
import type { StepLimit } from './classes.js'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import { lastStep } from './last-step.js'
import type { FoundStep } from './last-step.js'
import { nextStep } from './next-step.js'
import { createNames } from './step-label.js'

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

interface View {
  last?: ChangeStep
  limit?: StepLimit
  next?: RedoStep
}

const sameView = (a: View, b: View): boolean =>
  JSON.stringify([a.last ?? null, a.limit ?? null, a.next ?? null]) ===
  JSON.stringify([b.last ?? null, b.limit ?? null, b.next ?? null])

/**
 * Attaches the input `change-runner` and the output `change-runner-reader` to the hub. The runner reports `last`,
 * `limit`, and `next` of the part `changes`, and it sends one `hub/rewind` for each `changes/undo` and `changes/redo`
 * that the part holds as pending. Throws when an ID is in use.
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

  const names = createNames()

  const partOf = (): ChangesPart => reader.read()[CHANGES_ID] as ChangesPart

  const wishRuns = (): boolean => {
    const agent = reader.read()[AGENT_ID] as AgentPart | undefined
    return agent?.wishes.some((entry) => entry.status === 'running' || entry.status === 'stopping') ?? false
  }

  const stepOf = (found: FoundStep): ChangeStep => ({
    kind: found.kind,
    seq: found.seq,
    first: found.first,
    source: found.source,
    label: names.labelOf(found, reader.read()),
    ...(found.kind === 'wish' ? { wish: found.wish } : {}),
  })

  /**
   * The step of the undo, the limit that stops it, and the step of the redo, from the live inputs of the record.
   */
  const viewNow = (): View => {
    const record = hub.record()
    const start = hub.recordStart().seq
    names.see(reader.read())
    const found = lastStep(liveInputs(record), start)
    const next = nextStep(record, start)
    let redo: RedoStep | undefined
    if (next !== undefined) {
      const at = lastStep(liveInputs(record.filter((entry) => entry.seq <= next.target)), start).step
      redo = { seq: next.seq, target: next.target, label: at === undefined ? 'the last undo' : stepOf(at).label }
    }
    return {
      ...(found.step === undefined ? {} : { last: stepOf(found.step) }),
      ...(found.limit === undefined ? {} : { limit: found.limit }),
      ...(redo === undefined ? {} : { next: redo }),
    }
  }

  const reportState = async (): Promise<void> => {
    if (closed) {
      return
    }
    const view = viewNow()
    if (sameView(view, partOf())) {
      return
    }
    const result = await input.submit(changesInputs.report({ kind: 'state', ...view }))
    if (!result.ok) {
      log(`wishem: changes: the report was refused: ${problemsOf(result)}`)
    }
  }

  const reportAction = async (
    action: ChangeAction,
    result: { status: 'done'; rewind: number } | { status: 'refused'; problem: string },
  ): Promise<void> => {
    if (closed) {
      return
    }
    const sent = await input.submit(
      changesInputs.report({ kind: action.kind, seq: action.seq, step: action.step, ...result }),
    )
    if (!sent.ok) {
      log(`wishem: changes: the report was refused: ${problemsOf(sent)}`)
    }
  }

  const handleAction = async (recorded: RecordedInput): Promise<void> => {
    const { action } = partOf()
    if (closed || action?.status !== 'pending' || action.seq !== recorded.seq) {
      return
    }
    const undo = action.kind === 'undo'
    const refuse = (problem: string): Promise<void> => reportAction(action, { status: 'refused', problem })
    if (wishRuns()) {
      await refuse(`Stop the wish before you ${action.kind} a change.`)
      return
    }
    const record = hub.record()
    const start = hub.recordStart().seq
    const step = undo ? lastStep(liveInputs(record), start).step : undefined
    const next = undo ? undefined : nextStep(record, start)
    if (undo ? step?.seq !== action.step : next?.seq !== action.step) {
      await refuse(undo ? 'The last change is not the same now.' : 'The next change is not the same now.')
      return
    }
    const rewind = await input.submit(
      step === undefined ?
        hubInputs.rewind((next as { target: number }).target, { step: 'redo' })
      : hubInputs.rewind(step.first - 1, { step: 'undo', redo: recorded.seq - 1 }),
    )
    if (!rewind.ok) {
      await refuse(problemsOf(rewind))
      return
    }
    log(`wishem: changes: ${undo ? 'undid' : 'redid'} the change ${action.step}`)
    await reportAction(action, { status: 'done', rewind: rewind.seq })
  }

  const handle = async (recorded: RecordedInput): Promise<void> => {
    if (recorded.type === 'changes/undo' || recorded.type === 'changes/redo') {
      await handleAction(recorded)
    }
    await reportState()
  }

  const start = async (): Promise<void> => {
    const { action } = partOf()
    if (action?.status === 'pending') {
      await reportAction(action, { status: 'refused', problem: 'The workbench restarted.' })
    }
    await reportState()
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
