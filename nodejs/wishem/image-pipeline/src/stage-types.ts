import type { FieldType, Id, PropMap } from '@thrashplay/wishem-core'
import type { StageSidecar } from '@thrashplay/wishem-scripts'

/**
 * A component type whose script sidecar has the key `stage`.
 */
export interface StageType {
  readonly componentType: Id
  readonly label: string
  readonly builtIn: boolean
  readonly stage: StageSidecar
  readonly props: PropMap
}

/**
 * The fields that each stage type has, found by their labels.
 */
export const STANDARD_FIELDS = [
  { name: 'name', type: 'string' },
  { name: 'input', type: 'image-list' },
  { name: 'output', type: 'image-list' },
  { name: 'runs', type: 'image-list' },
  { name: 'run', type: 'number' },
  { name: 'made', type: 'string' },
  { name: 'taken', type: 'image-list' },
  { name: 'problem', type: 'string' },
  { name: 'spent', type: 'number' },
] as const satisfies readonly { readonly name: string; readonly type: FieldType }[]

export type StandardName = (typeof STANDARD_FIELDS)[number]['name']
