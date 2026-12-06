// Generated from AppBar.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "AppBar" (ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34). */
export interface Props {
  /** The field "title" (fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62). */
  readonly title: string | undefined
  /** The field "renames" (fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45). */
  readonly renames: number | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "AppBar" (ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
