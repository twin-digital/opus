// Generated from Move.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Move" (ct_ec146506-ce19-4eec-a438-f60fe9a40a37). */
export interface Props {
  /** The field "target" (fld_f2bfaa9c-f44e-41c0-9177-8d139585ab81). */
  readonly target: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target". */
  readonly target: {
    readonly x: number | undefined
    readonly y: number | undefined
  }
}

/** The handlers of a script of the component type "Move" (ct_ec146506-ce19-4eec-a438-f60fe9a40a37). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
