import { isDeepStrictEqual } from 'node:util'
import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole, Model } from '@thrashplay/wishem-core'
import { parseStoredWish, wishCodeMark } from '@thrashplay/wishem-scripts'
import type { StoredWish } from '@thrashplay/wishem-scripts'
import { checkSizes, CodeCheckError } from '../check/checker.js'
import type { CodeCheck, CodeKind, CodeProblem } from '../check/checker.js'
import { builtInNameRefusal, builtInTypeRefusal } from './built-in-types.js'
import { SESSION_CLOSED, submit } from './change.js'
import { argumentSidecar, checkSidecar, codeTexts, parseSidecarObject } from './code-state.js'
import { codeEntryExists, FolderError, isCodeName } from './folders.js'
import type { EditScriptArgs, EditViewArgs, WriteScriptArgs, WriteViewArgs } from './schemas.js'
import { storedWishOf } from './stored-wish.js'
import type { StoredWishChoice } from './stored-wish.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Target, TargetFolders, Tool, ToolContext, ToolResult } from './types.js'

export interface Kind {
  readonly kind: CodeKind
  readonly role: Exclude<CodeRole, 'tests'>
  readonly codeSuffix: string
  readonly sidecarSuffix: string
}

export const SCRIPT: Kind = { kind: 'script', role: 'scripts', codeSuffix: '.ts', sidecarSuffix: '.script.json' }
export const VIEW: Kind = { kind: 'view', role: 'views', codeSuffix: '.tsx', sidecarSuffix: '.view.json' }

type Args = Omit<WriteScriptArgs, 'code'>

export interface CodeEdit {
  readonly old: string
  readonly new: string
}

type CodeSource =
  { readonly code: string } | { readonly edits: readonly CodeEdit[]; readonly writeTool: 'writeScript' | 'writeView' }

/**
 * Applies the edits in order. Each `old` occurs one time in the text that the edits before it gave.
 */
export const applyEdits = (
  code: string,
  edits: readonly CodeEdit[],
  kind: CodeKind,
  name: string,
): { ok: true; code: string } | { ok: false; text: string } => {
  let text = code
  for (const [index, edit] of edits.entries()) {
    const number = index + 1
    const at = text.indexOf(edit.old)
    if (at === -1) {
      return {
        ok: false,
        text: `Edit ${String(number)}: the text of old is not in the code of the ${kind} ${name}, so the ${kind} ${name} was not written. Read it again.`,
      }
    }
    if (text.includes(edit.old, at + 1)) {
      return {
        ok: false,
        text: `Edit ${String(number)}: the text of old occurs more than one time in the code of the ${kind} ${name}, so the ${kind} ${name} was not written. Give more text around it.`,
      }
    }
    text = `${text.slice(0, at)}${edit.new}${text.slice(at + edit.old.length)}`
  }
  return { ok: true, code: text }
}

const codeOf = (
  source: CodeSource,
  kind: CodeKind,
  name: string,
  state: string | undefined,
): { ok: true; code: string } | { ok: false; text: string } => {
  if ('code' in source) {
    return { ok: true, code: source.code }
  }
  if (state === undefined) {
    return {
      ok: false,
      text: `The ${kind} ${name} has no code in the state, so it was not changed. Use ${source.writeTool} for a new ${kind}.`,
    }
  }
  return applyEdits(state, source.edits, kind, name)
}

const NAME_SUFFIXES = ['.script.json', '.view.json', '.tsx', '.ts']

const problemLine = ({ file, line, column, code, message }: CodeProblem): string => {
  const place = `${file}${line === undefined ? '' : `:${String(line)}`}${column === undefined ? '' : `:${String(column)}`}`
  return `- ${place}${code === undefined ? ':' : ` ${code}:`} ${message}`
}

const refusal = (text: string): ToolResult => ({ ok: false, text })

const problemsResult = (kind: CodeKind, name: string, check: CodeCheck): ToolResult => ({
  ok: false,
  text: [
    `The check found problems, so the ${kind} ${name} was not written.`,
    ...check.problems.map(problemLine),
    ...(check.more > 0 ? [`- ${String(check.more)} more problems`] : []),
  ].join('\n'),
  value: { ok: false, passes: false, problems: check.problems, more: check.more, warnings: check.warnings },
})

/**
 * The name of a script or a view that a file name of a code part has.
 */
