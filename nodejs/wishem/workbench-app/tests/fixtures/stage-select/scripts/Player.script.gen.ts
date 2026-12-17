// Generated from Player.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Player" (ct_791be2b4-19c0-497b-869d-20bd038597ec). */
export interface Props {
  /** The field "jumps" (fld_ad728115-f368-4c90-b2f4-d6b2567ca6bf). */
  readonly jumps: number | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Player" (ct_791be2b4-19c0-497b-869d-20bd038597ec). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
