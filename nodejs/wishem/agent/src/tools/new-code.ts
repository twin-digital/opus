import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, ComponentTypeDefinition, Id } from '@thrashplay/wishem-core'
import { RESERVED_PROP_NAMES } from '@thrashplay/wishem-renderer-react/field-names'
import { SCRIPT_RESERVED_PROP_NAMES } from '@thrashplay/wishem-scripts'
import type { CodeCheck, CodeProblem } from '../check/checker.js'
import { CodeCheckError } from '../check/checker.js'
import { submit } from './change.js'
import { addPropNames, scriptTemplate, viewTemplate } from './code-templates.js'
import { parseSidecarObject } from './code-state.js'
import { codeEntryExists, FolderError, isCodeName } from './folders.js'
import type { SaveCodeContext } from './save-code.js'
import { prepareFiles, runCheck, SCRIPT, VIEW } from './write-code.js'
import type { Kind } from './write-code.js'
import { resolveTarget } from './target.js'

/**
 * The source of each input of `newCode` and of `addProps`. A change step holds one such input.
 */
export const CODE_NEW_SOURCE = 'code-new'

export type NewCodeKind = 'script' | 'view'

export interface NewCodeArgs {
  readonly kind: NewCodeKind
  readonly componentType: Id
  readonly name: string
}

export type NewCodeOutcome =
  | { status: 'made'; seq: number; path: string; problems: CodeProblem[]; more: number; checkNote?: string }
  | { status: 'name-used'; text: string }
  | { status: 'refused'; text: string }

export interface AddPropsArgs {
  /**
   * `scripts/<name>.script.json` or `views/<name>.view.json`.
   */
  readonly path: string
  readonly fields: readonly Id[]
}

export type AddPropsOutcome =
  { status: 'added'; seq: number; names: string[] } | { status: 'unchanged' } | { status: 'refused'; text: string }

const STOPPING = 'The workbench is stopping, so the files were not written.'
const SIDECAR_RULE = /^(?:scripts\/[A-Za-z][A-Za-z0-9]*\.script\.json|views\/[A-Za-z][A-Za-z0-9]*\.view\.json)$/

const refused = (text: string): { status: 'refused'; text: string } => ({ status: 'refused', text })

const kindOf = (kind: NewCodeKind): Kind => (kind === 'script' ? SCRIPT : VIEW)

/**
 * True when a file directly in the folder has the name before its first dot, in any case.
 */
const nameUsed = (part: CodePart, folder: 'scripts' | 'views', name: string): boolean =>
  Object.keys(part).some((path) => {
    const file = path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : undefined
    return file !== undefined && !file.includes('/') && file.split('.')[0].toLowerCase() === name.toLowerCase()
  })

/**
 * True when a sidecar of the kind in the code part names the type.
 */
const hasCodeOf = (part: CodePart, kind: Kind, componentType: Id): boolean =>
  Object.entries(part).some(
    ([path, text]) =>
      path.startsWith(`${kind.role}/`) &&
      path.endsWith(kind.sidecarSuffix) &&
      parseSidecarObject(text).componentType === componentType,
  )

const definitionOf = (context: SaveCodeContext, componentType: Id): ComponentTypeDefinition | { text: string } => {
  const resolved = resolveTarget(context, 'product')
  if (!resolved.ok) {
    return { text: resolved.text }
  }
  return (
    resolved.model.definitions.find((definition) => definition.id === componentType) ?? {
      text: `The component type ${componentType} is not in the product.`,
    }
  )
}

const reservedOf = (kind: NewCodeKind): readonly string[] =>
  kind === 'script' ? SCRIPT_RESERVED_PROP_NAMES : RESERVED_PROP_NAMES

/**
 * Writes a new script or view of a product type, with its sidecar, after a check. Problems of the check do not stop the
 * write. The two files are one input of the source `code-new`.
 */
