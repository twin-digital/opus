import { isDeepStrictEqual } from 'node:util'
import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import { parseStoredWish, wishCodeMark } from '@thrashplay/wishem-scripts'
import type { StoredWish } from '@thrashplay/wishem-scripts'
import { checkSizes, CodeCheckError } from '../check/checker.js'
import type { CodeCheck, CodeKind } from '../check/checker.js'
import { SESSION_CLOSED, submit } from './change.js'
import { argumentSidecar, checkSidecar, codeTexts, parseSidecarObject } from './code-state.js'
import {
  caseOther,
  caseRefusal,
  diskEntryRefusal,
  nameOf,
  noCodePartRefusal,
  problemsResult,
  readOnlyRefusal,
  refusal,
} from './code-refusals.js'
import { FolderError, isCodeName } from './folders.js'
import type { EditScriptArgs, EditViewArgs, WriteScriptArgs, WriteViewArgs } from './schemas.js'
import { storedWishOf } from './stored-wish.js'
import type { StoredWishChoice } from './stored-wish.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Target, Tool, ToolContext, ToolResult } from './types.js'

interface Kind {
  readonly kind: CodeKind
  readonly role: Exclude<CodeRole, 'tests'>
  readonly codeSuffix: string
  readonly sidecarSuffix: string
}

const SCRIPT: Kind = { kind: 'script', role: 'scripts', codeSuffix: '.ts', sidecarSuffix: '.script.json' }
const VIEW: Kind = { kind: 'view', role: 'views', codeSuffix: '.tsx', sidecarSuffix: '.view.json' }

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

const write = async (
  context: ToolContext,
  tool: string,
  args: Args,
  kind: Kind,
  source: CodeSource,
): Promise<ToolResult> => {
  const { target, name } = args
  if (!isCodeName(name)) {
    return refusal(`The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`)
  }
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return refusal(target === 'product' ? NO_PRODUCT : resolved.text)
  }
  const { role } = kind
  const folder = resolved.folders?.[role]
  if (folder === undefined) {
    return refusal(`The ${target} has no ${role} folder.`)
  }
  if (resolved.folders?.readOnly?.includes(role) === true) {
    return readOnlyRefusal(target, role, `${kind.kind} ${name}`)
  }
  const partId = context.codeParts[target]
  const first = context.port.read()[partId] as CodePart | undefined
  if (first === undefined) {
    return noCodePartRefusal(target, `${kind.kind} ${name}`)
  }

  const codeFile = `${name}${kind.codeSuffix}`
  const sidecarFile = `${name}${kind.sidecarSuffix}`
  const codePath = `${role}/${codeFile}`
  const sidecarPath = `${role}/${sidecarFile}`
  const texts = codeTexts(first, role)

  for (const file of [codeFile, sidecarFile]) {
    const other = caseOther(texts, file)
    if (other !== undefined) {
      const suffix = file === codeFile ? kind.codeSuffix : kind.sidecarSuffix
      if (!other.endsWith(suffix)) {
        return refusal(
          `The file ${role}/${other} differs only in case from ${role}/${file}. Rename the file ${role}/${other} to ${file}, or use a different name.`,
        )
      }
      return caseRefusal(name, `${kind.kind} ${nameOf(other)}`, nameOf(other))
    }
  }
  const onDisk = await diskEntryRefusal(
    folder,
    role,
    target,
    [codeFile, sidecarFile],
    texts,
    `${kind.kind} ${name}`,
    kind.kind,
  )
  if (onDisk !== undefined) {
    return onDisk
  }
  if (!Object.hasOwn(texts, sidecarFile)) {
    const helper = ['.ts', '.tsx'].map((suffix) => `${name}${suffix}`).find((file) => Object.hasOwn(texts, file))
    if (helper !== undefined) {
      return refusal(
        `The file ${helper} is a helper file (it has no sidecar), so the ${kind.kind} ${name} was not written.`,
      )
    }
  }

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
  const choice = storedWishChoice(
    context,
    kind,
    name,
    target,
    first[sidecarPath],
    checkText,
    args.wish,
    first[codePath] !== code,
  )
  if (!choice.ok) {
    return refusal(choice.text)
  }
  let check: CodeCheck
  try {
    checkSizes(code, checkText)
    const importRoot = kind.kind === 'view' ? resolved.folders?.viewsImportRoot : undefined
    const packages = kind.kind === 'view' && target === 'workbench' ? resolved.folders?.viewPackages : undefined
    check = await context.checker.checkCode(
      kind.kind,
      name,
      code,
      checkText,
      resolved.model.definitions,
      {
        folder,
        ...(importRoot === undefined ? {} : { importRoot }),
        ...(packages === undefined ? {} : { packages }),
        texts,
      },
      { isWanted: context.isOpen },
    )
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
  const files: Record<string, string> = {}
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
