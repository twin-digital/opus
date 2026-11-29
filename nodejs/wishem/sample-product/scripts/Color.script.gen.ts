// Generated from Color.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Color" (ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512). */
export interface Props {
  /** The field "color" (fld_694d6cb2-97e8-444e-961e-aa76744837fb). */
  readonly color: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Color" (ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
