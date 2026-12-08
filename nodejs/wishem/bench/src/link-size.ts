import { createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createChannelPair, createHub, openLink, serveLink, type HubMessage, type Input } from '@thrashplay/wishem-hub'
import { createUpdate, UPDATE_SEND, UPDATE_START, type UpdatePart } from '@thrashplay/wishem-update'
import { fullSizeIds, fullSizeModel, moverScript, oneMoverModel } from './full-size.ts'

export interface LinkSizeCase {
  readonly kind: 'nine movers' | 'three fields'
  /**
   * The length of a tick in milliseconds.
   */
  readonly step: number
  /**
   * Each message of a tick is smaller than this number of bytes.
   */
  readonly limit: number
}

export const linkSizeCases: readonly LinkSizeCase[] = [
  { kind: 'nine movers' as const, limit: 8000 },
  { kind: 'three fields' as const, limit: 1000 },
].flatMap(({ kind, limit }) => [50, 33, 16].map((step) => ({ kind, step, limit })))

export interface LinkSizeResult {
  /**
   * The number of entities of the model of the hub.
   */
  readonly entities: number
  /**
   * The time of the construct after the last tick, in milliseconds.
   */
  readonly now: number
  /**
   * The bytes of the `applied` message of each tick after `update/start`.
   */
  readonly ticks: readonly number[]
  /**
   * The bytes of the `applied` message of the tick after an `update/send`.
   */
  readonly afterSend: number
  /**
   * The largest of `ticks` and `afterSend`.
   */
  readonly largest: number
  /**
   * The number of fields that the script wrote at each of the ticks.
   */
  readonly fields: readonly number[]
  /**
   * Each tick and part for which the JSON text of the remote port is not the JSON text of the hub.
   */
  readonly differences: readonly string[]
}

const TICKS = 101

export const linkSizeLine = ({ kind, step, limit }: LinkSizeCase, largest: number): string =>
  `${kind}, ${String(step)} ms: largest ${String(largest)} bytes, limit ${String(limit)}`

/**
 * Runs one case on a construct with the model of the full size and a link of `serveLink`.
 */
export const measureLinkSize = async ({ kind, step }: LinkSizeCase): Promise<LinkSizeResult> => {
  const three = kind === 'three fields'
  const store = createStore({ model: three ? oneMoverModel() : fullSizeModel() })
  const scripts = [moverScript({ frame: three })]
  const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store, scripts })] })
  hub.start()

  const sizes: number[] = []
  const [client, server] = createChannelPair()
  serveLink(hub, {
    ...server,
    send: (text) => {
      const message = JSON.parse(text) as HubMessage
      if (message.t === 'applied' && message.input.type === 'time/advance') {
        sizes.push(new TextEncoder().encode(text).length)
      }
      server.send(text)
    },
  })
  const link = await openLink(client, [
    { id: 'page', kind: 'output' },
    { id: 'clock', kind: 'input' },
  ])

  const fields: number[] = []
  const differences: string[] = []
  const submit = async (input: Input) => {
    const result = await link.ports.clock.submit(input)
    if (!result.ok) {
      throw new Error(`The hub refused the input ${input.type}: ${JSON.stringify(result.problems)}`)
    }
  }
  const tick = async () => {
    await submit(timeInputs.advance(step))
    fields.push((hub.read().update as UpdatePart).writes.length)
    const remote = link.ports.page.read()
    for (const [id, part] of Object.entries(hub.read())) {
      if (JSON.stringify(remote[id]) !== JSON.stringify(part)) {
        differences.push(`tick ${String(fields.length)}: ${id}`)
      }
    }
  }

  await submit({ type: UPDATE_START })
  for (let count = 0; count < TICKS; count++) {
    await tick()
  }
  await submit({ type: UPDATE_SEND, payload: { component: fullSizeIds.movers[0], name: 'ping' } })
  await tick()
  const entities = (hub.read().store as Model).entities.length
  const { now } = hub.read().time as TimePart
  link.close()
  hub.stop()

  const ticks = sizes.slice(0, TICKS)
  const afterSend = sizes[TICKS]
  return { entities, now, ticks, afterSend, largest: Math.max(...sizes), fields, differences }
}
