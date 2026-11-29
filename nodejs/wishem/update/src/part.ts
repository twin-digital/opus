import type { ClearFieldPayload, Id, SetFieldPayload } from '@thrashplay/wishem-core'

/** A fault of a handler. */
export interface ScriptFault {
  /** The name of the script, for example `Color`. */
  readonly script: string
  readonly event: string
  readonly entity: Id
  readonly component: Id
  readonly message: string
  /** The sequence number of the input of the fault. */
  readonly seq: number
}

/** One store input that a handler made. */
export type StoreWrite = (
  | { readonly type: 'set-field'; readonly payload: SetFieldPayload }
  | { readonly type: 'clear-field'; readonly payload: ClearFieldPayload }
) & {
  /** The name of the script of the handler that made the write. */
  readonly script: string
}

/** The state of a held fault. */
export interface MissedEvents {
  /** The started components that were live for the scripts when the fault came, in the model order. */
  readonly live: readonly Id[]
  /** For each component of `live`, the names of the mapped props that an input changed, in the order of the map. */
  readonly changed: Readonly<Record<Id, readonly string[]>>
}

/** The part `update`. */
export interface UpdatePart {
  /** `true` after `update/start`. */
  readonly begun: boolean
  /** In the model order. Also the components of a type with no script. */
  readonly started: readonly Id[]
  readonly fault: ScriptFault | null
  /** `null` when no fault is held. */
  readonly missed: MissedEvents | null
  /** The writes of the handlers of the last input. */
  readonly writes: readonly StoreWrite[]
}
