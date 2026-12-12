// Generated from Maker.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Maker" (ct_e4a07c18-6d23-4b95-8f0e-3a9b1d5c2f67). */
export interface Props {
  /** The field "title" (fld_6b2d9e14-3c70-4a85-91f8-d0e4a7c13b52). */
  readonly title: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Maker" (ct_e4a07c18-6d23-4b95-8f0e-3a9b1d5c2f67). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
