import type { ComponentTypeDefinition, Id, PropMap } from '@thrashplay/wishem-core'

export type CodeKind = 'script' | 'view'

export interface CodeProblem {
  /** For example `Color.ts` or `Color.script.json`. */
  readonly file: string
  readonly message: string
  /** From 1. */
  readonly line?: number
  readonly column?: number
  /** For example `TS2322`. */
  readonly code?: string
}

export interface CodeCheck {
  /** Empty: the code passes. At most 50. */
  readonly problems: readonly CodeProblem[]
  /** The number of the problems that `problems` does not hold. */
  readonly more: number
  /** The warnings of the generator. */
  readonly warnings: readonly string[]
  /** The prop map. No value: the sidecar gives no types. */
  readonly props?: PropMap
  /** The text of the generated file. */
  readonly types?: string
}

/** What the check gets for one check. */
export interface CodeRequest {
  kind: CodeKind
  name: string
  code: string
  sidecar: string
  definitions: readonly ComponentTypeDefinition[]
  folder: string
  root: string
  others: readonly { name: string; componentType: Id }[]
}
