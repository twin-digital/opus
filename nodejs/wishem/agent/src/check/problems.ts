import type { ComponentTypeDefinition, Id, PropMap } from '@thrashplay/wishem-core'

export type CodeKind = 'script' | 'view'

export interface CodeProblem {
  /**
   * For example `Color.ts` or `Color.script.json`.
   */
  readonly file: string
  readonly message: string
  /**
   * From 1.
   */
  readonly line?: number
  readonly column?: number
  /**
   * For example `TS2322`.
   */
  readonly code?: string
}

export interface CodeCheck {
  /**
   * Empty: the code passes. At most 50.
   */
  readonly problems: readonly CodeProblem[]
  /**
   * The number of the problems that `problems` does not hold.
   */
  readonly more: number
  /**
   * The warnings of the generator.
   */
  readonly warnings: readonly string[]
  /**
   * The prop map. No value: the sidecar gives no types.
   */
  readonly props?: PropMap
  /**
   * The text of the generated file.
   */
  readonly types?: string
  /**
   * The keys of the default export of a script, in the order of the code. No value for a view.
   */
  readonly handlers?: readonly string[]
}

/**
 * What the check gets for one check.
 */
/**
 * The answer for a path: a text, `true` (a file that the check does not read as text), `null` (no file), or the link
 * on a path of a script.
 */
export type FileAnswer = string | true | null | { readonly link: string }

export interface CodeRequest {
  kind: CodeKind
  /**
   * The name of a script or a view. With `helper: true`, the file name of a helper file, for example `rules.ts`.
   */
  name: string
  code: string
  /**
   * The text of the sidecar. Empty for a helper file.
   */
  sidecar: string
  definitions: readonly ComponentTypeDefinition[]
  folder: string
  root: string
  others: readonly { name: string; componentType: Id }[]
  /**
   * The code files of the scripts folder that are links.
   */
  links?: readonly string[]
  /**
   * Package name → real package folder that a view imports. No value: a view imports no such package.
   */
  viewPackages?: Readonly<Record<string, string>>
  /**
   * True: the check is for a helper file. It has no sidecar, no generated types, and no default export.
   */
  helper?: boolean
}

/**
 * What the process gets to resolve the specifiers of a package from the scripts folder of a side.
 */
export interface ResolveRequest {
  /**
   * The absolute path of the scripts folder `<root>/<side>/scripts`.
   */
  folder: string
  specifiers: readonly string[]
}

/**
 * True for a path with a `node_modules` segment.
 */
export const isInModules = (path: string): boolean => path.split('/').includes('node_modules')

export const MAX_PROBLEMS = 50
export const MAX_MESSAGE = 1000

const ABSOLUTE_PATH = /(?<![\w.:/@-])\/(?:[\w@.+~-]+\/)+[\w@.+~-]+/g

/**
 * Removes the root with a separator and cuts each other absolute path to its package part or its base name.
 */
export const cleanMessage = (message: string, root: string): string => {
  const prefix = root.endsWith('/') ? root : `${root}/`
  return message.replaceAll(prefix, '').replaceAll(ABSOLUTE_PATH, (path) => {
    const marker = 'node_modules/'
    const index = path.lastIndexOf(marker)
    return index >= 0 ? path.slice(index + marker.length) : path.slice(path.lastIndexOf('/') + 1)
  })
}

/**
 * Cuts the messages, removes the double problems, and keeps the first 50.
 */
export const finishProblems = (problems: readonly CodeProblem[]): { problems: CodeProblem[]; more: number } => {
  const seen = new Set<string>()
  const unique: CodeProblem[] = []
  for (const problem of problems) {
    const cut = { ...problem, message: problem.message.slice(0, MAX_MESSAGE) }
    const key = JSON.stringify([cut.file, cut.line, cut.column, cut.message])
    if (!seen.has(key)) {
      seen.add(key)
      unique.push(cut)
    }
  }
  return { problems: unique.slice(0, MAX_PROBLEMS), more: Math.max(0, unique.length - MAX_PROBLEMS) }
}
