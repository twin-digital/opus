import type { ByteEntry } from '@thrashplay/wishem-core'
import type { InputProblem, JoinedState, Port, RecordedInput } from '@thrashplay/wishem-hub'
import type { PlayTestLauncher, PlayTestValue } from '@thrashplay/wishem-construct-manager/node'
import type { StageType } from '@thrashplay/wishem-image-pipeline'
import type { PipelineHistory } from '@thrashplay/wishem-image-pipeline/node'
import type { CodeChecker } from '../check/checker.js'
import type { WishAnswer } from '../wishes/answer.js'

export type {
  PlayTestConstruct,
  PlayTestLauncher,
  PlayTestResult,
  PlayTestValue,
} from '@thrashplay/wishem-construct-manager/node'

export type Target = 'workbench' | 'product'

export interface TargetFolders {
  /**
   * The absolute path of the folder of the React views and their sidecars.
   */
  views?: string
  /**
   * The absolute path of the folder of the scripts and their sidecars.
   */
  scripts?: string
  /**
   * The absolute path of the folder of the kept play-tests. Only the product has it.
   */
  tests?: string
  /**
   * The absolute path of a folder around `views` whose files a view can import. Default: `views`.
   */
  viewsImportRoot?: string
  /**
   * Package name → real package folder. A view of this target imports these names.
   */
  viewPackages?: Readonly<Record<string, string>>
  /**
   * The folders that a tool does not write. Default: none.
   */
  readOnly?: readonly ('scripts' | 'views')[]
}

export interface PutBytesOptions {
  mediaType?: string
  name?: string
}

export type PutBytesResult =
  { ok: true; hash: string; entry: ByteEntry } | { ok: false; reason: string; problems: readonly InputProblem[] }

/**
 * Keeps bytes in the byte storage of a target and gives their hash.
 * `StoredBytes` of `host-nodejs` meets this type.
 */
export interface ByteWriter {
  put(data: Uint8Array, options?: PutBytesOptions): Promise<PutBytesResult>
  /**
   * The bytes of a hash, or `undefined` when the storage does not have them.
   */
  read(hash: string): Promise<Uint8Array | undefined>
  /**
   * The asset file of a `bytes` value of an asset, or `undefined` when the value has none.
   */
  fileOf(asset: string, component: string, field: string): string | undefined
  /**
   * The byte index entry of a hash. Adds the entry from the hidden store when the index has none.
   */
  ensure?(hash: string): Promise<ByteEntry | undefined>
}

/**
 * The metadata of the version of a package that the install takes, or the reason that the view failed.
 * `young` is set when no version of the range is old enough for the install.
 */
export type ViewResult =
  | {
      ok: true
      version: string
      /**
       * `dist.unpackedSize` of the version, or null.
       */
      size: number | null
      /**
       * The number of the dependencies.
       */
      dependencies: number
      installScript: boolean
      /**
       * The publish time of the version, or null.
       */
      published: string | null
    }
  | { ok: false; reason: string; young?: true }

/**
 * The packages of the project for the tools: the root, and the view of the metadata of a package.
 */
export interface PackageView {
  /**
   * The root of the project.
   */
  readonly root: string
  /**
   * Reads the metadata of the package. Never rejects.
   */
  readonly view: (request: { name: string; range: string; signal: AbortSignal }) => Promise<ViewResult>
}

/**
 * The package request of a wish session that a call of `addPackage` has not ended.
 */
export interface OpenRequest {
  /**
   * The `seq` of the input `agent/ask`.
   */
  seq: number
  name: string
  range: string
  side: 'workbench' | 'product'
  stage: 'waiting' | 'installing'
  /**
   * The `seq` of the input `packages/add`. Set in the stage `installing`.
   */
  addSeq?: number
  /**
   * The time (ms since the epoch) at which the install limit passes. Set in the stage `installing`.
   */
  installDeadline?: number
  /**
   * The send of `packages/add`, in flight or done. Ends with `undefined`, or with the error result of the send.
   */
  adding?: Promise<ToolResult | undefined>
}

/**
 * The call of `addPackage` that reads the view and sends `agent/ask`. A call with the same input waits for `ready`.
 */
export interface AskingRequest {
  name: string
  range: string
  side: 'workbench' | 'product'
  ready: Promise<OpenRequest | ToolResult>
}

/**
 * The end of the send of the event `run`: the `seq` of its input, or the error result.
 */
export type RunSend = { ok: true; seq: number } | { ok: false; result: ToolResult }

/**
 * The run that the designer is asked about.
 */
export interface AskedRun {
  component: string
  /**
   * The name of the stage.
   */
  stage: string
  file: string
  price: number | 'unknown' | null
  /**
   * The source hash of the component.
   */
  mark: string
  values?: Record<string, unknown>
}

/**
 * The run question of a wish session that a call of `runStage` has not ended.
 */
export interface OpenRun {
  /**
   * The `seq` of the input `agent/ask`.
   */
  seq: number
  asset: string
  /**
   * The argument `stage` of the call.
   */
  stage: string
  /**
   * The component of the stage that the designer is asked about.
   */
  component: string
  run: AskedRun
  /**
   * The send of the event `run`, in flight or done. A failure when the run of the approval changed.
   */
  sending?: Promise<RunSend>
}

/**
 * The state that the package tools and `runStage` keep in a wish session between two calls.
 */
export interface SessionState {
  openRequest?: OpenRequest
  asking?: AskingRequest
  openRun?: OpenRun
  /**
   * The code paths that an accepted input of the session set, as `<part id>:<path>`.
   */
  touched?: Set<string>
  /**
   * The touched paths that the part did not have before the first input of the session that set them.
   */
  added?: Set<string>
}

