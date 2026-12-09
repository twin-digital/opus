// Generated from Roll.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Ball" (ct_48f410ff-486a-45d8-9ff0-066070f690da). */
export interface Props {
  /** The field "x" (fld_b597e73c-a192-4313-b72f-39d0b6981cf5). */
  readonly x: number | undefined
  /** The field "speed" (fld_ae97eacb-9a65-439c-903d-f2fe4081de4a). */
  readonly speed: number | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Ball" (ct_48f410ff-486a-45d8-9ff0-066070f690da). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
