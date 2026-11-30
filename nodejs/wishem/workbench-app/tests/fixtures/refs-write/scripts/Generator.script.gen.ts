// Generated from Generator.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Generator" (ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e). */
export interface Props {
  /** The field "target" (fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f). */
  readonly target: string | undefined
  /** The field "prompt" (fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d). */
  readonly prompt: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f). */
  readonly target: { readonly image: string | undefined }
}

/** The handlers of a script of the component type "Generator" (ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
