import type { CodeCheck, CodeProblem } from '../check/checker.js'
import { CodeCheckError } from '../check/checker.js'
import { codeInputs } from '@thrashplay/wishem-core'
import { builtInNameRefusal } from './built-in-types.js'
import { submit } from './change.js'
import { checkSidecar } from './code-state.js'
import { FolderError } from './folders.js'
import { prepareFiles, runCheck, SCRIPT, VIEW } from './write-code.js'
import type { Kind } from './write-code.js'
import type { Target, ToolContext } from './types.js'

/**
 * The source of each input of a save of a person.
 */
export const CODE_EDITOR_SOURCE = 'code-editor'

export interface SaveCodeArgs {
  readonly target: Target
  /**
   * `scripts/<name>.ts` or `views/<name>.tsx`.
   */
  readonly path: string
  readonly code: string
  /**
   * The text of the file that the person saw when the edit started.
   */
  readonly base: string
}

export type SaveCodeOutcome =
  | { status: 'saved'; seq: number; problems: CodeProblem[]; more: number; checkNote?: string }
  | { status: 'unchanged'; problems: CodeProblem[]; more: number; checkNote?: string }
  | { status: 'changed'; text: string }
  | { status: 'refused'; text: string }

export type SaveCodeContext = Pick<
  ToolContext,
  'port' | 'stores' | 'folders' | 'codeParts' | 'session' | 'checker' | 'isOpen' | 'holdBeforeSubmit'
>

const PATH_RULE = /^(?:scripts\/([A-Za-z][A-Za-z0-9]*)\.ts|views\/([A-Za-z][A-Za-z0-9]*)\.tsx)$/
const STOPPING = 'The workbench is stopping, so the code was not saved.'

const refused = (text: string): SaveCodeOutcome => ({ status: 'refused', text })

/**
 * Writes the code file of a script or a view for a person, after a check. Problems of the check do not stop the write.
 * The sidecar stays as it is, and no stored wish applies.
 */
export const saveCode = async (context: SaveCodeContext, args: SaveCodeArgs): Promise<SaveCodeOutcome> => {
  const { target, path, code, base } = args
  const match = PATH_RULE.exec(path)
  const name = match?.[1] ?? match?.[2]
  if (name === undefined) {
    return refused(`${path} is not a script or a view of a component type.`)
  }
  const builtIn = target === 'workbench' ? builtInNameRefusal(name) : undefined
  if (builtIn !== undefined) {
    return refused(builtIn)
  }
  if (!context.isOpen()) {
    return refused(STOPPING)
  }
  const kind: Kind = match?.[1] === undefined ? VIEW : SCRIPT
  const prepared = await prepareFiles(context, target, name, kind)
  if (!prepared.ok) {
    return refused(prepared.text)
  }
  const { codePath, sidecarPath, partId } = prepared
  const checkText = checkSidecar(kind.kind, prepared.part[sidecarPath], undefined)
  if (checkText === undefined) {
    return refused(`${path} is not a script or a view of a component type.`)
  }
  const stateText = (): string | undefined =>
    (context.port.read()[partId] as Record<string, string> | undefined)?.[codePath]
  const changed = (): SaveCodeOutcome => ({ status: 'changed', text: `${path} changed outside the editor.` })
  if (stateText() !== base) {
    return changed()
  }

  let check: CodeCheck | undefined
  let checkNote: string | undefined
  try {
    check = await runCheck(context, target, name, kind, code, checkText, prepared)
  } catch (error) {
    if (error instanceof CodeCheckError && error.reason === 'closed') {
      return refused(STOPPING)
    }
    if (error instanceof CodeCheckError && error.reason === 'size') {
      return refused(error.message)
    }
    if (error instanceof FolderError) {
      return refused(error.message)
    }
    if (!(error instanceof CodeCheckError)) {
      throw error
    }
    checkNote = error.message
  }
  const problems = [...(check?.problems ?? [])]
  const more = check?.more ?? 0
  const note = checkNote === undefined ? {} : { checkNote }
  if (!context.isOpen()) {
    return refused(STOPPING)
  }
  const current = stateText()
  if (current !== base) {
    return changed()
  }
  if (code === current) {
    return { status: 'unchanged', problems, more, ...note }
  }

  const race = { hit: false }
  const result = await submit(
    context,
    'saveCode',
    target,
    () => codeInputs(partId).setFiles({ [codePath]: code }),
    {},
    undefined,
    {
      verify: () => {
        if (stateText() === base) {
          return undefined
        }
        race.hit = true
        return { ok: false, text: path }
      },
    },
  )
  if (race.hit) {
    return changed()
  }
  if (!result.ok) {
    return refused(result.text)
  }
  return { status: 'saved', seq: result.value.seq as number, problems, more, ...note }
}