const nameOf = (file: string): string => {
  const suffix = NAME_SUFFIXES.find((entry) => file.endsWith(entry))
  return suffix === undefined ? file : file.slice(0, -suffix.length)
}

/**
 * The sidecar text to write. No value when the text of the state stays.
 */
const writtenSidecar = (
  kind: Kind,
  name: string,
  partSidecar: string | undefined,
  argument: Args['sidecar'],
  check: CodeCheck,
  code: string,
  wish: StoredWish | undefined,
  codeChanged: boolean,
): { text: string | undefined; props: Record<string, string> } => {
  const state = parseSidecarObject(partSidecar)
  const object = argument === undefined ? { ...state } : argumentSidecar(kind.kind, partSidecar, argument)
  const props = (object.props ?? check.props) as Record<string, string> | undefined
  if (props !== undefined) {
    object.props = props
  }
  const script = kind.kind === 'script'
  if (script) {
    if (wish !== undefined) {
      object.wish = wish
    }
    const text = parseStoredWish(`${name}${kind.sidecarSuffix}`, object).wish?.text
    // A script with no stored wish, and new code with no new stored wish, keep the earlier code mark.
    if (text !== undefined && (wish !== undefined || !codeChanged)) {
      object.wishCode = wishCodeMark(text, code)
    }
  }
  const keep =
    (!script && argument === undefined && state.props !== undefined) ||
    (partSidecar !== undefined && isDeepStrictEqual(state, object))
  if (keep) {
    return { text: undefined, props: props ?? {} }
  }
  const { kind: objectKind, componentType, props: objectProps, wish: objectWish, wishCode, ...others } = object
  const ordered = {
    ...(objectKind === undefined ? {} : { kind: objectKind }),
    ...(componentType === undefined ? {} : { componentType }),
    ...(objectProps === undefined ? {} : { props: objectProps }),
    ...others,
    ...(objectWish === undefined ? {} : { wish: objectWish }),
    ...(wishCode === undefined ? {} : { wishCode }),
  }
  return { text: `${JSON.stringify(ordered, null, 2)}\n`, props: props ?? {} }
}

const storedWishChoice = (
  context: ToolContext,
  kind: Kind,
  name: string,
  target: Target,
  partSidecar: string | undefined,
  checkText: string,
  argument: string | undefined,
  codeChanged: boolean,
): StoredWishChoice => {
  if (kind.kind !== 'script') {
    return { ok: true }
  }
  const { componentType } = parseSidecarObject(checkText)
  return storedWishOf(
    context,
    {
      name,
      componentType: typeof componentType === 'string' ? componentType : undefined,
      stateWish: parseSidecarObject(partSidecar).wish,
      isNewScript: partSidecar === undefined,
    },
    target,
    argument,
    codeChanged,
  )
}

export interface PreparedFiles {
  readonly model: Model
  readonly folders: TargetFolders | undefined
  readonly folder: string
  readonly partId: string
  readonly part: CodePart
  readonly texts: Record<string, string>
  readonly codeFile: string
  readonly sidecarFile: string
  readonly codePath: string
  readonly sidecarPath: string
}

/**
 * The shared steps of a write: the target, the folder, the code part, the case clash, and the helper file.
 */
