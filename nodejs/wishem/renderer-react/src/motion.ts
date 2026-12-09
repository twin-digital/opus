import type { Component, Model } from '@thrashplay/wishem-core'
import type { PortReader } from './Renderer.js'
import type { FrameSource } from './frames.js'

export type PortLike = Pick<PortReader, 'read' | 'subscribe'>

export interface TimePoint {
  readonly now: number
  readonly ticks: number
}

export interface Blend {
  readonly from: number
  readonly to: number
  readonly start: number
  readonly length: number
  /**
   * The blend that starts when this one ends, from `to` of this one.
   */
  readonly next?: Blend
}

/**
 * The most segments of a chain of blends: the running one and two queued ones.
 */
export const MAX_SEGMENTS = 3

export interface MotionState {
  readonly model: Model | undefined
  readonly time: TimePoint | undefined
  /**
   * The key is `<component ID> <field ID>`.
   */
  readonly blends: ReadonlyMap<string, Blend>
}

/**
 * The time point of a part `time`, or `undefined` when `now` or `ticks` is not a number.
 */
export const timePointOf = (part: unknown): TimePoint | undefined => {
  if (typeof part !== 'object' || part === null) {
    return undefined
  }
  const { now, ticks } = part as Record<string, unknown>
  return typeof now === 'number' && Number.isFinite(now) && typeof ticks === 'number' && Number.isFinite(ticks) ?
      { now, ticks }
    : undefined
}

const segmentsOf = (blend: Blend): Blend[] => (blend.next === undefined ? [blend] : [blend, ...segmentsOf(blend.next)])

const chainOf = (segments: readonly Blend[]): Blend =>
  segments.reduceRight<Blend | undefined>(
    (next, segment) => ({
      from: segment.from,
      to: segment.to,
      start: segment.start,
      length: segment.length,
      ...(next && { next }),
    }),
    undefined,
  ) as Blend

/**
 * For the segment that runs at `time`: `from + (to - from) × min(1, max(0, (time - start) / length))`.
 */
export const valueAt = (blend: Blend, time: number): number => {
  const segment =
    segmentsOf(blend).find((candidate) => candidate.next === undefined || time < candidate.start + candidate.length) ??
    blend
  return segment.from + (segment.to - segment.from) * Math.min(1, Math.max(0, (time - segment.start) / segment.length))
}

const unset = Symbol('unset')

const endOf = (blend: Blend): number => segmentsOf(blend).reduce((_, segment) => segment.start + segment.length, 0)

const hasEnded = (blend: Blend, time: number): boolean => time >= endOf(blend)

/**
 * The chain without its leading segments that ended at `time`.
 */
const withoutEnded = (blend: Blend, time: number): Blend => {
  let current = blend
  while (current.next !== undefined && time >= current.start + current.length) {
    current = current.next
  }
  return current
}

/**
 * The chain with a segment after its last one. Beyond `MAX_SEGMENTS`, the oldest segment goes and the rest starts at `at`.
 */
const queued = (blend: Blend, segment: Blend, at: number): Blend => {
  const all = [...segmentsOf(blend), segment]
  if (all.length <= MAX_SEGMENTS) {
    return chainOf(all)
  }
  let start = at
  return chainOf(
    all.slice(all.length - MAX_SEGMENTS).map((kept) => {
      const moved = { ...kept, start }
      start += kept.length
      return moved
    }),
  )
}

const componentsOf = (model: Model | undefined): Map<string, Component> => {
  const map = new Map<string, Component>()
  for (const entity of model?.entities ?? []) {
    for (const component of entity.components) {
      map.set(component.id, component)
    }
  }
  return map
}

/**
 * The state after a new model and time point, read at the time `at` of the frame source.
 */
