import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import type { InputProblem, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import type { ReloadResult, TasksPart, UpdatePart } from '@thrashplay/wishem-update'

/**
 * One scan of the scripts folder.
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
    }
  /**
   * Starts the script process: the folder to load and the options of the watch.
   */
  | {
      type: 'start'
      folder: string
      /**
       * The IDs of the other stores that a script can name. The store of each has the byte index `<ID>-bytes`.
       */
      targets: readonly string[]
      byteIndex?: string
      quietMs?: number
      warnEvery?: number
    }
  /**
   * The result of the submit of the scan `scan`.
   */
  | { type: 'scanned'; scan: number; result: ReloadResult | SubmitResult }
  | { type: 'close' }

/**
 * What the script process sends to the workbench process.
 */
export type HostReply =
  | { type: 'ready'; initial: UpdatePart; inputs: readonly string[]; pid: number }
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