export const prepareFiles = async (
  context: Pick<ToolContext, 'port' | 'stores' | 'folders' | 'codeParts'>,
  target: Target,
  name: string,
  kind: Kind,
): Promise<({ ok: true } & PreparedFiles) | { ok: false; text: string }> => {
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return { ok: false, text: target === 'product' ? NO_PRODUCT : resolved.text }
  }
  const { role } = kind
  const folder = resolved.folders?.[role]
  if (folder === undefined) {
    return { ok: false, text: `The ${target} has no ${role} folder.` }
  }
  if (resolved.folders?.readOnly?.includes(role) === true) {
    const reason = target === 'workbench' && role === 'views' ? ' (the views of the installed workbench)' : ''
    return {
      ok: false,
      text: `The ${role} folder of the ${target} is only read${reason}, so the ${kind.kind} ${name} was not written.`,
    }
  }
  const partId = context.codeParts[target]
  const part = context.port.read()[partId] as CodePart | undefined
  if (part === undefined) {
    return { ok: false, text: `The ${target} has no code part, so the ${kind.kind} ${name} was not written.` }
  }

  const codeFile = `${name}${kind.codeSuffix}`
  const sidecarFile = `${name}${kind.sidecarSuffix}`
  const texts = codeTexts(part, role)

  for (const file of [codeFile, sidecarFile]) {
    const other = Object.keys(texts).find((entry) => entry !== file && entry.toLowerCase() === file.toLowerCase())
    if (other !== undefined) {
      const suffix = file === codeFile ? kind.codeSuffix : kind.sidecarSuffix
      if (!other.endsWith(suffix)) {
        return {
          ok: false,
          text: `The file ${role}/${other} differs only in case from ${role}/${file}. Rename the file ${role}/${other} to ${file}, or use a different name.`,
        }
      }
      return {
        ok: false,
        text: `The name ${name} differs only in case from the ${kind.kind} ${nameOf(other)}. Use the name ${nameOf(other)}, or a different name.`,
      }
    }
  }
  for (const file of [codeFile, sidecarFile]) {
    if (Object.hasOwn(texts, file)) {
      continue
    }
    const exists = await codeEntryExists(folder, file)
    if (exists) {
      return {
        ok: false,
        text: `The file ${role}/${file} of the ${target} is not in the state (for example a link, or a file that is not text or is too large), so the ${kind.kind} ${name} was not written. Remove or rename the file, and write the ${kind.kind} again.`,
      }
    }
  }
  if (!Object.hasOwn(texts, sidecarFile)) {
    const helper = ['.ts', '.tsx'].map((suffix) => `${name}${suffix}`).find((file) => Object.hasOwn(texts, file))
    if (helper !== undefined) {
      return {
        ok: false,
        text: `The file ${helper} is a helper file (it has no sidecar), so the ${kind.kind} ${name} was not written.`,
      }
    }
  }
  return {
    ok: true,
    model: resolved.model,
    folders: resolved.folders,
    folder,
    partId,
    part,
    texts,
    codeFile,
    sidecarFile,
    codePath: `${role}/${codeFile}`,
    sidecarPath: `${role}/${sidecarFile}`,
  }
}

/**
 * Checks the size, then runs the checker. Throws `CodeCheckError` or `FolderError`.
 */
export const runCheck = (
  context: Pick<ToolContext, 'checker' | 'isOpen'>,
  target: Target,
  name: string,
  kind: Kind,
  code: string,
  checkText: string,
  prepared: Pick<PreparedFiles, 'model' | 'folders' | 'folder' | 'texts'>,
): Promise<CodeCheck> => {
  checkSizes(code, checkText)
  const importRoot = kind.kind === 'view' ? prepared.folders?.viewsImportRoot : undefined
  const packages = kind.kind === 'view' && target === 'workbench' ? prepared.folders?.viewPackages : undefined
  return context.checker.checkCode(
    kind.kind,
    name,
    code,
    checkText,
    prepared.model.definitions,
    {
      folder: prepared.folder,
      ...(importRoot === undefined ? {} : { importRoot }),
      ...(packages === undefined ? {} : { packages }),
      texts: prepared.texts,
    },
    { isWanted: context.isOpen },
  )
}

/**
 * What a copy of code of Wishem adds to a write.
 */
interface Copy {
  /**
   * The stored wish of the script, in each place of the wish.
   */
  readonly wish?: StoredWish
  /**
   * Helper files of the folder that the same input writes, by their names.
   */
  readonly helpers?: Readonly<Record<string, string>>
}

