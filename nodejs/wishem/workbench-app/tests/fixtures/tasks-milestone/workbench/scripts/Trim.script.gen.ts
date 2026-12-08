// Generated from Trim.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Trim" (ct_3d6f8b14-2a9c-4e07-b5d3-7f1a0c4e8b26). */
export interface Props {
  /** The field "image" (fld_14d8c2f7-5b90-4a63-9e1d-a6f0b3c72e58). */
  readonly image: string | undefined
  /** The field "round" (fld_a3e07b4c-d219-4f85-8b6a-9c4d1e50f73b). */
  readonly round: number | undefined
  /** The field "size" (fld_7f5b19e3-2c68-4d04-a597-3e8a0b6d4c21). */
  readonly size: number | undefined
  /** The field "seen" (fld_d062a8f5-7e4b-4c19-b32e-1a9f5d7c8e04). */
  readonly seen: number | undefined
  /** The field "next" (fld_48c9e1a0-b3f7-4256-8f0c-6d2e7a4b9c83). */
  readonly next: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "next" (fld_48c9e1a0-b3f7-4256-8f0c-6d2e7a4b9c83). */
  readonly next: { readonly image: string | undefined; readonly round: number | undefined }
}

/** The handlers of a script of the component type "Trim" (ct_3d6f8b14-2a9c-4e07-b5d3-7f1a0c4e8b26). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