/**
 * The options of the tool `playTest`.
 */
export interface PlayTestOptions {
  launch: PlayTestLauncher
  /**
   * Gets each output line of a play-test construct. Default: none.
   */
  onLine?: (construct: string, line: string) => void
  /**
   * For tests only: the limit of one run, in ms from the end of the launch. Default 60000.
   */
  limitMs?: number
  /**
   * For tests only: the limit of the wait for the script files, in ms. Default 5000.
   */
  filesLimitMs?: number
  /**
   * For tests only: the limit of the wait for one input, in ms. Default 5000.
   */
  stepWaitMs?: number
  /**
   * For tests only: the total limit of one call of `runPlayTests`, in ms from its start. Default 240000.
   */
  runAllLimitMs?: number
}

/**
 * The play-tests of one tool server: the options, the number of the last construct, and the play-test that runs.
 */
export interface PlayTestRunner {
  readonly options: PlayTestOptions
  count: number
  running?: { readonly stop: () => void; readonly done: Promise<unknown> } | undefined
}

/**
 * The reader of the product construct `play`.
 */
export interface GameReader {
  /**
   * The state of the construct `play`, or `undefined` when it is not live.
   */
  read(): JoinedState | undefined
}

/**
 * The held fault of `play`.
 */
export interface ReadGameFault {
  script: string
  event: string
  entity: string
  component: string
  message: string
}

/**
 * A script of `play` that waits for a field.
 */
export interface ReadGameWaiting {
  script: string
  componentType: string
  missing: { prop: string; field: string }[]
}

/**
 * The result of the tool `readGame`.
 */
export interface ReadGameResult {
  construct: 'play'
  time: { ticks: number; now: number; running: boolean }
  values: PlayTestValue[]
  fault: ReadGameFault | null
  waiting: ReadGameWaiting[]
}

export type ToolResult =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>>; readonly text?: string }
  | { readonly ok: false; readonly text: string; readonly value?: Readonly<Record<string, unknown>> }

/**
 * One image that a tool of a wish kept.
 */
export interface ImageCall {
  wish: string
  tool: string
  hash: string
}

/**
 * The time of one tool call. `start` is `performance.now()` at the start of the call.
 */
export interface CallRow {
  tool: string
  start: number
  /**
   * The duration of the call in ms.
   */
  ms: number
  /**
   * The sum of the durations of the code checks of the call in ms.
   */
  checkMs: number
  ok: boolean
}

/**
 * The project folder of an installed workbench and the files in it that the tools never read.
 */
export interface ProjectFolder {
  /**
   * The absolute path of the project folder.
   */
  readonly root: string
  /**
   * The absolute paths of files that the tools never read, for example the secret store.
   */
  readonly hidden: readonly string[]
}

export interface ToolContext {
  readonly port: Port
  /**
   * The project folder. Only an installed workbench has it.
   */
  readonly project?: ProjectFolder
  /**
   * The wish ID: the source of each input of the session.
   */
  readonly wish: string
  readonly stores: Readonly<Record<Target, string>>
  readonly folders: Readonly<Partial<Record<Target, TargetFolders>>>
  /**
   * The byte storage of each target that has one.
   */
  readonly bytes: Readonly<Partial<Record<Target, ByteWriter>>>
  /**
   * The part of the byte index of each target.
   */
  readonly byteIndexes: Readonly<Record<Target, string>>
  /**
   * The code part of each target.
   */
  readonly codeParts: Readonly<Record<Target, string>>
  readonly guideFolder: string
  /**
   * The packages of the project. Not set when the workbench has no project packages.
   */
  readonly packages?: PackageView
  /**
   * The ID of the part `packages`.
   */
  readonly packagesPart: string
  readonly checker: CodeChecker
  /**
   * Resolves when the wish session closes.
   */
  readonly whenClosed: Promise<void>
  /**
   * The state of the wish session that the package tools and `runStage` keep between calls.
   */
  readonly session: SessionState
  /**
   * The limit of one install, in ms from `packages/add`. Default 360000. For tests.
   */
  readonly installLimitMs?: number
  /**
   * The limit of one call of `addPackage`, and of the wait of `runStage` for the designer, in ms. Default `CALL_LIMIT_MS`. For tests.
   */
  readonly callLimitMs?: number
  readonly isOpen: () => boolean
  /**
   * `hub.record()` of the tool server.
   */
  readonly record: () => readonly RecordedInput[]
  /**
   * Keeps the answer of the agent in the wish session.
   */
  readonly setAnswer: (answer: WishAnswer) => void
  readonly holdBeforeSubmit?: (tool: string) => Promise<void>
  /**
   * Called after a tool keeps an image in a byte storage, with the wish, the tool, and the hash.
   */
  readonly onImageCall?: (call: ImageCall) => void
  /**
   * The play-tests of the tool server. Not set when the tool server has no launcher.
   */
  readonly playTest?: PlayTestRunner
  /**
   * The reader of `play`. Not set when the workbench cannot read the game.
   */
  readonly game?: GameReader
  /**
   * The stage types of the workbench now. Not set: the workbench has none.
   */
  readonly stageTypes?: () => readonly StageType[]
  /**
   * The earlier states of the image assets. Not set: the workbench keeps none.
   */
  readonly history?: PipelineHistory | undefined
  /**
   * Gets the row of each tool call, also a call that throws.
   */
  readonly onCall?: (row: CallRow) => void
}

export type Tool<A> = (context: ToolContext, args: A) => Promise<ToolResult>
