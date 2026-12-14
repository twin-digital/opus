// Generated from Flip.script.json and the definition of its component type. Do not edit.
// To write this file again: writeScript

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Flip" (ct_00000000-0000-4000-8000-000000000000). */
export interface Props {
  /** The field "name" (fld_00000000-0000-4000-8000-000000000000). */
  readonly name: string | undefined
  /** The field "input" (fld_00000000-0000-4000-8000-000000000001). */
  readonly input: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined
  /** The field "output" (fld_00000000-0000-4000-8000-000000000002). */
  readonly output: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined
  /** The field "runs" (fld_00000000-0000-4000-8000-000000000003). */
  readonly runs: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined
  /** The field "run" (fld_00000000-0000-4000-8000-000000000004). */
  readonly run: number | undefined
  /** The field "made" (fld_00000000-0000-4000-8000-000000000005). */
  readonly made: string | undefined
  /** The field "taken" (fld_00000000-0000-4000-8000-000000000006). */
  readonly taken: readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined
  /** The field "problem" (fld_00000000-0000-4000-8000-000000000007). */
  readonly problem: string | undefined
  /** The field "spent" (fld_00000000-0000-4000-8000-000000000008). */
  readonly spent: number | undefined
}

/** The settings of the stage type. */
export type Settings = Record<string, never>

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Flip" (ct_00000000-0000-4000-8000-000000000000). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
