// Generated from Shot.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Shot" (ct_6e1b9c42-8f05-4d3a-a7c8-1b4e6f9d2a70). */
export interface Props {
  /** The field "note" (fld_7c2a5f90-4e18-4b73-9a06-3c8f1d5b7e42). */
  readonly note: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Shot" (ct_6e1b9c42-8f05-4d3a-a7c8-1b4e6f9d2a70). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>

/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image'
