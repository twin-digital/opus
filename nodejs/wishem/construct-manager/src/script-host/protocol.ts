import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import type { InputProblem, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import type { ReloadResult, ScriptDigests, TasksPart, UpdatePart } from '@thrashplay/wishem-update'

/**
 * One scan of the scripts folder. With no `version` and no `error`, a save changed no script.
 */
export interface HostScan {
  /**
   * The version of `update/reload`: a new version, or the last version when the scan cleared a failed load.
   */
  version?: number
  digest?: string
  changed: readonly string[]
  /**
   * The message of `update/reload-failed`.
   */
  error?: string
}

/**
 * The parts of the joined state that the script process gets.
 */
export interface HostState {
  store: Model
  time?: unknown
  /**
   * The part `tasks`, when the hub has it.
   */
  tasks?: TasksPart
  /**
   * The part of the byte index, when the update subsystem has `byteIndex`.
   */
  bytes?: ByteIndexPart
  /**
   * The model of the store `product`, when the host has the target `product` and the hub has the part.
   */
  product?: Model
  /**
   * The byte index of the store `product`.
   */
  'product-bytes'?: ByteIndexPart
}

/**
 * What the workbench process sends to the script process.
 */
export type HostRequest =
  | {
      id: number
      type: 'apply'
      part: UpdatePart
      input: RecordedInput
      state: HostState
      /**
       * The result of `isPerson` for the source of the input, when the host has `isPerson`.
       */
      person?: boolean
    }
  /**
   * Starts the script process: the folder to load and the options of the watch.
   */
  | {
      type: 'start'
      folder: string
      /**
       * The built-in scripts folder that the process loads with `folder`.
       */
      builtInScripts?: string
      /**
       * The IDs of the other stores that a script can name. The store of each has the byte index `<ID>-bytes`.
       */
      targets: readonly string[]
      byteIndex?: string
      /**
       * The update subsystem has the gate of `isPerson`: each `apply` has `person`.
       */
      gated?: boolean
      quietMs?: number
      warnEvery?: number
      /**
       * The versions of the process before a restart. With it, the process waits for `watch` to watch the folder.
       */
      earlier?: [number, ScriptDigests][]
      /**
       * The version of the part `update` at a restart: `changed` of `ready` compares with it.
       */
      from?: number
    }
  /**
   * Asks for the digests of each version of the library.
   */
  | { id: number; type: 'versions' }
  /**
   * Starts the watch of a process that started with `earlier`.
   */
  | { type: 'watch' }
  /**
   * The result of the submit of the scan `scan`.
   */
  | { type: 'scanned'; scan: number; result: ReloadResult | SubmitResult }
  | { type: 'close' }

/**
 * What the script process sends to the workbench process.
 */
export type HostReply =
  | {
      type: 'ready'
      initial: UpdatePart
      inputs: readonly string[]
      pid: number
      /**
       * The version of the loaded set.
       */
      version: number
      digest: string
      digests: Readonly<Record<string, string>>
      /**
       * The names of the scripts that differ from the version `from` of `start`.
       */
      changed: readonly string[]
    }
  | { id: number; type: 'versions'; versions: [number, ScriptDigests][] }
  | { type: 'start-failed'; message: string }
  | { id: number; type: 'part'; part: UpdatePart }
  | { id: number; type: 'same' }
  | { id: number; type: 'refused'; problems: InputProblem[] }
  | { id: number; type: 'error'; message: string }
  | ({ type: 'scan'; scan: number } & HostScan)
  /**
   * A line that a script writes. The script process sends it over IPC and is the only source of `line` messages.
   * The standard output and the standard error of the process go to the terminal of the workbench as raw text.
   */
  | { type: 'line'; text: string }
  /**
   * A line of `watchProductScripts`.
   */
  | { type: 'watch-line'; text: string }

/**
 * The request of one `apply` call.
 */
export type ApplyRequest = Extract<HostRequest, { type: 'apply' }>
