// Writes the types of the props of each React view from the sidecars and the definitions.
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ComponentTypeDefinition, FieldType, Id } from '@thrashplay/wishem-core'
import { mappedProps, newPropMap, type NameProblem } from './field-names.js'
import { parseSidecar, REACT_KIND, type PropMap } from './sidecar.js'

export interface ViewTypesOptions {
  definitions: readonly ComponentTypeDefinition[]
  /**
   * The absolute path of the `views` folder.
   */
  views: string
  /**
   * The command that the header of each generated file names.
   */
  command: string
  /**
   * Change no file. Default `false`.
   */
  check?: boolean
  /**
   * Write the `.view.gen.ts` files. `false`: write only the prop maps of the sidecars. Default `true`.
   */
  types?: boolean
  /**
   * Runs after the generator reads a sidecar and before it writes the prop map. For tests.
   */
  beforeSidecarWrite?: (file: string) => void | Promise<void>
}

export interface ViewTypesFile {
  /**
   * For example `AppBar.view.gen.ts`.
   */
  file: string
  status: 'written' | 'changed' | 'removed' | 'current' | 'not-current'
  addedProps: string[]
  removedProps: string[]
}

export interface ViewTypesResult {
  files: ViewTypesFile[]
  warnings: string[]
  errors: string[]
}

/**
 * The text of a sidecar. No `text`: the sidecar has a prop map, so the file stays.
 */
interface SidecarOutput {
  file: string
  original: string
  text?: string
  addedProps?: string[]
}

/**
 * A generated file, and the sidecar that gets a prop map before it.
 */
