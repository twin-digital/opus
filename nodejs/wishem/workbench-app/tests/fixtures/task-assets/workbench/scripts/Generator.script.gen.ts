// Generated from Generator.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Generator" (ct_6d2f9a13-4b7e-4c58-9e21-a8f3c0d5b746). */
export interface Props {
  /** The field "prompt" (fld_0c7b5e29-d314-4a8f-b260-9e1a4f8c3d57). */
  readonly prompt: string | undefined
  /** The field "service" (fld_93e1a6d4-2f08-4c7b-a5e9-4d8b1c6f0a32). */
  readonly service: string | undefined
  /** The field "target" (fld_5a4d8f13-b6c2-4e90-87af-1f3e9d2c7b64). */
  readonly target: string | undefined
  /** The field "outputs" (fld_c82f1b9e-7d45-4036-9c1b-6a0e5f4d8a29). */
  readonly outputs: readonly string[] | undefined
  /** The field "picked" (fld_2e6a9c04-f1b8-4d57-b3e6-8c5a0d7f1e93). */
  readonly picked: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_5a4d8f13-b6c2-4e90-87af-1f3e9d2c7b64). */
  readonly target: { readonly bytes: string | undefined }
}

/** The handlers of a script of the component type "Generator" (ct_6d2f9a13-4b7e-4c58-9e21-a8f3c0d5b746). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>

/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image'
