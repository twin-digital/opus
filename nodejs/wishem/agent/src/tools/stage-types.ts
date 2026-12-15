import type { CodePart, Id, Model } from '@thrashplay/wishem-core'
import { readBuiltInStage } from '@thrashplay/wishem-image-pipeline/node'
import { STAGE_FIELDS, type StageSidecar } from '@thrashplay/wishem-scripts'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { isBuiltInName } from './built-in-types.js'
import { submit } from './change.js'
import { toField } from './definitions.js'
import { codeEntryExists, isCodeName, parseViewSidecar } from './folders.js'
import { newId } from './new-id.js'
import type { AddStageTypeArgs, DeriveStageTypeArgs } from './schemas.js'
import type { Tool, ToolContext, ToolResult } from './types.js'
import { writeScriptCopy, writeViewCopy } from './write-code.js'

export interface AddStageTypeResult {
  readonly componentType: Id
  /**
   * The field IDs by label: the standard fields and the settings.
   */
  readonly fields: Readonly<Record<string, Id>>
  /**
   * The argument `sidecar` of `writeScript`.
   */
  readonly sidecar: { readonly componentType: Id; readonly stage: StageSidecar }
}

const RESULT_NAME = 'Result'

const labelRefusal = (context: ToolContext, label: string): string | undefined => {
  if (label === RESULT_NAME) {
    return `label: The name ${RESULT_NAME} is the name of the result of the pipeline.`
  }
  const { definitions } = context.port.read()[context.stores.workbench] as Model
  return definitions.some((definition) => definition.label === label) ?
      `label: The workbench has a component type with the label ${label}.`
    : undefined
}

/**
 * Adds a component type of the workbench with the standard fields of a stage, then the settings.
 */
export const addStageType: Tool<AddStageTypeArgs> = (context, { label, cost, each, settings }) => {
  const standard = settings.findIndex((setting) => (STAGE_FIELDS as readonly string[]).includes(setting.label))
  if (standard !== -1) {
    return Promise.resolve({
      ok: false,
      text: `settings.${String(standard)}.label: "${settings[standard].label}" is a standard field of a stage.`,
    })
  }
  const fields = [...STANDARD_FIELDS.map(({ name, type }) => ({ label: name, type })), ...settings].map(toField)
  const componentType = newId('ct')
  const result: AddStageTypeResult = {
    componentType,
    fields: Object.fromEntries(fields.map((field) => [field.label, field.id])),
    sidecar: {
      componentType,
      stage: { ...(each === undefined ? {} : { each }), ...(cost === undefined ? {} : { cost }) },
    },
  }
  return submit(
    context,
    'addStageType',
    'workbench',
    (inputs) => inputs.addComponentType({ componentType: { id: componentType, label, fields } }),
    { ...result },
    undefined,
    {
      verify: () => {
        const text = labelRefusal(context, label)
        return text === undefined ? undefined : { ok: false, text }
      },
    },
  )
}

export interface DeriveStageTypeResult {
  readonly componentType: Id
  /**
   * The name of the script.
   */
  readonly script: string
  /**
   * The name of the view. No value when the original has no view.
   */
  readonly view?: string
}

/**
 * The words of the label, each with a capital first letter: `My file` gives `MyFile`.
 */
