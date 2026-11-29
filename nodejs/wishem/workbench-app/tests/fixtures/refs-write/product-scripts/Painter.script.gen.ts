// Generated from Painter.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Painter" (ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f). */
export interface Props {
  /** The field "target" (fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a). */
  readonly target: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a). */
  readonly target: { readonly image: string | undefined }
}

/** The handlers of a script of the component type "Painter" (ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
