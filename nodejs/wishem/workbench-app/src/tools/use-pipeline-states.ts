import { isBytesHash, type ByteEntry, type Id } from '@thrashplay/wishem-core'
import type { RestorableState } from '@thrashplay/wishem-image-pipeline'
import { useCallback, useEffect, useRef, useState } from 'react'

const ROUTE = '/@wishem/pipeline-states'

/**
 * A state of an image asset, as the route gives it.
 */
export interface ListedState extends RestorableState {
  readonly current: boolean
  readonly entry?: ByteEntry
  /**
   * What differs from the state before it.
   */
  readonly changes: readonly string[]
}

export type StatesRead =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'ready'; readonly states: readonly ListedState[] }

/**
 * Reads the route of the states of an asset. Throws for a failed read. `send` is `fetch` by default.
 */
export const readStates = async (
  asset: Id,
  send: typeof fetch = (url, init) => fetch(url, init),
): Promise<readonly ListedState[]> => {
  const response = await send(`${ROUTE}?asset=${encodeURIComponent(asset)}`)
  if (!response.ok) {
    throw new Error(`The route of the states answered ${String(response.status)}.`)
  }
  const body = (await response.json()) as { states?: unknown }
  if (!Array.isArray(body.states)) {
    throw new Error('The route of the states gave no list.')
  }
  return body.states as readonly ListedState[]
}

const hashesIn = (value: unknown, found: Set<string>): void => {
  if (isBytesHash(value)) {
    found.add(value)
  } else if (Array.isArray(value)) {
    value.forEach((held) => {
      hashesIn(held, found)
    })
  } else if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach((held) => {
      hashesIn(held, found)
    })
  }
}

/**
 * Each hash that a state names: its active picture and the values of its fields.
 */
export const keptHashes = (states: readonly ListedState[]): ReadonlySet<string> => {
  const found = new Set<string>()
  for (const { active, pipeline, stages } of states) {
    hashesIn([active, pipeline.fields, stages.map(({ fields }) => fields)], found)
  }
  return found
}

/**
 * The states of an image asset. It reads again when the asset or `key`, the key of its current state, changes. The old
 * states stay while a new read runs. `reload` reads again.
 */
export const usePipelineStates = (
  asset: Id,
  key: string | undefined,
  send?: typeof fetch,
): { read: StatesRead; reload: () => void } => {
  const [read, setRead] = useState<StatesRead>({ status: 'loading' })
  const [again, setAgain] = useState(0)
  const sender = useRef(send)
  sender.current = send
  const shown = useRef<Id>(asset)

  useEffect(() => {
    let current = true
    if (shown.current !== asset) {
      shown.current = asset
      setRead({ status: 'loading' })
    }
    readStates(asset, sender.current).then(
      (states) => {
        if (current) {
          setRead({ status: 'ready', states })
        }
      },
      () => {
        if (current) {
          setRead({ status: 'error' })
        }
      },
    )
    return () => {
      current = false
    }
  }, [asset, key, again])

  const reload = useCallback(() => {
    setRead({ status: 'loading' })
    setAgain((count) => count + 1)
  }, [])
  return { read, reload }
}
