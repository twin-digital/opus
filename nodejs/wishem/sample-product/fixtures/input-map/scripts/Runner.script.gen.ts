// Generated from Runner.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Runner" (ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14). */
export interface Props {
  /** The field "moveX" (fld_3ae88b11-fbcb-4cea-8af6-892060dd0ce2). */
  readonly moveX: number | undefined
  /** The field "moveY" (fld_db3e69cb-6080-4a15-ae70-3dd581f07ada). */
  readonly moveY: number | undefined
  /** The field "x" (fld_94485246-271f-4586-9b0c-f6952f768e70). */
  readonly x: number | undefined
  /** The field "sword" (fld_c80528cc-281d-45cf-8854-a73977370b26). */
  readonly sword: boolean | undefined
  /** The field "swings" (fld_6ae7a66e-eda0-4551-99f3-c32aecc420f0). */
  readonly swings: number | undefined
  /** The field "pad" (fld_dc0cef85-557d-439e-956d-b7bccbfaa075). */
  readonly pad: boolean | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Runner" (ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
