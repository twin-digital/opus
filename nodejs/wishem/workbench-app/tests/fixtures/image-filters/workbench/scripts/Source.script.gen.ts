// Generated from Source.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Source" (ct_97510000-0000-4000-8000-000000000000). */
export interface Props {
  /** The field "service" (fld_97510000-0000-4000-8000-000000000001). */
  readonly service: string | undefined
  /** The field "count" (fld_97510000-0000-4000-8000-000000000002). */
  readonly count: number | undefined
  /** The field "images" (fld_97510000-0000-4000-8000-000000000003). */
  readonly images: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined
  /** The field "target" (fld_97510000-0000-4000-8000-000000000004). */
  readonly target: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_97510000-0000-4000-8000-000000000004). */
  readonly target: { readonly images: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined }
}

/** The handlers of a script of the component type "Source" (ct_97510000-0000-4000-8000-000000000000). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>

/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image'
