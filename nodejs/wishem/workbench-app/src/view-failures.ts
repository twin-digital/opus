import type { Id } from '@thrashplay/wishem-core'

export interface ViewFailure {
  /**
   * The view file, for example `Count.tsx`.
   */
  file: string
  componentType: Id
  /**
   * The first line of the error.
   */
  message: string
}

export interface ViewFailures {
  /**
   * Sets the failure of `owner`. A second call of the same owner replaces the first.
   */
  add(owner: object, failure: ViewFailure): void
  remove(owner: object): void
  /**
   * One failure for each distinct file, component type, and message, at most 100.
   * The same array object until a change.
   */
  current(): readonly ViewFailure[]
  subscribe(listener: () => void): () => void
}

const MAX_FAILURES = 100

/**
 * The failures that the boundaries of the views hold now. Each listener runs once in a microtask after a change.
 */
export const createViewFailures = (): ViewFailures => {
  const owners = new Map<object, ViewFailure>()
  const listeners = new Set<() => void>()
  let snapshot: readonly ViewFailure[] = []
  let queued = false

  const changed = () => {
    const seen = new Set<string>()
    const next: ViewFailure[] = []
    for (const failure of owners.values()) {
      const key = JSON.stringify([failure.file, failure.componentType, failure.message])
      if (!seen.has(key) && next.length < MAX_FAILURES) {
        seen.add(key)
        next.push(failure)
      }
    }
    snapshot = next
    if (!queued) {
      queued = true
      queueMicrotask(() => {
        queued = false
        for (const listener of [...listeners]) {
          listener()
        }
      })
    }
  }

  return {
    add: (owner, failure) => {
      const earlier = owners.get(owner)
      if (
        earlier?.file === failure.file &&
        earlier.componentType === failure.componentType &&
        earlier.message === failure.message
      ) {
        return
      }
      owners.set(owner, { ...failure })
      changed()
    },
    remove: (owner) => {
      if (owners.delete(owner)) {
        changed()
      }
    },
    current: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
