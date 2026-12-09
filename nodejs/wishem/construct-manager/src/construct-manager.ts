import type { TimePart } from '@thrashplay/wishem-clock'
import { byteIndexInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { PRODUCT_BYTES_ID, PRODUCT_ID } from '@thrashplay/wishem-host-nodejs'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Input, JoinedState, Port, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import { constructInputs } from './construct-list.js'
import type {
  ConstructEntry,
  ConstructList,
  PassResult,
  ReportPayload,
  RewindPayload,
  TimeState,
} from './construct-list.js'
import { CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID, CONSTRUCTS_ID } from './ids.js'
import { childProcessLauncher } from './launchers.js'
import type { LaunchedConstruct, ProductConstructLauncher } from './launchers.js'
import { productChanges } from './product-changes.js'

export interface ConstructManagerOptions {
  /**
   * The workbench hub. It runs, and it has the parts `product` and `constructs`.
   */
  hub: Hub
  /**
   * Starts each product construct. Default: `childProcessLauncher()`.
   */
  launch?: ProductConstructLauncher
  /**
   * Default: write to the terminal.
   */
  log?: (line: string) => void
  /**
   * Called after each restart of a product construct.
   */
  onRestart?: (id: string) => void
  /**
   * Called for each `onLoaded` of a launch. See `LaunchHooks.onLoaded`.
   */
  onLoaded?: (id: string) => void
}

export interface ConstructManager {
  /**
   * The product constructs that run, by ID.
   */
  readonly running: ReadonlyMap<string, LaunchedConstruct>
  /**
   * Stops each product construct and closes the two ports. Gives the same promise on each call.
   */
  close(): Promise<void>
}

interface Live {
  construct: LaunchedConstruct
  input: Port
  /**
   * Removes the listener of the reader of `construct`.
   */
  unlisten: () => void
  /**
   * The `startSeq` of the entry when the construct started.
   */
  readonly startSeq: number
  /**
   * The product model that the construct manager last gave to the construct.
   */
  given: Model
  /**
   * The product model that the construct applied: `given` after the result of the last input of a change.
   */
  applied: Model
  /**
   * The product model of the construct at the start of its process.
   */
  initial: Model
  /**
   * One item for each applied `time/advance`: its sequence number and the product model that the construct applied before it.
   */
  readonly ticks: TickItem[]
  /**
   * One item for each sent change: the sequence number of its last input and the product model it gave.
   */
  readonly changes: ChangeItem[]
}

interface TickItem {
  readonly seq: number
  readonly given: Model
}

interface ChangeItem {
  readonly seq: number
  readonly model: Model
}

const SEND = `${CONSTRUCTS_ID}/send`
const REWIND = `${CONSTRUCTS_ID}/rewind`

/**
 * The limit of the tick history.
 */
const MAX_TICKS = 100000

const logToTerminal = (line: string): void => {
  console.log(line)
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const listOf = (state: JoinedState): Readonly<Record<string, ConstructEntry>> =>
  (state[CONSTRUCTS_ID] as ConstructList).constructs

const timeStateOf = (construct: LaunchedConstruct): TimeState =>
  (construct.reader.read().time as TimePart).running ? 'running' : 'paused'

/**
 * The part `product-bytes` of the workbench, or `undefined` when the workbench has no byte index.
 */
const bytesPartOf = (state: JoinedState): ByteIndexPart | undefined =>
  Object.hasOwn(state, PRODUCT_BYTES_ID) ? (state[PRODUCT_BYTES_ID] as ByteIndexPart) : undefined

/**
 * The `bytes/add` inputs for each entry of `wanted` that the part `bytes` of the construct does not hold.
 */
const missingBytes = (construct: LaunchedConstruct, wanted: ByteIndexPart | undefined): Input[] => {
  const held = construct.reader.read().bytes as ByteIndexPart | undefined
  if (wanted === undefined || held === undefined) {
    return []
  }
  const inputs = byteIndexInputs('bytes')
  return Object.entries(wanted)
    .filter(([hash]) => !Object.hasOwn(held, hash))
    .map(([hash, entry]) => inputs.add({ hash, ...entry }))
}

const problemsOf = (result: Extract<SubmitResult, { ok: false }>): string =>
  result.problems.length === 0 ? result.reason : result.problems.map((problem) => problem.message).join('; ')

/**
 * Attaches `construct-manager` and `construct-manager-reader` to the hub. Throws when an ID is in use.
 */
export const attachConstructManager = (options: ConstructManagerOptions): ConstructManager => {
  const { hub } = options
  const log = options.log ?? logToTerminal
  const input = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
  let reader: Port
  try {
    reader = hub.attach({ id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' })
  } catch (error) {
    input.close()
    throw error
  }

  const live = new Map<string, Live>()
  const running = new Map<string, LaunchedConstruct>()
  const failing = new Set<string>()
  const launch = options.launch ?? childProcessLauncher()
  let seenProduct = reader.read()[PRODUCT_ID]
  let seenBytes = bytesPartOf(reader.read())
  let chain: Promise<void> = Promise.resolve()
  let closed = false
  let closing: Promise<void> | undefined

  // A function, so the type check does not narrow `closed` across an await.
  const isClosed = (): boolean => closed

  const report = async (payload: ReportPayload): Promise<void> => {
    if (closed) {
      return
    }
    await input.submit(constructInputs.report(payload))
  }

  const liveReport = (id: string, item: Live): ReportPayload => ({
    construct: id,
    status: 'running',
    link: item.construct.linkUrl,
    time: timeStateOf(item.construct),
  })

  const submitBytes = async (id: string, item: Live): Promise<void> => {
    for (const add of missingBytes(item.construct, seenBytes)) {
      const result = await item.input.submit(add).catch((error: unknown) => messageOf(error))
      if (typeof result === 'string' || !result.ok) {
        log(
          `wishem: construct ${id}: the bytes were refused: ${typeof result === 'string' ? result : problemsOf(result)}`,
        )
      }
    }
  }

  const submitChanges = async (id: string, item: Live, product: Model): Promise<void> => {
    const inputs = productChanges(item.given, product)
    item.given = product
    let lastSeq: number | undefined
    for (const change of inputs) {
      const result = await item.input.submit(change).catch((error: unknown) => messageOf(error))
      if (typeof result !== 'string' && result.ok) {
        lastSeq = result.seq
      }
      if (typeof result === 'string' || !result.ok) {
        const message = typeof result === 'string' ? result : problemsOf(result)
        log(`wishem: construct ${id}: the change of the product was refused: ${message}`)
        await report({ ...liveReport(id, item), message })
      }
    }
    item.applied = product
    if (lastSeq !== undefined) {
      item.changes.push({ seq: lastSeq, model: product })
      if (item.changes.length > MAX_TICKS) {
        item.changes.shift()
      }
    }
  }

  const pass = async (recorded: RecordedInput): Promise<void> => {
    const payload = recorded.payload as { construct: string; input: Input }
    const item = live.get(payload.construct)
    if (!item) {
      return
    }
    const result: PassResult = await item.input
      .submit(payload.input)
      .catch((error: unknown): PassResult => ({ ok: false, reason: 'error', message: messageOf(error) }))
    if (result.ok && payload.input.type === 'hub/rewind') {
      // The construct holds the model of the last tick or change at or before the target.
      const tick = item.ticks.at(-1)
      const change = item.changes.at(-1)
      const last = (change?.seq ?? -1) > (tick?.seq ?? -1) ? change?.model : tick?.given
      item.given = last ?? item.initial
      item.applied = item.given
    }
    await report({ ...liveReport(payload.construct, item), lastSend: { seq: recorded.seq, result } })
  }

  const stepBack = async (recorded: RecordedInput): Promise<void> => {
    const payload = recorded.payload as RewindPayload
    const item = live.get(payload.construct)
    if (!item) {
      return
    }
    const first = item.ticks.length === 0 ? undefined : item.ticks[Math.max(0, item.ticks.length - payload.ticks)]
    if (!first) {
      const result: PassResult = {
        ok: false,
        reason: 'invalid',
        problems: [{ message: 'The construct has no tick to step back.', path: ['payload', 'ticks'] }],
      }
      await report({ ...liveReport(payload.construct, item), lastSend: { seq: recorded.seq, result } })
      return
    }
    const running = timeStateOf(item.construct) === 'running'
    const submit = (next: Input) => item.input.submit(next).catch((error: unknown) => messageOf(error))
    // First batch: no await between the calls, so the hub queues them in order and no tick comes between them.
    const [rewound, paused] = await Promise.all([
      submit(hubInputs.rewind(first.seq - 1)),
      submit({ type: 'time/set-running', payload: { running: false } }),
    ])
    const accepted = typeof rewound !== 'string' && rewound.ok
    // Second batch: the pause keeps the clock still until the last input.
    const rest = await Promise.all(
      [
        ...(accepted ? missingBytes(item.construct, bytesPartOf(reader.read())) : []),
        ...(accepted ? productChanges(first.given, item.given) : []),
        { type: 'time/set-running', payload: { running } },
      ].map(submit),
    )
    for (const result of [paused, ...rest]) {
      if (typeof result === 'string' || !result.ok) {
        log(
          `wishem: construct ${payload.construct}: a change after the step back was refused: ${typeof result === 'string' ? result : problemsOf(result)}`,
        )
      }
    }
    const result: PassResult = typeof rewound === 'string' ? { ok: false, reason: 'error', message: rewound } : rewound
    await report({ ...liveReport(payload.construct, item), lastSend: { seq: recorded.seq, result } })
  }

  const stopConstruct = async (id: string, item: Live): Promise<void> => {
    live.delete(id)
    running.delete(id)
    try {
      await item.construct.close()
    } catch (error) {
      log(`wishem: construct ${id}: ${messageOf(error)}`)
    }
    log(`wishem: construct ${id} stopped`)
  }

  const ended = async (id: string, item: Live, construct: LaunchedConstruct, message: string): Promise<void> => {
    // The end of an earlier process of the item reports nothing.
    if (live.get(id) !== item || item.construct !== construct || closed) {
      return
    }
    failing.add(id)
    live.delete(id)
    running.delete(id)
    try {
      await item.construct.close().catch(() => undefined)
      log(`wishem: construct ${id} failed: ${message}`)
      await report({ construct: id, status: 'failed', message, startSeq: item.startSeq }).catch((error: unknown) => {
        log(`wishem: construct manager: ${messageOf(error)}`)
      })
    } finally {
      failing.delete(id)
    }
  }

  const listen = (id: string, item: Live, subscribe?: Port['subscribe']): void => {
    const { construct } = item
    const add = subscribe ?? ((listener) => construct.reader.subscribe(listener))
    item.unlisten = add((event) => {
      if (event.type !== 'applied') {
        return
      }
      if (event.input.type === 'time/advance') {
        item.ticks.push({ seq: event.input.seq, given: item.applied })
        if (item.ticks.length > MAX_TICKS) {
          item.ticks.shift()
        }
      } else if (event.input.type === 'hub/rewind') {
        const { seq } = event.input.payload as { seq: number }
        item.ticks.splice(0, item.ticks.length, ...item.ticks.filter((tick) => tick.seq <= seq))
        item.changes.splice(0, item.changes.length, ...item.changes.filter((change) => change.seq <= seq))
      }
      if (event.input.type === 'time/set-running' || event.input.type === 'hub/rewind') {
        enqueue(undefined)
      }
    })
    void construct.ended.then((message) => {
      enqueueStep(() => ended(id, item, construct, message))
    })
  }

  const restartConstruct = async (id: string, item: Live | undefined, names: readonly string[]): Promise<void> => {
    if (closed || item === undefined || live.get(id) !== item) {
      return
    }
    const result = await item.construct.restart?.()
    if (result === undefined) {
      return
    }
    if (!result.ok) {
      if ('message' in result) {
        const message = result.message.replace(/\.$/, '')
        const earlier = 'ended' in result ? 'ended' : 'runs'
        log(`wishem: construct ${id} did not start again: ${message}. The earlier process ${earlier}.`)
      }
      return
    }
    const { construct } = result
    item.unlisten()
    item.construct = construct
    item.input = construct.input
    // A step back reaches back to the start of this process.
    item.initial = item.applied
    item.ticks.length = 0
    item.changes.length = 0
    running.set(id, construct)
    listen(id, item, result.subscribe)
    log(`wishem: construct ${id} started again in the process ${construct.pid} to load ${names.join(', ')}.`)
    await report(liveReport(id, item))
    if (!isClosed()) {
      options.onRestart?.(id)
    }
  }

  const startConstruct = async (id: string, entry: ConstructEntry, product: Model): Promise<void> => {
    let construct: LaunchedConstruct
    const started: { item?: Live } = {}
    const bytes = bytesPartOf(reader.read())
    try {
      construct = await launch(
        { id, model: product, running: entry.startTime === 'running', ...(bytes === undefined ? {} : { bytes }) },
        {
          onProcess: (pid) => {
            log(`wishem: construct ${id} runs in the process ${pid}`)
          },
          onLine: (line) => {
            log(`wishem: construct ${id}: ${line}`)
          },
          // The restart runs between two handled inputs.
          onRestartWanted: (names) => {
            enqueueStep(() => restartConstruct(id, started.item, names))
          },
          onLoaded: () => {
            if (!closed) {
              options.onLoaded?.(id)
            }
          },
        },
      )
    } catch (error) {
      const message = messageOf(error)
      log(`wishem: construct ${id} failed: ${message}`)
      await report({ construct: id, status: 'failed', message, startSeq: entry.startSeq })
      return
    }
    const item: Live = {
      construct,
      input: construct.input,
      unlisten: () => undefined,
      startSeq: entry.startSeq,
      given: product,
      applied: product,
      initial: product,
      ticks: [],
      changes: [],
    }
    started.item = item
    listen(id, item)
    live.set(id, item)
    running.set(id, construct)
    log(`wishem: construct ${id} runs, link at ${construct.linkUrl}`)
    await report(liveReport(id, item))
  }

  const reconcile = async (): Promise<void> => {
    const state = reader.read()
    const list = listOf(state)
    for (const [id, item] of [...live]) {
      if (!Object.hasOwn(list, id) || list[id].want !== 'running' || list[id].startSeq !== item.startSeq) {
        await stopConstruct(id, item)
      }
    }
    for (const [id, entry] of Object.entries(list)) {
      if (closed || entry.want !== 'running' || live.has(id) || failing.has(id) || entry.status === 'failed') {
        continue
      }
      await startConstruct(id, entry, reader.read()[PRODUCT_ID] as Model)
    }
  }

  const reportTruth = async (): Promise<void> => {
    for (const [id, entry] of Object.entries(listOf(reader.read()))) {
      const item = live.get(id)
      if (item) {
        const next = liveReport(id, item)
        if (entry.status !== 'running' || entry.link !== next.link || entry.time !== next.time) {
          await report(next)
        }
      } else if (entry.want !== 'running' && (entry.status === 'pending' || entry.status === 'running')) {
        // A wanted entry that is not live waits for its start event.
        await report({ construct: id, status: 'stopped' })
      }
    }
  }

  const handle = async (recorded: RecordedInput | undefined): Promise<void> => {
    if (closed) {
      return
    }
    const state = reader.read()
    const product = state[PRODUCT_ID] as Model
    const bytes = bytesPartOf(state)
    if (product !== seenProduct || bytes !== seenBytes) {
      const changed = product !== seenProduct
      seenProduct = product
      seenBytes = bytes
      for (const [id, item] of [...live]) {
        await submitBytes(id, item)
        if (changed) {
          await submitChanges(id, item, product)
        }
      }
    }
    if (recorded?.type === SEND) {
      await pass(recorded)
    }
    if (recorded?.type === REWIND) {
      await stepBack(recorded)
    }
    await reconcile()
    await reportTruth()
  }

  function enqueue(recorded: RecordedInput | undefined): void {
    chain = chain
      .then(() => handle(recorded))
      .catch((error: unknown) => {
        log(`wishem: construct manager: ${messageOf(error)}`)
      })
  }

  function enqueueStep(step: () => Promise<void>): void {
    chain = chain.then(step).catch((error: unknown) => {
      log(`wishem: construct manager: ${messageOf(error)}`)
    })
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type === 'applied') {
      enqueue(event.input)
    }
  })
  enqueue(undefined)

  return {
    running,
    close: () => {
      closing ??= (async () => {
        closed = true
        unsubscribe()
        await chain
        await Promise.all([...live].map(([id, item]) => stopConstruct(id, item)))
        input.close()
        reader.close()
      })()
      return closing
    },
  }
}
