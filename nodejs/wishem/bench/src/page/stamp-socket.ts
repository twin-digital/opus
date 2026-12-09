import type { Id, Model } from '@thrashplay/wishem-core'
import type { WebSocketLike } from '@thrashplay/wishem-hub'

export interface TickStamp {
  /**
   * The sequence number of the tick.
   */
  readonly seq: number
  /**
   * `performance.now()` at the dispatch of the message.
   */
  readonly at: number
  /**
   * The new `frame` of the first mover. No value: the message does not give it.
   */
  readonly frame: number | undefined
}

/**
 * The place of a field in the part `store`.
 */
export interface MoverPath {
  readonly entity: number
  readonly component: number
  readonly field: Id
}

export const moverPath = (model: Model, component: Id, field: Id): MoverPath => {
  const entity = model.entities.findIndex(({ components }) => components.some(({ id }) => id === component))
  return { entity, component: model.entities[entity].components.findIndex(({ id }) => id === component), field }
}

// Anchored at the start, so that the type of the input is the only type that can match.
const TICK = /^\{"t":"applied","input":\{"seq":(\d+),"source":"[^"]*","type":"time\/advance"/

const fieldPattern = ({ entity, component, field }: MoverPath): RegExp => {
  const place = ['store', 'p', 'entities', 'p', entity, 'p', 'components', 'p', component, 'p', 'fields', 's']
  const open = place.map((key) => `"${String(key)}":\\{`).join('')
  return new RegExp(`${open}(?:[^{}]*,)?"${field}":(-?[\\d.]+)`)
}

/**
 * Adds a `message` listener that gives the stamp of each tick. Call it before `connectLink` gets the socket.
 * It does not parse the message.
 */
export const stampSocket = <Socket extends WebSocketLike>(
  socket: Socket,
  path: MoverPath,
  onTick: (stamp: TickStamp) => void,
  now: () => number = () => performance.now(),
): Socket => {
  const pattern = fieldPattern(path)
  socket.addEventListener('message', ({ data }) => {
    const tick = typeof data === 'string' ? TICK.exec(data) : null
    if (tick === null) {
      return
    }
    const at = now()
    const frame = pattern.exec(data as string)?.[1]
    onTick({ seq: Number(tick[1]), at, frame: frame === undefined ? undefined : Number(frame) })
  })
  return socket
}