export const newCode = async (context: SaveCodeContext, args: NewCodeArgs): Promise<NewCodeOutcome> => {
  const { kind, componentType, name } = args
  if (!isCodeName(name)) {
    return refused(`The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`)
  }
  if (!context.isOpen()) {
    return refused(STOPPING)
  }
  const definition = definitionOf(context, componentType)
  if (!('id' in definition)) {
    return refused(definition.text)
  }
  const { role, codeSuffix, sidecarSuffix } = kindOf(kind)
  const partId = context.codeParts.product
  const first = context.port.read()[partId] as CodePart | undefined
  if (first !== undefined && hasCodeOf(first, kindOf(kind), componentType)) {
    return refused(`The component type ${definition.label} has ${kind === 'script' ? 'a script' : 'a view'}.`)
  }
  const used: NewCodeOutcome = { status: 'name-used', text: `The name ${name} is in use in the ${role} folder.` }
  if (first !== undefined && nameUsed(first, role, name)) {
    return used
  }
  const folder = context.folders.product?.[role]
  if (folder !== undefined) {
    for (const file of [`${name}${codeSuffix}`, `${name}${sidecarSuffix}`]) {
      if (await codeEntryExists(folder, file)) {
        return used
      }
    }
  }
  const prepared = await prepareFiles(context, 'product', name, kindOf(kind))
  if (!prepared.ok) {
    return refused(prepared.text)
  }
  const { codePath, sidecarPath } = prepared
  const named = addPropNames({}, definition.fields, reservedOf(kind))
  if (!named.ok) {
    return refused(named.text)
  }
  const props = definition.fields.map((field, index) => ({
    name: named.names[index],
    label: field.label,
    type: field.type,
  }))
  const code = kind === 'script' ? scriptTemplate(name) : viewTemplate(definition.label, props, name)
  const sidecar = `${JSON.stringify({ ...(kind === 'view' ? { kind: 'react' } : {}), componentType, props: named.map }, null, 2)}\n`

  let check: CodeCheck | undefined
  let checkNote: string | undefined
  try {
    check = await runCheck(context, 'product', name, kindOf(kind), code, sidecar, prepared)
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
  if (!context.isOpen()) {
    return refused(STOPPING)
  }
  const race = { hit: false }
  const result = await submit(
    context,
    'newCode',
    'product',
    () => codeInputs(partId).setFiles({ [codePath]: code, [sidecarPath]: sidecar }),
    {},
    undefined,
    {
      verify: () => {
        const now = context.port.read()[partId] as CodePart | undefined
        if (now !== undefined && !nameUsed(now, role, name)) {
          return undefined
        }
        race.hit = true
        return { ok: false, text: codePath }
      },
    },
  )
  if (race.hit) {
    return used
  }
  if (!result.ok) {
    return refused(result.text)
  }
  return {
    status: 'made',
    seq: result.value.seq as number,
    path: codePath,
    problems: [...(check?.problems ?? [])],
    more: check?.more ?? 0,
    ...(checkNote === undefined ? {} : { checkNote }),
  }
}

const isTexts = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((entry) => typeof entry === 'string')

/**
 * Adds the props of fields to the prop map of a sidecar of the product. One input of the source `code-new`.
 */
export const addProps = async (context: SaveCodeContext, args: AddPropsArgs): Promise<AddPropsOutcome> => {
  const { path, fields } = args
  const partId = context.codeParts.product
  const read = (): string | undefined => (context.port.read()[partId] as CodePart | undefined)?.[path]
  const text = SIDECAR_RULE.test(path) ? read() : undefined
  if (text === undefined) {
    return refused(`${path} is not the sidecar of a script or a view.`)
  }
  if (!context.isOpen()) {
    return refused(STOPPING)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    parsed = undefined
  }
  const incorrect = refused(`${path} is not a correct sidecar.`)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return incorrect
  }
  const object = parsed as Record<string, unknown>
  const { componentType } = object
  const map = object.props ?? {}
  if (typeof componentType !== 'string' || !isTexts(map)) {
    return incorrect
  }
  const definition = definitionOf(context, componentType)
  if (!('id' in definition)) {
    return refused(definition.text)
  }
  const named = new Set(Object.values(map))
  const missing = definition.fields.filter((field) => fields.includes(field.id) && !named.has(field.id))
  if (missing.length === 0) {
    return { status: 'unchanged' }
  }
  const result = addPropNames(map, missing, reservedOf(path.startsWith('scripts/') ? 'script' : 'view'))
  if (!result.ok) {
    return refused(result.text)
  }
  const next = `${JSON.stringify({ ...object, props: result.map }, null, 2)}\n`
  const race = { hit: false }
  const submitted = await submit(
    context,
    'addProps',
    'product',
    () => codeInputs(partId).setFiles({ [path]: next }),
    {},
    undefined,
    {
      verify: () => {
        if (read() === text) {
          return undefined
        }
        race.hit = true
        return { ok: false, text: path }
      },
    },
  )
  if (race.hit) {
    return refused(`${path} changed while the props were added. Try again.`)
  }
  if (!submitted.ok) {
    return refused(submitted.text)
  }
  return { status: 'added', seq: submitted.value.seq as number, names: result.names }
}
