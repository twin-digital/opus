// Writes the types of the props of each React view from the sidecars and the definitions.
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ComponentTypeDefinition, FieldType, Id } from '@thrashplay/wishem-core'
import { mappedProps, newPropMap, type NameProblem } from './field-names.js'
import { parseSidecar, REACT_KIND, type PropMap } from './sidecar.js'

export interface ViewTypesOptions {
  definitions: readonly ComponentTypeDefinition[]
  /** The absolute path of the `views` folder. */
  views: string
  /** The command that the header of each generated file names. */
  command: string
  /** Change no file. Default `false`. */
  check?: boolean
  /** Runs after the generator reads a sidecar and before it writes the prop map. For tests. */
  beforeSidecarWrite?: (file: string) => void | Promise<void>
}

export interface ViewTypesFile {
  /** For example `AppBar.view.gen.ts`. */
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

/** The text of a sidecar. No `text`: the sidecar has a prop map, so the file stays. */
interface SidecarOutput {
  file: string
  original: string
  text?: string
  addedProps?: string[]
}

/** A generated file, and the sidecar that gets a prop map before it. */
interface Output {
  file?: string
  text?: string
  sidecar?: SidecarOutput
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const SIDECAR_SUFFIX = '.view.json'
const GENERATED_SUFFIX = '.view.gen.ts'

/** The TypeScript type of the value of a field. */
const valueType = (type: FieldType): string =>
  type === 'reference' || type === 'bytes' || type === 'asset' || type === 'component' ? 'string'
  : type === 'reference-list' ? 'readonly string[]'
  : type

/** The TypeScript type of a prop. A reference gives the picture of its entity, and a reference list gives the pictures in order. */
const propType = (type: FieldType): string =>
  type === 'reference' ? 'ReactNode'
  : type === 'reference-list' ? 'readonly ReactNode[] | undefined'
  : `${valueType(type)} | undefined`

/** The text of a generated file. The prop map defaults to the map of the labels. No definition gives `Props` with only `wishem`, and `Values` with no member. */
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

/** The names of the field members of `Props` in the text of a generated file. */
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
  const { definitions, views, command, check = false, beforeSidecarWrite } = options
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

  /** Writes a new prop map when the file is unchanged since the read. No value: do not write the generated file. */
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
    let data: unknown
    try {
      original = await readFile(join(views, sidecarFile), 'utf8')
      data = JSON.parse(original) as unknown
    } catch (error) {
      expected.add(file)
      result.errors.push(
        error instanceof SyntaxError ?
          `${sidecarFile}: the text is not valid JSON`
        : `${sidecarFile}: the file cannot be read (${describeFailure(error)})`,
      )
      continue
    }
    const sidecar = parseSidecar(data)
    const isReact = isObject(data) && data.kind === REACT_KIND
    if (!sidecar) {
      expected.add(file)
      result.errors.push(
        isObject(data) && typeof data.kind === 'string' && typeof data.componentType === 'string' ?
          `${sidecarFile}: the entry "props" is not a map from names to field IDs`
        : `${sidecarFile}: the sidecar needs a "kind" and a "componentType" that are text`,
      )
      continue
    }
    if (isReact) {
      expected.add(file)
    }

    const definition = definitions.find((candidate) => candidate.id === sidecar.componentType)
    if (!definition) {
      if (isReact) {
        result.warnings.push(
          `${sidecarFile}: the component type ${sidecar.componentType} has no definition, so the type Props has no member`,
        )
        outputs.push({ file, text: renderViewTypes(sidecarFile, sidecar.componentType, command, undefined) })
      } else if (!sidecar.props) {
        result.warnings.push(
          `${sidecarFile}: the component type ${sidecar.componentType} has no definition, so the prop map is not written`,
        )
      }
      continue
    }

    let propMap = sidecar.props
    let sidecarOutput: SidecarOutput = { file: sidecarFile, original }
    if (!propMap) {
      const created = newPropMap(definition)
      if (created.problems.length > 0) {
        result.errors.push(
          ...created.problems.map((problem) => describeProblem(sidecarFile, sidecar.componentType, problem)),
        )
        continue
      }
      propMap = created.props
      sidecarOutput = {
        file: sidecarFile,
        original,
        text: `${JSON.stringify({ ...(data as object), props: propMap }, null, 2)}\n`,
        addedProps: Object.keys(propMap),
      }
    } else {
      const { problems } = mappedProps(propMap, definition)
      const named = new Set(Object.values(propMap))
      for (const field of definition.fields.filter((candidate) => !named.has(candidate.id))) {
        result.warnings.push(
          `${sidecarFile}: the field ${field.id} ("${field.label}") of the component type ${sidecar.componentType} has no name in the prop map, so the view does not get it. Add a name to "props" to give it to the view.`,
        )
      }
      let reserved = false
      for (const problem of problems) {
        if (problem.kind === 'field-not-defined') {
          result.warnings.push(
            `${sidecarFile}: the prop "${problem.name}" names the field ${problem.field}, which the component type ${sidecar.componentType} does not have, so ${isReact ? 'the type Props has no member for it' : 'the prop has no value'}`,
          )
        } else if (isReact) {
          reserved = true
          result.errors.push(`${sidecarFile}: the prop map has the reserved name "${problem.name}"`)
        }
      }
      if (reserved) {
        continue
      }
    }
    outputs.push({
      file: isReact ? file : undefined,
      text: isReact ? renderViewTypes(sidecarFile, sidecar.componentType, command, definition, propMap) : undefined,
      sidecar: sidecarOutput,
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

  for (const file of generatedFiles.sort()) {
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

/** One line for each warning, each error, and each file that was written, changed, or removed, or is not current. */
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