interface Output {
  file?: string
  text?: string
  sidecar?: SidecarOutput
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const SIDECAR_SUFFIX = '.view.json'
const GENERATED_SUFFIX = '.view.gen.ts'

/**
 * The text of the type of an item of an `image-list` value. It holds no import.
 */
const IMAGE_ITEM =
  '{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }'

/**
 * The TypeScript type of the value of a field.
 */
const valueType = (type: FieldType): string =>
  type === 'reference' || type === 'bytes' || type === 'asset' || type === 'component' ? 'string'
  : type === 'reference-list' || type === 'asset-list' || type === 'component-list' ? 'readonly string[]'
  : type === 'image-list' ? `readonly ${IMAGE_ITEM}[]`
  : type

/**
 * The TypeScript type of a prop. A reference gives the picture of its entity, and a reference list gives the pictures in order.
 */
const propType = (type: FieldType): string =>
  type === 'reference' ? 'ReactNode'
  : type === 'reference-list' ? 'readonly ReactNode[] | undefined'
  : `${valueType(type)} | undefined`

/**
 * The text of a generated file. The prop map defaults to the map of the labels. No definition gives `Props` with only `wishem`, and `Values` with no member.
 */
export const renderViewTypes = (
  sidecarFile: string,
  componentType: Id,
  command: string,
  definition?: ComponentTypeDefinition,
  propMap?: PropMap,
): string => {
  const hasReference = definition?.fields.some(({ type }) => type === 'reference' || type === 'reference-list') === true
  const header =
    `// Generated from ${sidecarFile} and the definition of its component type. Do not edit.\n` +
    `// To write this file again: ${command}\n\n` +
    "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n" +
    (hasReference ? "import type { ReactNode } from 'react'\n" : '') +
    '\n'
  const wishem = '  /** Sends inputs for this component. */\n  readonly wishem: ViewTools<Values>\n'
  if (!definition) {
    return `${header}export type Values = object\n\nexport interface Props {\n${wishem}}\n`
  }
  const quote = (text: string) => JSON.stringify(text).replaceAll('*/', '*\\/')
  const props = mappedProps(propMap ?? newPropMap(definition).props, definition).props
  const doc = (label: string, id: string) => `  /** The field ${quote(label)} (${id}). */\n`
  const values = props.map(
    ({ name, field }) => `${doc(field.label, field.id)}  readonly ${name}: ${valueType(field.type)}\n`,
  )
  const members = props.map(({ name, field }) => {
    const comment =
      field.type === 'reference' ?
        `  /** The picture of the entity that the field ${quote(field.label)} (${field.id}) names. */\n`
      : field.type === 'reference-list' ?
        `  /** The pictures of the entities that the field ${quote(field.label)} (${field.id}) names, in the order of the list. */\n`
      : doc(field.label, field.id)
    return `${comment}  readonly ${name}: ${propType(field.type)}\n`
  })
  const component = `${quote(definition.label)} (${componentType})`
  return (
    `${header}/** The values that \`wishem.setField\` takes for the component type ${component}. */\n` +
    `export interface Values {\n${values.join('')}}\n\n` +
    `/** The fields of the component type ${component}. */\n` +
    `export interface Props {\n${members.join('')}${wishem}}\n`
  )
}

/**
 * The names of the field members of `Props` in the text of a generated file.
 */
const readPropNames = (text: string): string[] => {
  const start = text.indexOf('export interface Props {')
  if (start < 0) {
    return []
  }
  const end = text.indexOf('\n}', start)
  const body = text.slice(start, end < 0 ? undefined : end)
  return [...body.matchAll(/^ {2}readonly (\w+): /gm)].map((match) => match[1]).filter((name) => name !== 'wishem')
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
 * Makes the generated file of one view sidecar. `file` is the name of the sidecar file, and `text` is its text.
 * `kind` has no value when the sidecar has no `kind` that is text.
 * A sidecar of a kind other than `react` has no text.
 * A React sidecar with no definition has the text of an empty type, and no warning.
 */
export const viewSidecarTypes = (
  file: string,
  text: string,
  definitions: readonly ComponentTypeDefinition[],
  command: string,
): SidecarTypes & { readonly kind?: string } => {
  const failed = (errors: string[], kind?: string, componentType?: Id, warnings: string[] = []) => ({
    kind,
    componentType,
    isNewMap: false,
    hasDefinition: false,
    errors,
    warnings,
  })
  let data: unknown
  try {
    data = JSON.parse(text) as unknown
  } catch {
    return failed([`${file}: the text is not valid JSON`])
  }
  const sidecar = parseSidecar(data)
  if (!sidecar) {
    return failed([
      isObject(data) && typeof data.kind === 'string' && typeof data.componentType === 'string' ?
        `${file}: the entry "props" is not a map from names to field IDs`
      : `${file}: the sidecar needs a "kind" and a "componentType" that are text`,
    ])
  }
  const { kind, componentType } = sidecar
  const isReact = kind === REACT_KIND
  const definition = definitions.find((candidate) => candidate.id === componentType)
  if (!definition) {
    return {
      kind,
      componentType,
      isNewMap: false,
      hasDefinition: false,
      errors: [],
      warnings: [],
      ...(isReact ? { text: renderViewTypes(file, componentType, command, undefined) } : {}),
    }
  }
  let props = sidecar.props
  const warnings: string[] = []
  let unnamedFieldWarnings: string[] = []
  let isNewMap = false
  if (!props) {
    const created = newPropMap(definition)
    if (created.problems.length > 0) {
      return {
        ...failed(
          created.problems.map((problem) => describeProblem(file, componentType, problem)),
          kind,
          componentType,
        ),
        hasDefinition: true,
      }
    }
    props = created.props
    isNewMap = true
  } else {
    const named = new Set(Object.values(props))
    unnamedFieldWarnings = definition.fields
      .filter((candidate) => !named.has(candidate.id))
      .map(
        (field) =>
          `${file}: the field ${field.id} ("${field.label}") of the component type ${componentType} has no name in the prop map, so the view does not get it. Add a name to "props" to give it to the view.`,
      )
    const errors: string[] = []
    for (const problem of mappedProps(props, definition).problems) {
      if (problem.kind === 'field-not-defined') {
        warnings.push(
          `${file}: the prop "${problem.name}" names the field ${problem.field}, which the component type ${componentType} does not have, so ${isReact ? 'the type Props has no member for it' : 'the prop has no value'}`,
        )
      } else if (isReact) {
        errors.push(`${file}: the prop map has the reserved name "${problem.name}"`)
      }
    }
    if (errors.length > 0) {
      return { ...failed(errors, kind, componentType, warnings), unnamedFieldWarnings, hasDefinition: true }
    }
  }
  return {
    kind,
    componentType,
    props,
    isNewMap,
    hasDefinition: true,
    errors: [],
    warnings,
    unnamedFieldWarnings,
    ...(isReact ? { text: renderViewTypes(file, componentType, command, definition, props) } : {}),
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

const describeFailure = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const generateViewTypes = async (options: ViewTypesOptions): Promise<ViewTypesResult> => {
  const { definitions, views, command, check = false, types: writeTypes = true, beforeSidecarWrite } = options
  const result: ViewTypesResult = { files: [], warnings: [], errors: [] }

  let names: string[]
  try {
    names = await readdir(views)
  } catch (error) {
    result.errors.push(`${views}: the views folder cannot be read (${describeFailure(error)})`)
    return result
  }
  const sidecars = names.filter((name) => name.endsWith(SIDECAR_SUFFIX)).sort()
  const generatedFiles = names.filter((name) => name.endsWith(GENERATED_SUFFIX))
  const base = (name: string, suffix: string) => name.slice(0, -suffix.length)

  // The generated file of each sidecar that has a file, or that has an error.
  const expected = new Set<string>()
  const outputs: Output[] = []

  /**
   * Writes a new prop map when the file is unchanged since the read. No value: do not write the generated file.
   */
  const settleSidecar = async ({ file, original, text, addedProps = [] }: SidecarOutput): Promise<boolean> => {
    if (text === undefined) {
      result.files.push({ file, status: 'current', addedProps: [], removedProps: [] })
      return true
    }
    if (check) {
      result.files.push({ file, status: 'not-current', addedProps, removedProps: [] })
      return true
    }
    try {
      await beforeSidecarWrite?.(file)
      const path = join(views, file)
      if ((await readFile(path, 'utf8')) !== original) {
        result.errors.push(`${file}: the file changed while the generator ran, so the prop map is not written`)
        return false
      }
      await writeFile(path, text)
      result.files.push({ file, status: 'changed', addedProps, removedProps: [] })
      return true
    } catch (error) {
      result.errors.push(`${file}: the file cannot be written (${describeFailure(error)})`)
      return false
    }
  }

  for (const sidecarFile of sidecars) {
    const file = `${base(sidecarFile, SIDECAR_SUFFIX)}${GENERATED_SUFFIX}`
    let original: string
    try {
      original = await readFile(join(views, sidecarFile), 'utf8')
    } catch (error) {
      expected.add(file)
      result.errors.push(`${sidecarFile}: the file cannot be read (${describeFailure(error)})`)
      continue
    }
    const types = viewSidecarTypes(sidecarFile, original, definitions, command)
    const isReact = types.kind === REACT_KIND
    if (types.kind === undefined || isReact) {
      expected.add(file)
    }
    result.warnings.push(...(types.unnamedFieldWarnings ?? []), ...types.warnings)
    if (types.errors.length > 0) {
      result.errors.push(...types.errors)
      continue
    }
    const data = JSON.parse(original) as Record<string, unknown>
    if (!types.hasDefinition) {
      if (isReact && writeTypes) {
        result.warnings.push(
          `${sidecarFile}: the component type ${types.componentType} has no definition, so the type Props has no member`,
        )
        outputs.push({ file, text: types.text })
      } else if (data.props === undefined) {
        result.warnings.push(
          `${sidecarFile}: the component type ${types.componentType} has no definition, so the prop map is not written`,
        )
      }
      continue
    }
    outputs.push({
      file: isReact && writeTypes ? file : undefined,
      text: types.text,
      sidecar:
        types.isNewMap && types.props ?
          {
            file: sidecarFile,
            original,
            text: `${JSON.stringify({ ...data, props: types.props }, null, 2)}\n`,
            addedProps: Object.keys(types.props),
          }
        : { file: sidecarFile, original },
    })
  }

  for (const { file, text, sidecar } of outputs) {
    if (sidecar) {
      const written = await settleSidecar(sidecar)
      if (!written) {
        continue
      }
    }
    if (file === undefined || text === undefined) {
      continue
    }
    const path = join(views, file)
    try {
      const old = await readIfExists(path)
      const oldNames = old === undefined ? [] : readPropNames(old)
      const newNames = readPropNames(text)
      const addedProps = newNames.filter((name) => !oldNames.includes(name))
      const removedProps = oldNames.filter((name) => !newNames.includes(name))
      if (old === text) {
        result.files.push({ file, status: 'current', addedProps, removedProps })
        continue
      }
      if (check) {
        result.files.push({ file, status: 'not-current', addedProps, removedProps })
        continue
      }
      await writeFile(path, text)
      result.files.push({ file, status: old === undefined ? 'written' : 'changed', addedProps, removedProps })
    } catch (error) {
      result.errors.push(`${file}: the file cannot be written (${describeFailure(error)})`)
    }
  }

  for (const file of writeTypes ? generatedFiles.sort() : []) {
    if (expected.has(file)) {
      continue
    }
    const path = join(views, file)
    try {
      const removedProps = readPropNames(await readFile(path, 'utf8'))
      if (!check) {
        await rm(path)
      }
      result.files.push({ file, status: check ? 'not-current' : 'removed', addedProps: [], removedProps })
    } catch (error) {
      result.errors.push(`${file}: the file cannot be removed (${describeFailure(error)})`)
    }
  }

  result.files.sort((a, b) => a.file.localeCompare(b.file))
  return result
}

const describeProps = (file: ViewTypesFile) =>
  [
    ...(file.addedProps.length > 0 ? [`added ${file.addedProps.join(', ')}`] : []),
    ...(file.removedProps.length > 0 ? [`removed ${file.removedProps.join(', ')}`] : []),
  ].join(', ')

const describeChange = (file: ViewTypesFile) => {
  const props = describeProps(file)
  return props === '' ? '' : `: ${props}`
}

/**
 * One line for each warning, each error, and each file that was written, changed, or removed, or is not current.
 */
export const viewTypesLines = (result: ViewTypesResult): string[] => [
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
