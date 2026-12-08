// Generated from Generator.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Generator" (ct_7d1e4a52-93b8-4c60-a2f5-8b0c6d3e1f49). */
export interface Props {
  /** The field "prompt" (fld_4e8b2c71-5d09-4a36-b1f8-6a3d9c0e2b57). */
  readonly prompt: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Generator" (ct_7d1e4a52-93b8-4c60-a2f5-8b0c6d3e1f49). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>

/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image'
