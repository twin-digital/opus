import type { ByteEntry } from '@thrashplay/wishem-core'
import type { InputProblem, Port, RecordedInput } from '@thrashplay/wishem-hub'
import type { CodeChecker } from '../check/checker.js'
import type { WishAnswer } from '../wishes/answer.js'

export type Target = 'workbench' | 'product'

export interface TargetFolders {
  /** The absolute path of the folder of the React views and their sidecars. */
  views?: string
  /** The absolute path of the folder of the scripts and their sidecars. */
  scripts?: string
  /** The absolute path of a folder around `views` whose files a view can import. Default: `views`. */
  viewsImportRoot?: string
  /** The folders that a tool does not write. Default: none. */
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
}

/**
 * The metadata of the version of a package that the install takes, or the reason that the view failed.
 * `young` is set when no version of the range is old enough for the install.
 */
export type ViewResult =
  | {
      ok: true
      version: string
      /** `dist.unpackedSize` of the version, or null. */
      size: number | null
      /** The number of the dependencies. */
      dependencies: number
      installScript: boolean
      /** The publish time of the version, or null. */
      published: string | null
    }
  | { ok: false; reason: string; young?: true }

/** The packages of the project for the tools: the root, and the view of the metadata of a package. */
export interface PackageView {
  /** The root of the project. */
  readonly root: string
  /** Reads the metadata of the package. Never rejects. */
  readonly view: (request: { name: string; range: string; signal: AbortSignal }) => Promise<ViewResult>
}

export type ToolResult =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>>; readonly text?: string }
  | { readonly ok: false; readonly text: string; readonly value?: Readonly<Record<string, unknown>> }

export interface ToolContext {
  readonly port: Port
  /**
   * The wish ID: the source of each input of the session.
   */
  readonly wish: string
  readonly stores: Readonly<Record<Target, string>>
  readonly folders: Readonly<Partial<Record<Target, TargetFolders>>>
  /** The byte storage of each target that has one. */
  readonly bytes: Readonly<Partial<Record<Target, ByteWriter>>>
  /** The part of the byte index of each target. */
  readonly byteIndexes: Readonly<Record<Target, string>>
  /** The code part of each target. */
  readonly codeParts: Readonly<Record<Target, string>>
  readonly guideFolder: string
  /** The packages of the project. Not set when the workbench has no project packages. */
  readonly packages?: PackageView
  readonly checker: CodeChecker
  readonly isOpen: () => boolean
  /** `hub.record()` of the tool server. */
  readonly record: () => readonly RecordedInput[]
  /**
   * Keeps the answer of the agent in the wish session.
   */
  readonly setAnswer: (answer: WishAnswer) => void
  readonly holdBeforeSubmit?: (tool: string) => Promise<void>
}

export type Tool<A> = (context: ToolContext, args: A) => Promise<ToolResult>