const write = async (
  context: ToolContext,
  tool: string,
  args: Args,
  kind: Kind,
  source: CodeSource,
  copy: Copy = {},
): Promise<ToolResult> => {
  const { target, name } = args
  if (!isCodeName(name)) {
    return refusal(`The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`)
  }
  const builtIn =
    target === 'workbench' ?
      (builtInNameRefusal(name) ?? builtInTypeRefusal('sidecar', args.sidecar?.componentType))
    : undefined
  if (builtIn !== undefined) {
    return refusal(builtIn)
  }
  const prepared = await prepareFiles(context, target, name, kind)
  if (!prepared.ok) {
    return refusal(prepared.text)
  }
  const { partId, part: first, codePath, sidecarPath } = prepared

  const edited = codeOf(source, kind.kind, name, first[codePath])
  if (!edited.ok) {
    return refusal(edited.text)
  }
  const { code } = edited
  const checkText = checkSidecar(kind.kind, first[sidecarPath], args.sidecar)
  if (checkText === undefined) {
    return refusal(
      `The ${kind.kind} ${name} has no sidecar. Give the argument sidecar with the ID of its component type.`,
    )
  }
  const choice =
    copy.wish === undefined ?
      storedWishChoice(context, kind, name, target, first[sidecarPath], checkText, args.wish, first[codePath] !== code)
    : { ok: true as const, wish: copy.wish }
  if (!choice.ok) {
    return refusal(choice.text)
  }
  let check: CodeCheck
  try {
    check = await runCheck(context, target, name, kind, code, checkText, {
      ...prepared,
      texts: { ...prepared.texts, ...copy.helpers },
    })
  } catch (error) {
    if (error instanceof CodeCheckError || error instanceof FolderError) {
      return refusal(error.message)
    }
    throw error
  }
  if (!context.isOpen()) {
    return refusal(SESSION_CLOSED)
  }
  if (check.problems.length > 0) {
    return problemsResult(kind.kind, name, check)
  }

  const sidecar = writtenSidecar(
    kind,
    name,
    first[sidecarPath],
    args.sidecar,
    check,
    code,
    choice.wish,
    first[codePath] !== code,
  )
  const files: Record<string, string> = Object.fromEntries(
    Object.entries(copy.helpers ?? {}).map(([file, text]) => [`${kind.role}/${file}`, text]),
  )
  if (first[codePath] !== code) {
    files[codePath] = code
  }
  if (sidecar.text !== undefined && first[sidecarPath] !== sidecar.text) {
    files[sidecarPath] = sidecar.text
  }
  const warnings = [...check.warnings]
  if (Object.keys(files).length === 0) {
    return { ok: true, value: { ok: true, unchanged: true, props: sidecar.props, warnings } }
  }
  const types = target === 'workbench' && kind.kind === 'view' ? check.types : undefined
  const extra = {
    files: Object.keys(files),
    props: sidecar.props,
    warnings,
    ...(types === undefined ? {} : { types }),
  }
  const verify = (): ToolResult | undefined => {
    const now = context.port.read()[partId] as CodePart
    if (now[codePath] === first[codePath] && now[sidecarPath] === first[sidecarPath]) {
      return undefined
    }
    return refusal(
      `The ${kind.kind} ${name} changed while the check ran, so it was not written. Read it again, and keep each hand edit.`,
    )
  }
  return submit(context, tool, target, () => codeInputs(partId).setFiles(files), extra, undefined, { verify })
}

/**
 * `writeScript` for a copy of a script of Wishem and its helper files.
 */
export const writeScriptCopy = (
  context: ToolContext,
  tool: string,
  args: WriteScriptArgs,
  wish: StoredWish,
  helpers: Readonly<Record<string, string>> = {},
): Promise<ToolResult> => write(context, tool, args, SCRIPT, { code: args.code }, { wish, helpers })

/**
 * `writeView` for a copy of a view of Wishem and its helper files.
 */
export const writeViewCopy = (
  context: ToolContext,
  tool: string,
  args: WriteViewArgs,
  helpers: Readonly<Record<string, string>>,
): Promise<ToolResult> => write(context, tool, args, VIEW, { code: args.code }, { helpers })

/**
 * Writes the code of the script `<name>.ts` after a check. One input holds the code and the sidecar.
 */
export const writeScript: Tool<WriteScriptArgs> = (context, args) =>
  write(context, 'writeScript', args, SCRIPT, { code: args.code })

/**
 * Writes the code of the view `<name>.tsx` after a check. One input holds the code and the sidecar.
 */
export const writeView: Tool<WriteViewArgs> = (context, args) =>
  write(context, 'writeView', args, VIEW, { code: args.code })

/**
 * Changes parts of the code of the script `<name>.ts` with `{ old, new }` edits, then does what `writeScript` does.
 */
export const editScript: Tool<EditScriptArgs> = (context, args) =>
  write(context, 'editScript', args, SCRIPT, { edits: args.edits, writeTool: 'writeScript' })

/**
 * Changes parts of the code of the view `<name>.tsx` with `{ old, new }` edits, then does what `writeView` does.
 */
export const editView: Tool<EditViewArgs> = (context, args) =>
  write(context, 'editView', args, VIEW, { edits: args.edits, writeTool: 'writeView' })
