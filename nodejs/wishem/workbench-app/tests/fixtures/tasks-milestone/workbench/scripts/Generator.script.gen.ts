// Generated from Generator.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Generator" (ct_9a1c4e20-5b7d-4f31-8c62-1d0e3a5b7c91). */
export interface Props {
  /** The field "service" (fld_5c0e7a12-3b84-4d6f-9a21-0f8c4e6b1d37). */
  readonly service: string | undefined
  /** The field "prompt" (fld_81f3b9d4-6a25-4c70-b8e9-2d5a1f7c0e43). */
  readonly prompt: string | undefined
  /** The field "image" (fld_2e9a5c71-0d46-4b38-a1f5-7c3e9b0d6a82). */
  readonly image: string | undefined
  /** The field "round" (fld_c47d1e96-8f02-4a5b-93c8-5b1a7e2f4d09). */
  readonly round: number | undefined
  /** The field "note" (fld_6b2f8a05-9e13-47cd-8d74-e0a5c3f19b26). */
  readonly note: string | undefined
  /** The field "target" (fld_f90a3d68-1c57-4e2a-b406-8d2f6a9e7c15). */
  readonly target: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_f90a3d68-1c57-4e2a-b406-8d2f6a9e7c15). */
  readonly target: { readonly image: string | undefined; readonly round: number | undefined }
}

/** The handlers of a script of the component type "Generator" (ct_9a1c4e20-5b7d-4f31-8c62-1d0e3a5b7c91). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>

/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image'
