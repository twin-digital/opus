// @vitest-environment node
import type { WebSocketLike } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { fullSizeIds, fullSizeModel } from '../full-size.ts'
import { moverPath, stampSocket, type TickStamp } from './stamp-socket.ts'

const { x, y } = fullSizeIds.fields.mover
const path = moverPath(fullSizeModel(), fullSizeIds.movers[0], x)

const storePatch = (entity: number, fields: Record<string, number>) => ({
  p: { entities: { p: { [entity]: { p: { components: { p: { '0': { p: { fields: { s: fields } } } } } } } } } },
})

const applied = (seq: number, type: string, patches: unknown) =>
  JSON.stringify({ t: 'applied', input: { seq, source: 'clock', type, payload: { ms: 50 } }, parts: {}, patches })

/**
 * Gives the stamps of the messages. The time is 10 for the first stamp, 20 for the second, and so on.
 */
const stampsOf = (messages: readonly unknown[]) => {
  const listeners: ((event: { data?: unknown }) => void)[] = []
  const socket: WebSocketLike = {
    readyState: 1,
    send: () => undefined,
    close: () => undefined,
    addEventListener: (type, listener) => {
      if (type === 'message') {
        listeners.push(listener)
      }
    },
  }
  const stamps: TickStamp[] = []
  let time = 0
  const onTick = (stamp: TickStamp) => {
    stamps.push(stamp)
  }
  const now = () => (time += 10)
  expect(stampSocket(socket, path, onTick, now)).toBe(socket)
  for (const data of messages) {
    for (const listener of listeners) {
      listener({ data })
    }
  }
  return stamps
}

describe('the socket with stamps', () => {
  it('finds the first mover at the entity 19 of the model', () => {
    expect(path).toEqual({ entity: 19, component: 0, field: x })
  })

  it('gives the stamp and the x of the first mover for the sequence number of a tick', () => {
    const message = applied(7, 'time/advance', {
      time: { s: { now: 50 } },
      store: storePatch(19, { [x]: 104.5, [y]: 36.5 }),
    })

    expect(stampsOf([message])).toEqual([{ seq: 7, at: 10, x: 104.5 }])
  })

  it('reads x when x is not the first field of the patch', () => {
    const message = applied(2, 'time/advance', { store: storePatch(19, { [y]: 1, [x]: 8 }) })

    expect(stampsOf([message])).toEqual([{ seq: 2, at: 10, x: 8 }])
  })

  it('gives no x when only a different mover changed', () => {
    const message = applied(2, 'time/advance', { store: storePatch(20, { [x]: 8 }) })

    expect(stampsOf([message])).toEqual([{ seq: 2, at: 10, x: undefined }])
  })

  it.each([
    ['a welcome', JSON.stringify({ t: 'welcome', protocol: 2, seq: 1, state: {} })],
    ['a different input', applied(3, 'time/set-running', {})],
    [
      'time/advance inside `patches` of a message whose input is not a tick',
      applied(4, 'update/send', { update: { s: { last: { seq: 9, source: 'clock', type: 'time/advance' } } } }),
    ],
    ['a message that is not a text', new Uint8Array(1)],
  ])('gives no stamp for %s', (_name, message) => {
    expect(stampsOf([message])).toEqual([])
  })
})
