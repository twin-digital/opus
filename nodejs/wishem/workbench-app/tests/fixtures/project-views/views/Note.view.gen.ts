// Generated from Note.view.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { ViewTools } from '@thrashplay/wishem-renderer-react'

/** The values that `wishem.setField` takes for the component type "Note" (ct_5a1e0b2c-3d4f-4a56-8b7c-9d0e1f2a3b4c). */
export interface Values {
  /** The field "text" (fld_6b2f1c3d-4e5a-4b67-9c8d-0e1f2a3b4c5d). */
  readonly text: string
}

/** The fields of the component type "Note" (ct_5a1e0b2c-3d4f-4a56-8b7c-9d0e1f2a3b4c). */
export interface Props {
  /** The field "text" (fld_6b2f1c3d-4e5a-4b67-9c8d-0e1f2a3b4c5d). */
  readonly text: string | undefined
  /** Sends inputs for this component. */
  readonly wishem: ViewTools<Values>
}
