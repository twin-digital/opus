// Generated from Count.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Counter" (ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d). */
export interface Props {
  /** The field "count" (fld_ef085a2e-22ef-4409-bac4-9cd5648d0705). */
  readonly count: number | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Counter" (ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
