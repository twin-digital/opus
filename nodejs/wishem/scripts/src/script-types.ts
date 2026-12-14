/// <reference types="node" />
// Writes the types of the props of each script from the sidecars and the definitions.
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { GENERATED_SUFFIX, SIDECAR_SUFFIX } from './suffixes.js'
import {
  isFieldRequirementList,
  mappedProps as coreMappedProps,
  newPropMap as coreNewPropMap,
  type ComponentTypeDefinition,
  type FieldType,
  type Id,
  type NameProblem,
  type PropMap,
} from '@thrashplay/wishem-core'
import { errorText } from './error-text.js'
import { parseSecretNames } from './secret-names.js'
import { SCRIPT_RESERVED_PROP_NAMES, parseScriptSidecar } from './sidecar.js'
import { STAGE_FIELDS } from './stage.js'
import { ScriptError } from './types.js'

export interface ScriptTypesOptions {
  definitions: readonly ComponentTypeDefinition[]
  /**
   * The absolute path of the folder of the scripts.
   */
  scripts: string
  /**
   * The command that the header of each generated file names.
   */
  command: string
  /**
   * Change no file. Default `false`.
   */
  check?: boolean
  /**
   * Runs after the generator reads a sidecar and before it writes the prop map. For tests.
   */
  beforeSidecarWrite?: (file: string) => void | Promise<void>
}

export interface ScriptTypesFile {
  /**
   * For example `Count.script.gen.ts`.
   */
  file: string
  status: 'written' | 'changed' | 'removed' | 'current' | 'not-current'
  addedProps: string[]
  removedProps: string[]
}