export const nextMotion = (
  last: MotionState,
  model: Model | undefined,
  time: TimePoint | undefined,
  at: number,
): MotionState => {
  const blends = new Map<string, Blend>()
  if (model === undefined) {
    return { model, time, blends }
  }
  const nextTick = last.time !== undefined && time?.ticks === last.time.ticks + 1 && time.now > last.time.now
  const lastComponents = componentsOf(last.model)

  for (const entity of model.entities) {
    for (const component of entity.components) {
      const definition = model.definitions.find((candidate) => candidate.id === component.type)
      const before = lastComponents.get(component.id)
      if (definition === undefined || before?.type !== component.type) {
        continue
      }
      for (const field of definition.fields) {
        const value = component.fields[field.id]
        const old = before.fields[field.id]
        if (field.smooth !== true || typeof value !== 'number' || typeof old !== 'number') {
          continue
        }
        const key = `${component.id} ${field.id}`
        const known = last.blends.get(key)
        const running = known !== undefined && !hasEnded(known, at) ? withoutEnded(known, at) : undefined
        if (value === old) {
          if (running !== undefined) {
            blends.set(key, running)
          }
        } else if (nextTick) {
          const length = time.now - last.time.now
          blends.set(
            key,
            running === undefined ?
              { from: old, to: value, start: at, length }
            : queued(running, { from: old, to: value, start: endOf(running), length }, at),
          )
        }
      }
    }
  }
  return { model, time, blends }
}

export interface MotionStore {
  subscribe: (listener: () => void) => () => void
  read: () => MotionState
  subscribeFrame: (listener: () => void) => () => void
  readFrame: () => number
  close: () => void
}

/**
 * The motion state of a port, with a frame loop that runs only while a blend runs.
 */
export const createMotionStore = (port: PortLike, frames: FrameSource): MotionStore => {
  const listeners = new Set<() => void>()
  const frameListeners = new Set<() => void>()
  let state: MotionState = { model: undefined, time: undefined, blends: new Map() }
  let seenStore: unknown = unset
  let seenTime: unknown = unset
  let frameTime = 0
  let handle: number | undefined
  let unsubscribe: (() => void) | undefined

  const stopFrames = (): void => {
    if (handle !== undefined) {
      frames.cancel(handle)
      handle = undefined
    }
  }

  const onFrame = (time: number): void => {
    handle = undefined
    frameTime = time
    const blends = new Map([...state.blends].filter(([, blend]) => !hasEnded(blend, time)))
    const ended = blends.size !== state.blends.size
    if (ended) {
      state = { ...state, blends }
    }
    if (blends.size > 0) {
      handle = frames.request(onFrame)
    }
    frameListeners.forEach((listener) => {
      listener()
    })
    if (ended) {
      listeners.forEach((listener) => {
        listener()
      })
    }
  }

  // One request is pending while a blend remains and the store has a listener.
  const syncFrames = (): void => {
    if (unsubscribe === undefined) {
      return
    }
    if (state.blends.size > 0 && handle === undefined) {
      handle = frames.request(onFrame)
    } else if (state.blends.size === 0) {
      stopFrames()
    }
  }

  const sync = (): void => {
    const joined = port.read()
    if (seenStore === joined.store && seenTime === joined.time) {
      return
    }
    seenStore = joined.store
    seenTime = joined.time
    state = nextMotion(state, joined.store as Model | undefined, timePointOf(joined.time), frames.now())
    syncFrames()
  }

  const onEvent = (): void => {
    sync()
    listeners.forEach((listener) => {
      listener()
    })
  }

  const close = (): void => {
    stopFrames()
    unsubscribe?.()
    unsubscribe = undefined
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      if (unsubscribe === undefined) {
        unsubscribe = port.subscribe(onEvent)
        sync()
        syncFrames()
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          close()
        }
      }
    },
    read() {
      sync()
      return state
    },
    subscribeFrame(listener) {
      frameListeners.add(listener)
      return () => {
        frameListeners.delete(listener)
      }
    },
    readFrame: () => frameTime,
    close,
  }
}
