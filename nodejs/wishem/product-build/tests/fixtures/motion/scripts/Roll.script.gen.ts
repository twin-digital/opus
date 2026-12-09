// Generated from Roll.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Ball" (ct_e23eac79-de8a-4a8d-8775-9aec196f683a). */
export interface Props {
  /** The field "x" (fld_45271e4e-c492-4fee-b59b-9b6385e2a9a1). */
  readonly x: number | undefined
  /** The field "speed" (fld_a10b7a91-84f7-4104-bdc7-56b06007ad0a). */
  readonly speed: number | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Ball" (ct_e23eac79-de8a-4a8d-8775-9aec196f683a). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
