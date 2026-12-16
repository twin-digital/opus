import type { ComponentTypeDefinition, FieldType, Id, PropMap } from '@thrashplay/wishem-core'
import { codeHash, parseScriptSidecar, type ScriptSidecar, type StageSidecar } from '@thrashplay/wishem-scripts'

const SIDECAR_SUFFIX = '.script.json'

/**
 * A component type of a script. It is a stage type for `addStage` when `offered` is `true`.
 */
export interface StageType {
  readonly componentType: Id
  readonly label: string
  readonly builtIn: boolean
  readonly stage: StageSidecar
  readonly props: PropMap
  /**
   * The script has one secret or more, or the sidecar has `model: true`: the stage costs money.
   */
  readonly cost: boolean
  /**
   * The names of the secrets of the script. No value for a script with none.
   */
  readonly secrets?: readonly string[]
  /**
   * The code hash of the script.
   */
  readonly code: string
  /**
   * The sidecar has the key `stage`: `addStage` offers the type. With no key, `stage` is `{}`.
   */
  readonly offered: boolean
}

/**
 * The fields that each stage type has, found by their labels.
 */
export const STANDARD_FIELDS = [
  { name: 'name', type: 'string' },
  { name: 'input', type: 'image-list' },
  { name: 'output', type: 'image-list' },
  { name: 'runs', type: 'image-list' },
  { name: 'run', type: 'number' },
  { name: 'made', type: 'string' },
  { name: 'taken', type: 'image-list' },
  { name: 'problem', type: 'string' },
  { name: 'spent', type: 'number' },
] as const satisfies readonly { readonly name: string; readonly type: FieldType }[]

export type StandardName = (typeof STANDARD_FIELDS)[number]['name']

/**
 * The sidecar of a text, or no value for a text that is not a correct sidecar.
 */
const sidecarOf = (file: string, text: string): ScriptSidecar | undefined => {
  try {
    return parseScriptSidecar(file, JSON.parse(text))
  } catch {
    return undefined
  }
}

/**
 * The type of each script of a record of the files of a scripts folder, in the order of the file names, with `offered`
 * for a stage type. A script whose type has no definition is left out, because the definition gives the label.
 */
export const stageTypesOf = (
  files: Readonly<Record<string, string>>,
  definitions: readonly ComponentTypeDefinition[],
  builtIn: boolean,
): readonly StageType[] =>
  Object.keys(files)
    .filter((file) => file.endsWith(SIDECAR_SUFFIX))
    .sort()
    .flatMap((file) => {
      const sidecar = sidecarOf(file, files[file])
      const label = definitions.find(({ id }) => id === sidecar?.componentType)?.label
      if (sidecar === undefined || label === undefined) {
        return []
      }
      const { componentType, stage, props, secrets, model } = sidecar
      const code = codeHash(files, file.slice(0, -SIDECAR_SUFFIX.length))
      const offered = stage !== undefined
      const cost = secrets !== undefined || model === true
      return [
        {
          componentType,
          label,
          builtIn,
          stage: stage ?? {},
          props,
          cost,
          ...(secrets !== undefined && { secrets }),
          code,
          offered,
        },
      ]
    })
