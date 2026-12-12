import { hubInputs, REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub, Port, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import type { AdapterEvent, AdapterResult, AgentAdapter, WishRequest } from '../adapters/types.js'
import { SYSTEM_PROMPT_FILE } from '../system-prompt.js'
import type { ToolServer, WishSession } from '../tool-server.js'
import { AGENT_ID, AGENT_RUNNER_ID } from '../wishes/ids.js'
import { agentInputs } from '../wishes/wish-list.js'
import type {
  AgentPart,
  AgentProblem,
  UndoEntry,
  UndoReport,
  WishEntry,
  WishPayload,
  WishReport,
  WishStatus,
} from '../wishes/wish-list.js'
import { liveInputs, planUndo } from './undo.js'
import { wishTimes } from './times.js'
import type { TurnTime, WishTimes } from './times.js'

/**
 * The ID of the output port of the agent subsystem.
 */
export const AGENT_RUNNER_READER_ID = 'agent-runner-reader'

/**
 * The time limit of a wish.
 */
export const WISH_TIME_LIMIT_MS = 15 * 60 * 1000

/**
 * The time that a package request waits for the designer: 10 minutes.
 */
export const APPROVAL_LIMIT_MS = 10 * 60 * 1000

export const TIME_PROBLEM =
  'The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.'

export const REWOUND_PROBLEM = 'The wish stopped because the workbench went back to an earlier point.'

export interface AgentOptions {
  hub: Hub
  tools: ToolServer
  adapter: AgentAdapter
  /**
   * The time limit of a wish. Default: 15 minutes.
   */
  timeoutMs?: number
  /**
   * The time that a package request waits for the designer. Default: 10 minutes.
   */
  approvalLimitMs?: number
  /**
   * Gets each line for the terminal. Default: `console.log`.
   */
  log?: (line: string) => void
  /**
   * Gets the time record of each wish that reached the adapter, after the end report. A throw or a rejection gives one
   * terminal line and does not change the wish.
   */
  onTimes?: (times: WishTimes) => void | Promise<void>
}

export interface AgentRunner {
  /**
   * Stops the running wish, waits for the adapter, and sends no input. It gives the same promise on each call.
   */
  close(): Promise<void>
}

type Reason = 'stop' | 'time' | 'rewound' | 'close'

interface Run {
  wish: string
  controller: AbortController
  session: WishSession
  reason?: Reason
  /**
   * The adapter returned, so no request starts a timer.
   */
  ending?: boolean
  /**
   * The timer of the time limit of the wish. It is off while a request waits.
   */
  wishTimer?: NodeJS.Timeout
  /**
   * The start of the running wish timer.
   */
  wishTimerStart: number
  /**
   * The time that the wish may still run.
   */
  left: number
  /**
   * The `seq` of the waiting request and its timer.
   */
  requestSeq?: number
  requestTimer?: NodeJS.Timeout
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const problemsOf = (result: Extract<SubmitResult, { ok: false }>): string =>
  result.problems.length === 0 ? result.reason : result.problems.map((problem) => problem.message).join('; ')

const isRunning = (entry: WishEntry): boolean => entry.status === 'running' || entry.status === 'stopping'

const reportOf = (entry: WishEntry): WishReport => ({
  kind: 'wish',
  wish: entry.wish,
  status: entry.status,
  tools: entry.tools,
  changes: entry.changes,
  ...(entry.reply === undefined ? {} : { reply: entry.reply }),
  ...(entry.answer === undefined ? {} : { answer: entry.answer }),
  ...(entry.problem === undefined ? {} : { problem: entry.problem }),
  ...(entry.times === undefined ? {} : { times: entry.times }),
  ...(entry.undone === undefined ? {} : { undone: entry.undone }),
})

const undoReportOf = (entry: UndoEntry & { status: 'done' | 'refused' }): UndoReport => ({
  kind: 'undo',
  seq: entry.seq,
  wish: entry.wish,
  includeLater: entry.includeLater,
  status: entry.status,
  ...(entry.problem === undefined ? {} : { problem: entry.problem }),
  ...(entry.rewind === undefined ? {} : { rewind: entry.rewind }),
  ...(entry.later === undefined ? {} : { later: entry.later }),
  ...(entry.laterSeqs === undefined ? {} : { laterSeqs: entry.laterSeqs }),
})

const wishKey = (report: WishReport): string =>
  JSON.stringify([
    report.status,
    report.tools,
    report.changes,
    report.reply ?? null,
    report.answer ?? null,
    report.problem ? [report.problem.code, report.problem.message] : null,
    report.times ?? null,
    report.undone ?? null,
  ])

const undoKey = (undo: Omit<UndoReport, 'kind' | 'entry' | 'status'> & { status: string }): string =>
  JSON.stringify([
    undo.seq,
    undo.wish,
    undo.includeLater,
    undo.status,
    undo.problem ?? null,
    undo.rewind ?? null,
    undo.later ?? null,
    undo.laterSeqs ?? null,
  ])

const MAX_TURN_ROWS = 2000

const seconds = (ms: number): string => (ms / 1000).toFixed(1)

const timesText = ({ totals }: WishTimes): string =>
  `total ${seconds(totals.totalMs)} s, model ${seconds(totals.modelMs)} s, tools ${seconds(totals.toolMs)} s, checks ${seconds(totals.checkMs)} s, ${String(totals.calls)} calls, ${String(totals.turns)} turns`

const changesText = (count: number): string => `${String(count)} ${count === 1 ? 'change' : 'changes'}`

/**
 * Attaches `agent-runner` and `agent-runner-reader` to the hub. The subsystem runs each `agent/wish` through the
 * adapter, reports the tools and the end, stops a wish for `agent/stop`, the time limit, and a rewind, and does
 * `agent/undo`. Throws when an ID is in use.
 */
export const attachAgent = (options: AgentOptions): AgentRunner => {
  const { hub, tools, adapter } = options
  const log =
    options.log ??
    ((line: string): void => {
      console.log(line)
    })
  const timeoutMs = options.timeoutMs ?? WISH_TIME_LIMIT_MS
  const approvalLimitMs = options.approvalLimitMs ?? APPROVAL_LIMIT_MS
  const input = hub.attach({ id: AGENT_RUNNER_ID, kind: 'input' })
  let reader: Port
  try {
    reader = hub.attach({ id: AGENT_RUNNER_READER_ID, kind: 'output' })
  } catch (error) {
    input.close()
    throw error
  }

  const known = new Map<string, WishReport>()
  let knownUndo: UndoReport | undefined
  let run: Run | undefined
  let chain: Promise<void> = Promise.resolve()
  let closed = false
  const isClosed = (): boolean => closed
  let closing: Promise<void> | undefined

  const partOf = (): AgentPart => reader.read()[AGENT_ID] as AgentPart

  for (const entry of partOf().wishes) {
    if (!isRunning(entry)) {
      known.set(entry.wish, reportOf(entry))
    }
  }
  const first = partOf().undo
  if (first !== undefined && first.status !== 'pending') {
    knownUndo = undoReportOf({ ...first, status: first.status })
  }

  const hasEntry = (wish: string): boolean => partOf().wishes.some((entry) => entry.wish === wish)

  /**
   * Sends one report. A wish report for an entry that the part lacks is dropped.
   */
  const send = async (report: WishReport | UndoReport): Promise<void> => {
    if (closed) {
      return
    }
    let sent = report
    if (report.kind === 'wish' && !hasEntry(report.wish)) {
      known.delete(report.wish)
      return
    }
    if (report.kind === 'undo' && report.entry !== undefined && !hasEntry(report.entry.wish)) {
      const { entry: _entry, ...rest } = report
      sent = rest
    }
    const result = await input.submit(agentInputs.report(sent))
    if (!result.ok) {
      log(`wishem: agent: the report was refused: ${problemsOf(result)}`)
      return
    }
    if (sent.kind === 'wish') {
      known.set(sent.wish, sent)
    } else {
      const { entry, kept, kind: _kind, ...undo } = sent
      knownUndo = { kind: 'undo', ...undo }
      if (entry !== undefined) {
        known.set(entry.wish, entry)
      }
      for (const item of kept ?? []) {
        known.set(item.wish, reportOf(item))
      }
    }
  }

  const changesOf = (entry: WishEntry): number =>
    liveInputs(hub.record()).filter(
      (recorded) => recorded.source === entry.wish && recorded.seq > entry.seq && !recorded.type.startsWith('agent/'),
    ).length

  const startWishTimer = (current: Run): void => {
    current.wishTimerStart = Date.now()
    current.wishTimer = setTimeout(
      () => {
        abort('time')
      },
      Math.max(current.left, 0),
    )
  }

  /**
   * Clears the timer of the request of a run and starts the timer of the wish again with the time that is left.
   */
  const clearRequest = (current: Run): void => {
    if (current.requestSeq === undefined) {
      return
    }
    clearTimeout(current.requestTimer)
    current.requestSeq = undefined
    current.requestTimer = undefined
    if (current.reason === undefined) {
      startWishTimer(current)
    }
  }

  /**
   * Pauses the time limit of the wish and starts the limit of the request.
   */
  const startRequest = (current: Run, seq: number): void => {
    if (current.requestSeq !== undefined || current.reason !== undefined || current.ending) {
      return
    }
    clearTimeout(current.wishTimer)
    current.left -= Date.now() - current.wishTimerStart
    current.requestSeq = seq
    current.requestTimer = setTimeout(() => {
      void input.submit(agentInputs.approve({ wish: current.wish, seq, answer: 'expired' })).catch((error: unknown) => {
        log(`wishem: agent: ${messageOf(error)}`)
      })
    }, approvalLimitMs)
  }

  /**
   * Stops the running wish: closes its session first, then aborts the adapter.
   */
  const abort = (reason: Reason): void => {
    const current = run
    if (current === undefined || current.reason !== undefined) {
      return
    }
    current.reason = reason
    clearRequest(current)
    void current.session.close()
    current.controller.abort()
  }

  const fail = async (entry: WishEntry, problem: AgentProblem): Promise<void> => {
    await send({ kind: 'wish', wish: entry.wish, status: 'failed', tools: [], changes: 0, problem })
    log(`wishem: agent: wish ${entry.wish} failed: ${problem.message}`)
  }

  const handleWish = async (recorded: RecordedInput): Promise<void> => {
    const payload = recorded.payload as WishPayload
    const entry = partOf().wishes.find((item) => item.seq === recorded.seq)
    if (closed || entry?.wish !== payload.wish) {
      return
    }
    const { wish } = entry
    if (entry.status === 'stopping') {
      await send({ kind: 'wish', wish, status: 'stopped', tools: [], changes: 0 })
      log(`wishem: agent: wish ${wish} stopped, ${changesText(0)}`)
      return
    }
    if (hub.record().some((item) => item.source === wish)) {
      await fail(entry, { code: 'failed', message: `The wish ID "${wish}" is in use.` })
      return
    }
    let session: WishSession
    try {
      session = tools.openSession(wish)
    } catch (error) {
      await fail(entry, { code: 'failed', message: messageOf(error) })
      return
    }

    const controller = new AbortController()
    const current: Run = { wish, controller, session, wishTimerStart: Date.now(), left: timeoutMs }
    run = current
    startWishTimer(current)
    if (entry.place.kind === 'component-type') {
      const stored = await session.storeWish(entry.place, entry.text)
      if (!stored.ok && current.reason === undefined) {
        clearTimeout(current.wishTimer)
        await session.close()
        run = undefined
        await fail(entry, { code: 'failed', message: stored.text })
        return
      }
    }
    const used: string[] = []
    const turns: TurnTime[] = []
    const turnIds = new Set<string>()
    let usage: Extract<AdapterEvent, { type: 'usage' }> | undefined
    let reports: Promise<void> = Promise.resolve()
    log(`wishem: agent: wish ${wish} started`)
    const request: WishRequest = {
      wish,
      text: entry.text,
      place: entry.place,
      selection: payload.selection ?? [],
      turns: payload.turns ?? [],
      tools: { url: session.url, token: session.token },
      systemPromptFile: SYSTEM_PROMPT_FILE,
    }

    let result: AdapterResult | { ok: false; stopped: true } = { ok: false, stopped: true }
    let started: { startedAt: string; t0: number } | undefined
    try {
      // A stop during the store ends the wish before the adapter starts.
      if (current.reason === undefined) {
        started = { startedAt: new Date().toISOString(), t0: performance.now() }
        const { t0 } = started
        result = await adapter.run(request, {
          signal: controller.signal,
          onEvent: (event) => {
            if (current.ending) {
              return
            }
            if (event.type === 'turn') {
              if (turnIds.has(event.id)) {
                const row = turns.find((turn) => turn.id === event.id)
                if (row !== undefined) {
                  if (event.outputTokens !== undefined) {
                    row.outputTokens = event.outputTokens
                  }
                  if (event.inputTokens !== undefined) {
                    row.inputTokens = event.inputTokens
                  }
                  if (event.tools !== undefined) {
                    row.tools = [...(row.tools ?? []), ...event.tools]
                  }
                }
              } else if (turns.length < MAX_TURN_ROWS) {
                turnIds.add(event.id)
                turns.push({
                  id: event.id,
                  atMs: performance.now() - t0,
                  ...(event.outputTokens === undefined ? {} : { outputTokens: event.outputTokens }),
                  ...(event.inputTokens === undefined ? {} : { inputTokens: event.inputTokens }),
                  ...(event.tools === undefined ? {} : { tools: [...event.tools] }),
                })
              }
              return
            }
            if (event.type === 'usage') {
              usage = event
              return
            }
            used.push(event.name)
            const names = [...used]
            reports = reports
              .then(() => {
                const live = partOf().wishes.find((item) => item.wish === wish)
                const status = live?.status === 'stopping' ? 'stopping' : 'running'
                return send({ kind: 'wish', wish, status, tools: names, changes: changesOf(entry) })
              })
              .catch(() => undefined)
          },
        })
      }
    } catch (error) {
      result = { ok: false, problem: { code: 'failed', message: messageOf(error) } }
    }
    current.ending = true
    clearTimeout(current.wishTimer)
    clearTimeout(current.requestTimer)
    current.requestSeq = undefined
    const record =
      started === undefined ? undefined : (
        wishTimes({
          wish,
          startedAt: started.startedAt,
          t0: started.t0,
          end: performance.now(),
          turns,
          ...(usage === undefined ? {} : { usage }),
          calls: session.calls(),
        })
      )
    const answer = session.answer()
    await session.close()
    await reports
    run = undefined
    if (isClosed()) {
      return
    }

    let status: WishStatus
    let reply: string | undefined
    let problem: AgentProblem | undefined
    if (result.ok) {
      status = 'done'
      reply = result.reply
    } else if ('problem' in result) {
      status = 'failed'
      problem = result.problem
    } else if (current.reason === 'stop') {
      status = 'stopped'
    } else if (current.reason === 'time') {
      status = 'stopped'
      problem = { code: 'time', message: TIME_PROBLEM }
    } else if (current.reason === 'rewound') {
      status = 'stopped'
      problem = { code: 'rewound', message: REWOUND_PROBLEM }
    } else {
      status = 'failed'
      problem = { code: 'failed', message: 'The adapter stopped with no result.' }
    }
    const changes = changesOf(entry)
    await send({
      kind: 'wish',
      wish,
      status,
      tools: used,
      changes,
      ...(reply === undefined ? {} : { reply }),
      ...(answer === undefined ? {} : { answer }),
      ...(problem === undefined ? {} : { problem }),
      ...(record === undefined ? {} : { times: record.totals }),
    })
    const count = changesText(changes)
    if (status === 'done') {
      log(`wishem: agent: wish ${wish} done, ${count}`)
    } else if (status === 'stopped') {
      log(`wishem: agent: wish ${wish} stopped, ${count}`)
    } else {
      log(`wishem: agent: wish ${wish} failed: ${problem?.message ?? ''}`)
    }
    if (record === undefined) {
      return
    }
    log(`wishem: agent: wish ${wish} times: ${timesText(record)}`)
    const { onTimes } = options
    if (onTimes === undefined) {
      return
    }
    try {
      await onTimes(record)
    } catch (error) {
      log(`wishem: agent: the time record of wish ${wish} was not kept: ${messageOf(error)}`)
    }
  }

  const handleUndo = async (recorded: RecordedInput): Promise<void> => {
    const part = partOf()
    const { undo } = part
    if (closed || undo?.status !== 'pending' || undo.seq !== recorded.seq) {
      return
    }
    const entry = part.wishes.find((item) => item.wish === undo.wish)
    if (entry === undefined) {
      return
    }
    const base = { kind: 'undo', seq: undo.seq, wish: undo.wish, includeLater: undo.includeLater } as const
    const refuse = (problem: string, later?: { items: string[]; seqs: number[] }): Promise<void> =>
      send({
        ...base,
        status: 'refused',
        problem,
        ...(later === undefined ? {} : { later: later.items, laterSeqs: later.seqs }),
      })

    const plan = planUndo({
      inputs: hub.record(),
      startSeq: hub.recordStart().seq,
      wishSeq: entry.seq,
      wish: entry.wish,
      includeLater: undo.includeLater,
    })
    if (!plan.ok) {
      await refuse(plan.problem, plan.later)
      return
    }
    const removed = part.wishes.filter((item) => item.seq > plan.rewind && item.wish !== entry.wish)
    const rewind = await input.submit(hubInputs.rewind(plan.rewind))
    if (!rewind.ok) {
      await refuse(problemsOf(rewind))
      return
    }
    const ended = reportOf(entry)
    const kept = removed.map((item) => ({
      ...item,
      changes: item.undone === undefined ? 0 : item.changes,
      ...(item.undone === undefined ? {} : { undone: rewind.seq }),
    }))
    await send({
      ...base,
      status: 'done',
      rewind: rewind.seq,
      ...(plan.later === undefined ? {} : { later: plan.later.items, laterSeqs: plan.later.seqs }),
      entry: { ...ended, undone: rewind.seq },
      ...(kept.length === 0 ? {} : { kept }),
    })
  }

  /**
   * Gives the part the true state of each entry and of the undo that it differs from.
   */
  const reconcile = async (): Promise<void> => {
    if (closed) {
      return
    }
    const part = partOf()
    const start = hub.recordStart().seq
    const live = new Set(liveInputs(hub.record()).map((recorded) => recorded.seq))
    const isLive = (seq: number): boolean => seq <= start || live.has(seq)

    for (const wish of [...known.keys()]) {
      if (!hasEntry(wish)) {
        known.delete(wish)
      }
    }
    if (knownUndo !== undefined && !isLive(knownUndo.seq) && !isLive(knownUndo.rewind ?? knownUndo.seq)) {
      knownUndo = undefined
    }
    const truth = (report: WishReport): WishReport => {
      if (report.undone !== undefined && isLive(report.undone)) {
        return report
      }
      const { undone: _undone, ...rest } = report
      const entry = part.wishes.find((item) => item.wish === report.wish)
      return entry === undefined ? rest : { ...rest, changes: changesOf(entry) }
    }
    const differs = (report: WishReport): boolean => {
      const entry = part.wishes.find((item) => item.wish === report.wish)
      return entry !== undefined && wishKey(truth(report)) !== wishKey(reportOf(entry))
    }

    const reports: (WishReport | UndoReport)[] = []
    const withUndo = new Set<string>()
    if (knownUndo !== undefined && (part.undo?.status !== 'pending' || part.undo.seq === knownUndo.seq)) {
      const { kind: _kind, ...state } = knownUndo
      if (part.undo === undefined || undoKey(part.undo) !== undoKey(state)) {
        const entry = known.get(knownUndo.wish)
        const changed = entry !== undefined && differs(entry)
        reports.push({ ...knownUndo, ...(changed ? { entry: truth(entry) } : {}) })
        withUndo.add(knownUndo.wish)
      }
    }
    for (const report of known.values()) {
      if (!withUndo.has(report.wish) && differs(report)) {
        reports.push(truth(report))
      }
    }
    for (const report of reports) {
      await send(report)
    }
  }

  const handle = (recorded: RecordedInput): Promise<void> => {
    if (recorded.type === 'agent/wish') {
      return handleWish(recorded)
    }
    if (recorded.type === 'agent/undo') {
      return handleUndo(recorded)
    }
    return reconcile()
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const { input: recorded } = event
    if (recorded.type === 'agent/stop') {
      const wish = (recorded.payload as { wish?: unknown } | null)?.wish
      if (run?.wish === wish) {
        abort('stop')
      }
      return
    }
    if (recorded.type === 'agent/ask' || recorded.type === 'agent/approve') {
      const fields = (recorded.payload ?? {}) as { wish?: unknown; seq?: unknown }
      if (run === undefined || fields.wish !== run.wish) {
        return
      }
      if (recorded.type === 'agent/ask') {
        if (recorded.source === run.wish) {
          startRequest(run, recorded.seq)
        }
      } else if (fields.seq === run.requestSeq) {
        clearRequest(run)
      }
      return
    }
    if (recorded.type === REWIND_INPUT_TYPE) {
      abort('rewound')
    } else if (recorded.type !== 'agent/wish' && recorded.type !== 'agent/undo') {
      return
    }
    chain = chain
      .then(() => handle(recorded))
      .catch((error: unknown) => {
        log(`wishem: agent: ${messageOf(error)}`)
      })
  })

  return {
    close: () => {
      closing ??= (async () => {
        closed = true
        unsubscribe()
        abort('close')
        await chain
        input.close()
        reader.close()
      })()
      return closing
    },
  }
}