export interface ScriptTypesResult {
  files: ScriptTypesFile[]
  warnings: string[]
  errors: string[]
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The text of the type of an item of an `image-list` value. It holds no import.
 */
const IMAGE_ITEM =
  '{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }'

/**
 * The TypeScript type of the value of a prop.
 */
const propType = (type: FieldType): string =>
  type === 'reference' || type === 'bytes' || type === 'asset' || type === 'component' ? 'string | undefined'
  : type === 'reference-list' || type === 'asset-list' || type === 'component-list' ? 'readonly string[] | undefined'
  : type === 'image-list' ? `readonly ${IMAGE_ITEM}[] | undefined`
  : `${type} | undefined`

const newPropMap = (definition: ComponentTypeDefinition) => coreNewPropMap(definition, SCRIPT_RESERVED_PROP_NAMES)

const mappedProps = (props: PropMap, definition: ComponentTypeDefinition) =>
  coreMappedProps(props, definition, SCRIPT_RESERVED_PROP_NAMES)

const quote = (text: string) => JSON.stringify(text).replaceAll('*/', '*\\/')

/**
 * The type `Settings` of a stage script: the props that are not standard fields of a stage.
 */
const settingsType = (members: readonly { name: string; text: string }[]): string => {
  const settings = members.filter(({ name }) => !(STAGE_FIELDS as readonly string[]).includes(name))
  const type =
    settings.length === 0 ?
      'export type Settings = Record<string, never>\n'
    : `export interface Settings {\n${settings.map(({ text }) => text).join('')}}\n`
  return `/** The settings of the stage type. */\n${type}\n`
}

/**
 * The text of a generated file.
 */
const renderScriptTypes = (
  sidecarFile: string,
  componentType: Id,
  command: string,
  definition: ComponentTypeDefinition,
  propMap: PropMap,
  secrets: readonly string[] = [],
  isStage = false,
): string => {
  const mapped = mappedProps(propMap, definition)
  const members = mapped.props.map(({ name, field }) => ({
    name,
    text: `  /** The field ${quote(field.label)} (${field.id}). */\n  readonly ${name}: ${propType(field.type)}\n`,
  }))
  const refs = mapped.props.flatMap(({ name, field }) => {
    if (field.type !== 'component') {
      return []
    }
    const items = isFieldRequirementList(field.requires) ? field.requires : []
    const shape =
      items.length === 0 ?
        'Record<string, never>'
      : `{ ${items.map((item) => `readonly ${item.name}: ${propType(item.type)}`).join('; ')} }`
    return [`  /** The target of the field ${quote(field.label)} (${field.id}). */\n  readonly ${name}: ${shape}\n`]
  })
  const refsType =
    refs.length === 0 ? 'export type Refs = Record<string, never>\n' : `export interface Refs {\n${refs.join('')}}\n`
  const secretsType =
    secrets.length === 0 ?
      ''
    : `\n/** The secrets that the sidecar declares. */\nexport type Secrets = ${secrets.map((name) => `'${name}'`).join(' | ')}\n`
  const component = `${quote(definition.label)} (${componentType})`
  return (
    `// Generated from ${sidecarFile} and the definition of its component type. Do not edit.\n` +
    `// To write this file again: ${command}\n\n` +
    "import type { Script } from '@thrashplay/wishem-scripts'\n\n" +
    `/** The props of the component type ${component}. */\n` +
    `export interface Props {\n${members.map(({ text }) => text).join('')}}\n\n` +
    (isStage ? settingsType(members) : '') +
    '/** The props of the target of each component field, by the names of its requirement. */\n' +
    `${refsType}\n` +
    `/** The handlers of a script of the component type ${component}. */\n` +
    `export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs${secrets.length === 0 ? '' : ', Secrets'}>\n` +
    secretsType
  )
}

/**
 * The names of the members of `Props` in the text of a generated file.
 */
const readPropNames = (text: string): string[] => {
  const start = text.indexOf('export interface Props {')
  if (start < 0) {
    return []
  }
  const end = text.indexOf('\n}', start)
  const body = text.slice(start, end < 0 ? undefined : end)
  return [...body.matchAll(/^ {2}readonly (\w+): /gm)].map((match) => match[1])
}

const describeProblem = (sidecar: string, componentType: Id, problem: NameProblem): string => {
  const where = `${sidecar}: `
  switch (problem.kind) {
    case 'same-name':
      return `${where}the fields ${problem.fields[0]} and ${problem.fields[1]} of the component type ${componentType} give the same name "${problem.name}"`
    case 'empty-name':
      return `${where}the label of the field ${problem.field} of the component type ${componentType} gives an empty name`
    case 'reserved-name':
      return `${where}the label of the field ${problem.field} of the component type ${componentType} gives the reserved name "${problem.name}"`
    case 'name-starts-with-digit':
      return `${where}the label of the field ${problem.field} of the component type ${componentType} gives the name "${problem.name}", which starts with a digit`
  }
}

/**
 * The types of one sidecar, in memory.
 */
export interface SidecarTypes {
  /**
   * The text of the generated file. No value: the generator writes no file.
   */
  readonly text?: string
  readonly props?: PropMap
  /**
   * True: the sidecar had no `props`, and `props` comes from the labels.
   */
  readonly isNewMap: boolean
  readonly componentType?: Id
  /**
   * False: an error in the sidecar, or no definition of the component type.
   */
  readonly hasDefinition: boolean
  readonly errors: readonly string[]
  readonly warnings: readonly string[]
  /**
   * One warning for each field that the prop map does not name. Only the generator reports them.
   */
  readonly unnamedFieldWarnings?: readonly string[]
}

/**
 * Makes the generated file of one sidecar. `file` is the name of the sidecar file, and `text` is its text.
 * With no `props`, the result holds the prop map of the labels.
 * With no definition, the result has no text and no warning.
 */
export const scriptSidecarTypes = (
  file: string,
  text: string,
  definitions: readonly ComponentTypeDefinition[],
  command: string,
): SidecarTypes => {
  const failed = (errors: string[], componentType?: Id): SidecarTypes => ({
    isNewMap: false,
    componentType,
    hasDefinition: false,
    errors,
    warnings: [],
  })
  let data: unknown
  try {
    data = JSON.parse(text) as unknown
  } catch {
    return failed([`${file}: the text is not valid JSON`])
  }
  let sidecar: { componentType: Id; props?: PropMap; secrets?: readonly string[]; stage?: unknown }
  try {
    if (isObject(data) && typeof data.componentType === 'string' && data.props === undefined) {
      const { names, problem } = parseSecretNames(file, data)
      if (problem !== undefined) {
        throw new ScriptError(problem)
      }
      sidecar = { componentType: data.componentType, secrets: names, stage: data.stage }
    } else {
      sidecar = parseScriptSidecar(file, data)
    }
  } catch (error) {
    if (!(error instanceof ScriptError)) {
      throw error
    }
    return failed([error.message])
  }
  const { componentType } = sidecar
  const isStage = sidecar.stage !== undefined
  const definition = definitions.find((candidate) => candidate.id === componentType)
  if (!definition) {
    return { isNewMap: false, componentType, hasDefinition: false, errors: [], warnings: [] }
  }
  if (!sidecar.props) {
    const created = newPropMap(definition)
    if (created.problems.length > 0) {
      return {
        ...failed(
          created.problems.map((problem) => describeProblem(file, componentType, problem)),
          componentType,
        ),
        hasDefinition: true,
      }
    }
    return {
      text: renderScriptTypes(file, componentType, command, definition, created.props, sidecar.secrets, isStage),
      props: created.props,
      isNewMap: true,
      componentType,
      hasDefinition: true,
      errors: [],
      warnings: [],
    }
  }
  const warnings: string[] = []
  const named = new Set(Object.values(sidecar.props))
  const unnamedFieldWarnings = definition.fields
    .filter((candidate) => !named.has(candidate.id))
    .map(
      (field) =>
        `${file}: the field ${field.id} ("${field.label}") of the component type ${componentType} has no name in the prop map, so the script does not get it. Add a name to "props" to give it to the script.`,
    )
  for (const problem of mappedProps(sidecar.props, definition).problems) {
    if (problem.kind === 'field-not-defined') {
      warnings.push(
        `${file}: the prop "${problem.name}" names the field ${problem.field}, which the component type ${componentType} does not have, so the type Props has no member for it`,
      )
    }
  }
  return {
    text: renderScriptTypes(file, componentType, command, definition, sidecar.props, sidecar.secrets, isStage),
    props: sidecar.props,
    isNewMap: false,
    componentType,
    hasDefinition: true,
    errors: [],
    warnings,
    unnamedFieldWarnings,
  }
}

const readIfExists = async (path: string): Promise<string | undefined> => {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

/**
 * A new prop map for a sidecar, and the generated file that follows it.
 */
interface Output {
  file: string
  text: string
  sidecar?: { file: string; original: string; text: string; addedProps: string[] }
}

export const generateScriptTypes = async (options: ScriptTypesOptions): Promise<ScriptTypesResult> => {
  const { definitions, scripts, command, check = false, beforeSidecarWrite } = options
  const result: ScriptTypesResult = { files: [], warnings: [], errors: [] }

  let names: string[]
  try {
    names = await readdir(scripts)
  } catch (error) {
    result.errors.push(`${scripts}: the folder of the scripts cannot be read (${errorText(error)})`)
    return result
  }
  const sidecars = names.filter((name) => name.endsWith(SIDECAR_SUFFIX)).sort()
  const generatedFiles = names.filter((name) => name.endsWith(GENERATED_SUFFIX)).sort()

  // The generated file of each sidecar. A sidecar with a fault keeps its file.
  const expected = new Set<string>()
  const outputs: Output[] = []

  /**
   * Writes a new prop map when the sidecar is unchanged since the read. False: do not write the generated file.
   */
  const settleSidecar = async ({ file, original, text, addedProps }: NonNullable<Output['sidecar']>) => {
    if (check) {
      result.files.push({ file, status: 'not-current', addedProps, removedProps: [] })
      return true
    }
    try {
      await beforeSidecarWrite?.(file)
      const path = join(scripts, file)
      if ((await readFile(path, 'utf8')) !== original) {
        result.errors.push(`${file}: the file changed while the generator ran, so the prop map is not written`)
        return false
      }
      await writeFile(path, text)
      result.files.push({ file, status: 'changed', addedProps, removedProps: [] })
      return true
    } catch (error) {
      result.errors.push(`${file}: the file cannot be written (${errorText(error)})`)
      return false
    }
  }

  for (const sidecarFile of sidecars) {
    const file = `${sidecarFile.slice(0, -SIDECAR_SUFFIX.length)}${GENERATED_SUFFIX}`
    expected.add(file)
    let original: string
    try {
      original = await readFile(join(scripts, sidecarFile), 'utf8')
    } catch (error) {
      result.errors.push(`${sidecarFile}: the file cannot be read (${errorText(error)})`)
      continue
    }
    const types = scriptSidecarTypes(sidecarFile, original, definitions, command)
    result.warnings.push(...(types.unnamedFieldWarnings ?? []), ...types.warnings)
    if (types.errors.length > 0) {
      result.errors.push(...types.errors)
      continue
    }
    if (!types.hasDefinition) {
      result.warnings.push(
        `${sidecarFile}: the component type ${types.componentType} has no definition, so the file is not written`,
      )
      continue
    }
    if (types.text === undefined) {
      continue
    }
    if (types.isNewMap && types.props) {
      const fields = JSON.parse(original) as Record<string, unknown>
      outputs.push({
        file,
        text: types.text,
        sidecar: {
          file: sidecarFile,
          original,
          text: `${JSON.stringify({ ...fields, props: types.props }, null, 2)}\n`,
          addedProps: Object.keys(types.props),
        },
      })
      continue
    }
    outputs.push({ file, text: types.text })
  }

  for (const { file, text, sidecar } of outputs) {
    if (sidecar && !(await settleSidecar(sidecar))) {
      continue
    }
    const path = join(scripts, file)
    try {
      const old = await readIfExists(path)
      const oldNames = old === undefined ? [] : readPropNames(old)
      const newNames = readPropNames(text)
      const addedProps = newNames.filter((name) => !oldNames.includes(name))
      const removedProps = oldNames.filter((name) => !newNames.includes(name))
      if (old === text) {
        result.files.push({ file, status: 'current', addedProps, removedProps })
      } else if (check) {
        result.files.push({ file, status: 'not-current', addedProps, removedProps })
      } else {
        await writeFile(path, text)
        result.files.push({ file, status: old === undefined ? 'written' : 'changed', addedProps, removedProps })
      }
    } catch (error) {
      result.errors.push(`${file}: the file cannot be written (${errorText(error)})`)
    }
  }

  for (const file of generatedFiles.filter((name) => !expected.has(name))) {
    const path = join(scripts, file)
    try {
      const removedProps = readPropNames(await readFile(path, 'utf8'))
      if (!check) {
        await rm(path)
      }
      result.files.push({ file, status: check ? 'not-current' : 'removed', addedProps: [], removedProps })
    } catch (error) {
      result.errors.push(`${file}: the file cannot be removed (${errorText(error)})`)
    }
  }

  result.files.sort((a, b) => a.file.localeCompare(b.file))
  return result
}

const describeChange = (file: ScriptTypesFile) => {
  const props = [
    ...(file.addedProps.length > 0 ? [`added ${file.addedProps.join(', ')}`] : []),
    ...(file.removedProps.length > 0 ? [`removed ${file.removedProps.join(', ')}`] : []),
  ].join(', ')
  return props === '' ? '' : `: ${props}`
}

/**
 * One line for each warning, each error, and each file that was written, changed, or removed, or is not current.
 */
export const scriptTypesLines = (result: ScriptTypesResult): string[] => [
  ...result.warnings.map((warning) => `wishem: warning: ${warning}`),
  ...result.errors.map((error) => `wishem: error: ${error}`),
  ...result.files.flatMap((file) => {
    switch (file.status) {
      case 'written':
        return [`wishem: wrote ${file.file}${describeChange(file)}`]
      case 'changed':
        return [`wishem: changed ${file.file}${describeChange(file)}`]
      case 'removed':
        return [`wishem: removed ${file.file}`]
      case 'not-current':
        return [`wishem: ${file.file} is not current${describeChange(file)}`]
      case 'current':
        return []
    }
  }),
]
