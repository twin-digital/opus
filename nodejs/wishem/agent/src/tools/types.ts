import type { Port } from '@thrashplay/wishem-hub'
import type { CodeChecker } from '../check/checker.js'

export type Target = 'workbench' | 'product'

export interface TargetFolders {
  /** The absolute path of the folder of the React views and their sidecars. */
  views?: string
  /** The absolute path of the folder of the scripts and their sidecars. */
  scripts?: string
  /** The absolute path of a folder around `views` whose files a view can import. Default: `views`. */
  viewsImportRoot?: string
}

export type ToolResult =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>>; readonly text?: string }
  | { readonly ok: false; readonly text: string; readonly value?: Readonly<Record<string, unknown>> }

export interface ToolContext {
  readonly port: Port
  readonly stores: Readonly<Record<Target, string>>
  readonly folders: Readonly<Partial<Record<Target, TargetFolders>>>
  readonly guideFolder: string
  readonly checker: CodeChecker
  readonly isOpen: () => boolean
  readonly holdBeforeSubmit?: (tool: string) => Promise<void>
}

export type Tool<A> = (context: ToolContext, args: A) => Promise<ToolResult>
