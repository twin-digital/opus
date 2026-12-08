// Generated from Plain.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Plain" (ct_9a4f1b6e-3d72-4c85-b0e9-5f2a8c1d7e36). */
export interface Props {
  /** The field "note" (fld_1f6b8e04-9c27-4a5d-b318-6a0d3f7c2e89). */
  readonly note: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Plain" (ct_9a4f1b6e-3d72-4c85-b0e9-5f2a8c1d7e36). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
