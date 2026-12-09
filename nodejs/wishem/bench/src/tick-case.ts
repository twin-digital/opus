import { loadavg } from 'node:os'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import type { Model } from '@thrashplay/wishem-core'
import { connectLink } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { startBenchConstruct } from './construct.ts'
import { countsOf, environment, runStamp, type ResultFile } from './results.ts'

export interface TickCaseOptions {
  /**
   * The length of a tick in milliseconds.
   */
  stepMs: number
  /**
   * The measured ticks. Default 1000.
   */
  ticks?: number
  /**
   * The ticks before the measured ticks. Default 100.
   */
  discard?: number
  /**
   * The limit of each wait for the link client. Default 30000.
   */
  waitMs?: number
}

export interface ConstructRun {
  /**
   * The number of fields that each tick wrote, also for the discarded ticks.
   */
  readonly fields: readonly number[]
  /**
   * The types of the inputs of the record.
   */
  readonly inputs: readonly string[]
}

export interface LinkedRun extends ConstructRun {
  /**
   * The sequence number of the hub when the client got `welcome`.
   */
  readonly welcomeSeq: number
  /**
   * The ticks that reached the client.
   */
  readonly clientTicks: number
}

export interface TickCase {
  readonly result: ResultFile
  readonly linked: LinkedRun
  readonly alone: ConstructRun
}

const within = async <T>(promise: Promise<T>, limitMs: number, what: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`The link client got no ${what} in ${String(limitMs)} ms.`))
    }, limitMs)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Connects one output client to the link of the construct.
 */
const connectClient = (construct: ProductConstruct) => {
  const welcome = Promise.withResolvers<number>()
  let arrived = Promise.withResolvers<undefined>()
  let ticks = 0
  const link = connectLink({
    url: construct.linkUrl,
    createSocket: (url) => new WebSocket(url),
    subsystems: [{ prefix: 'bench-page', kind: 'output' }],
    onLink: ([port]) => {
      port.subscribe((event) => {
        if (event.type === 'applied' && event.input.type === 'time/advance') {
          ticks += 1
          arrived.resolve(undefined)
        }
      })
      welcome.resolve(construct.hub.seq)
    },
    onRefused: welcome.reject,
  })
  return {
    welcome: welcome.promise,
    ticks: () => ticks,
    /**
     * Gives a promise of the next tick. Call it before the send of the tick.
     */
    nextTick: () => {
      arrived = Promise.withResolvers<undefined>()
      return arrived.promise
    },
    close: () => {
      link.close()
    },
  }
}

/**
 * Sends the ticks to one new construct, one after the other. Closes the construct and the client.
 */
const measure = async (options: Required<TickCaseOptions>, withClient: boolean) => {
  const { stepMs, ticks, discard, waitMs } = options
  const construct = await startBenchConstruct({ stepMs, running: false })
  let client: ReturnType<typeof connectClient> | undefined
  try {
    client = withClient ? connectClient(construct) : undefined
    const welcomeSeq = client === undefined ? 0 : await within(client.welcome, waitMs, 'welcome')
    const port = construct.hub.attach({ id: 'bench-input', kind: 'input' })
    const samples: number[] = []
    const fields: number[] = []
    const moved = new Set<string>()
    for (let count = 0; count < discard + ticks; count++) {
      const arrival = client?.nextTick()
      const before = performance.now()
      const result = await port.submit(timeInputs.advance(stepMs))
      const time = performance.now() - before
      if (!result.ok) {
        throw new Error(`The hub refused a tick: ${result.reason}.`)
      }
      const writes = (construct.hub.read().update as UpdatePart).writes.filter((write) => write.type !== 'add-asset')
      fields.push(new Set(writes.map(({ payload }) => `${payload.component} ${payload.field}`)).size)
      if (count >= discard) {
        samples.push(time)
        for (const { payload } of writes) {
          moved.add(payload.component)
        }
      }
      // The client reads each message before the next tick, outside the measured time.
      if (arrival === undefined) {
        await new Promise<void>((resolve) => setImmediate(resolve))
      } else {
        await within(arrival, waitMs, 'tick')
      }
    }
    return {
      samples,
      fields,
      inputs: construct.hub.record().map((input) => input.type),
      counts: countsOf(construct.hub.read().store as Model, moved.size),
      welcomeSeq,
      clientTicks: client?.ticks() ?? 0,
    }
  } finally {
    client?.close()
    await construct.close()
  }
}

/**
 * Measures the time of `time/advance` in a construct with one link client, and then in a construct with no client.
 */
export const runTickCase = async ({
  stepMs,
  ticks = 1000,
  discard = 100,
  waitMs = 30_000,
}: TickCaseOptions): Promise<TickCase> => {
  const options = { stepMs, ticks, discard, waitMs }
  const loadAverage = loadavg()
  const linked = await measure(options, true)
  const alone = await measure(options, false)
  return {
    result: {
      kind: 'tick',
      mode: 'node',
      stepMs,
      counts: linked.counts,
      samples: { main: linked.samples, second: alone.samples },
      motion: [],
      notValid: 0,
      environment: environment(),
      loadAverage,
      ...runStamp(),
    },
    linked: {
      fields: linked.fields,
      inputs: linked.inputs,
      welcomeSeq: linked.welcomeSeq,
      clientTicks: linked.clientTicks,
    },
    alone: { fields: alone.fields, inputs: alone.inputs },
  }
}
