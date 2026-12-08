// Generated from Keyed.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Keyed" (ct_2c8d5e17-4a93-4b60-8f21-7d3e9a0c5b48). */
export interface Props {
  /** The field "service" (fld_3b7e2a91-6c54-4f08-9d1b-8e5a0c4f7d23). */
  readonly service: string | undefined
  /** The field "note" (fld_8d0c4f73-1a2e-4b96-8c57-2f9b6e3a1d45). */
  readonly note: string | undefined
  /** The field "image" (fld_5a9e1d28-7b43-4c0f-a682-4d7c2b8f9e10). */
  readonly image: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Keyed" (ct_2c8d5e17-4a93-4b60-8f21-7d3e9a0c5b48). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>

/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image'
