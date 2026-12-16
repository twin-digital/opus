import type { EditorState } from '@codemirror/state'
import type { CodeProblem } from '@thrashplay/wishem-agent'
import type { CodePart } from '@thrashplay/wishem-core'

/**
 * The text of one file in the editor, while the panel is open.
 */
export interface CodeDraft {
  /**
   * The text of the file at the load or at the last save.
   */
  base: string
  state: EditorState
  /**
   * The problems of the last save.
   */
  problems?: readonly CodeProblem[]
  /**
   * The count of problems that the check found beyond `problems`.
   */
  more?: number
  /**
   * The status line of the last save of the file.
   */
  note?: string
}

const SCRIPT = /^scripts\/([A-Za-z][A-Za-z0-9]*)\.ts$/
const VIEW = /^views\/([A-Za-z][A-Za-z0-9]*)\.tsx$/

/**
 * True for the script or the view of a product type with its sidecar in the code part. Each other file is read-only.
 */
export const isEditable = (target: 'product' | 'workbench', path: string, code: CodePart): boolean => {
  if (target !== 'product' || !Object.hasOwn(code, path)) {
    return false
  }
  const script = SCRIPT.exec(path)
  if (script !== null) {
    return Object.hasOwn(code, `scripts/${script[1]}.script.json`)
  }
  const view = VIEW.exec(path)
  return view !== null && Object.hasOwn(code, `views/${view[1]}.view.json`)
}

/**
 * True when the text of the editor differs from the text of the file at the load or at the last save.
 */
export const isDirty = (draft: CodeDraft): boolean => draft.state.doc.toString() !== draft.base
