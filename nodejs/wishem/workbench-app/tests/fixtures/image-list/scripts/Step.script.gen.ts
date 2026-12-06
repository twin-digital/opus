// Generated from Step.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Step" (ct_c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f). */
export interface Props {
  /** The field "images" (fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a). */
  readonly images: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined
  /** The field "target" (fld_e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a8b). */
  readonly target: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a8b). */
  readonly target: { readonly images: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined }
}

/** The handlers of a script of the component type "Step" (ct_c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
