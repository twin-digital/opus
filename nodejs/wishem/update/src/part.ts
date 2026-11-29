import type { ClearFieldPayload, Id, SetFieldPayload } from '@thrashplay/wishem-core'

/** A fault of a handler. */
export interface ScriptFault {
  /** The name of the script, for example `Color`. */
  readonly script: string
  readonly event: string
  readonly entity: Id
  readonly component: Id
  readonly message: string
  /** The prop of the reference of a write through a reference that is not valid. */
  readonly reference?: string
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
  /** The ID of the store of a write through a reference into a different store. No value: the store of the update subsystem. */
  readonly store?: string
}

/** The state of a held fault. */
export interface MissedEvents {
  /** The started components that were live for the scripts when the fault came, in the model order. */
  readonly live: readonly Id[]
  /** For each component of `live`, the names of the mapped props that an input changed, in the order of the map. */
  readonly changed: Readonly<Record<Id, readonly string[]>>
  /** The scripts that changed in a reload that a fault held back, in the order of the names. The clear sends `reload` for them. */
  readonly reloaded: readonly string[]
  /** The scripts that a reload changed while the fault was held, in the order of the names. */
  readonly corrected: readonly string[]
}

/** The last failed reload. */
export interface ReloadError {
  readonly message: string
  /** The sequence number of the input `update/reload-failed`. */
  readonly seq: number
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
  /** The version of the code of the scripts. It is 1 at the start. */
  readonly version: number
  /** The digest of the set of `version`. A replay compares it with the library. */
  readonly digest: string
  /** `null` when the last load succeeded. */
  readonly reloadError: ReloadError | null
}