const codeNameOf = (label: string): string =>
  label
    .split(/[^A-Za-z0-9]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')

/**
 * True when the code part of the workbench has the path, in any case.
 */
const inState = (context: ToolContext, path: string): boolean => {
  const part = (context.port.read()[context.codeParts.workbench] ?? {}) as CodePart
  return Object.keys(part).some((entry) => entry.toLowerCase() === path.toLowerCase())
}

/**
 * True when the workbench has the file, in its state or on the disk.
 */
const hasFile = async (context: ToolContext, role: 'scripts' | 'views', file: string): Promise<boolean> => {
  const folder = context.folders.workbench?.[role]
  return inState(context, `${role}/${file}`) || (folder !== undefined && (await codeEntryExists(folder, file)))
}

const codeFiles = (name: string) =>
  [
    ['scripts', `${name}.ts`],
    ['scripts', `${name}.script.json`],
    ['views', `${name}.tsx`],
    ['views', `${name}.view.json`],
  ] as const

/**
 * The refusal of the name of the script of a new type, from the state of the workbench.
 */
const nameRefusal = (context: ToolContext, name: string): string | undefined =>
  codeFiles(name).some(([role, file]) => inState(context, `${role}/${file}`)) ?
    `label: The workbench has a script or a view with the name ${name}.`
  : undefined

/**
 * The helper files that the copy writes, by their names. A file with the same content is not one. The text is the
 * refusal for a file with a different content.
 */
const newHelpers = async (
  context: ToolContext,
  role: 'scripts' | 'views',
  helpers: Readonly<Record<string, string>>,
): Promise<{ files: Record<string, string> } | { refusal: string }> => {
  const part = (context.port.read()[context.codeParts.workbench] ?? {}) as CodePart
  const files: Record<string, string> = {}
  for (const [file, text] of Object.entries(helpers)) {
    const path = `${role}/${file}`
    if (Object.hasOwn(part, path) && part[path] === text) {
      continue
    }
    if (await hasFile(context, role, file)) {
      return { refusal: `The file ${path} of the workbench has a different content, so the stage type was not made.` }
    }
    files[file] = text
  }
  return { files }
}

/**
 * The error of a write after the first input, with what the call added.
 */
const partial = (failed: ToolResult & { ok: false }, applied: readonly string[]): ToolResult => ({
  ...failed,
  text: `${failed.text}\nApplied by this call: ${applied.join(', ')}. Undo the wish, or remove them.`,
})

/**
 * Makes the tool `deriveStageType`. `read` gives a stage type of Wishem.
 */
export const deriveStageTypeWith =
  (read: typeof readBuiltInStage): Tool<DeriveStageTypeArgs> =>
  async (context, { from, label }) => {
    const refuse = (text: string): ToolResult => ({ ok: false, text })
    const original = await read(from)
    if (original === undefined) {
      return refuse(`from: ${from} is not a stage type that comes with Wishem.`)
    }
    const name = codeNameOf(label)
    const taken = labelRefusal(context, label)
    if (taken !== undefined) {
      return refuse(taken)
    }
    if (!isCodeName(name)) {
      return refuse(`label: The label "${label}" gives no name for a script. A name starts with a letter.`)
    }
    if (isBuiltInName(name)) {
      return refuse(`label: The name ${name} comes with Wishem.`)
    }
    for (const [role, file] of codeFiles(name)) {
      if (await hasFile(context, role, file)) {
        return refuse(`label: The workbench has a script or a view with the name ${name}.`)
      }
    }

    const scriptHelpers = await newHelpers(context, 'scripts', original.script.helpers)
    if ('refusal' in scriptHelpers) {
      return refuse(scriptHelpers.refusal)
    }
    const viewHelpers = await newHelpers(context, 'views', original.view?.helpers ?? {})
    if ('refusal' in viewHelpers) {
      return refuse(viewHelpers.refusal)
    }

    const componentType = newId('ct')
    const fields = original.definition.fields.map((field) => ({ ...field, id: newId('fld') }))
    const ids = new Map(original.definition.fields.map((field, index) => [field.id, fields[index].id]))
    const remap = (props: Readonly<Record<string, string>>) =>
      Object.fromEntries(Object.entries(props).map(([prop, field]) => [prop, ids.get(field) ?? field]))

    const added = await submit(
      context,
      'deriveStageType',
      'workbench',
      (inputs) => inputs.addComponentType({ componentType: { id: componentType, label, fields } }),
      {},
      undefined,
      {
        verify: () => {
          const text = labelRefusal(context, label) ?? nameRefusal(context, name)
          return text === undefined ? undefined : refuse(text)
        },
      },
    )
    if (!added.ok) {
      return added
    }
    const applied = [`the component type "${label}" (${componentType})`]

    const { code, sidecar } = original.script
    const script = await writeScriptCopy(
      context,
      'deriveStageType',
      {
        target: 'workbench',
        name,
        code,
        sidecar: {
          componentType,
          props: remap(sidecar.props),
          ...(sidecar.secrets === undefined ? {} : { secrets: [...sidecar.secrets] }),
          stage: { ...sidecar.stage, from },
        },
      },
      { text: `A copy of the stage type ${from}.`, by: 'agent' },
      scriptHelpers.files,
    )
    if (!script.ok) {
      return partial(script, applied)
    }
    applied.push(`the script ${name}`)

    const accepted = [added.value, script.value]
    const { view } = original
    if (view !== undefined) {
      const written = await writeViewCopy(
        context,
        'deriveStageType',
        {
          target: 'workbench',
          name,
          code: view.code,
          sidecar: { componentType, props: remap(parseViewSidecar(`${from}.view.json`, view.sidecar).props) },
        },
        viewHelpers.files,
      )
      if (!written.ok) {
        return partial(written, applied)
      }
      accepted.push(written.value)
    }

    const values = accepted as Record<string, unknown>[]
    const warnings = values.flatMap((value) => (value.warnings ?? []) as unknown[])
    const { seq, fault } = values[values.length - 1]
    const result: DeriveStageTypeResult = {
      componentType,
      script: name,
      ...(view === undefined ? {} : { view: name }),
    }
    return {
      ok: true,
      value: {
        ok: true,
        seq,
        ...result,
        ...(warnings.length === 0 ? {} : { warnings }),
        ...(fault === undefined ? {} : { fault }),
      },
    }
  }

/**
 * Copies a stage type of Wishem into the project: its component type with new IDs, its script, and its view.
 */
export const deriveStageType: Tool<DeriveStageTypeArgs> = deriveStageTypeWith(readBuiltInStage)
