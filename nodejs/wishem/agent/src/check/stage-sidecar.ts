import { meetsRequirement, type ComponentTypeDefinition, type Id, type PropMap } from '@thrashplay/wishem-core'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { parseScriptSidecar } from '@thrashplay/wishem-scripts'

export interface StageSidecarInput {
  readonly file: string
  /**
   * A sidecar with no other problem.
   */
  readonly sidecar: Readonly<Record<string, unknown>>
  readonly componentType: Id | undefined
  readonly props: PropMap | undefined
  readonly definitions: readonly ComponentTypeDefinition[]
}

/**
 * The problems of the sidecar of a stage script: its key `stage`, the standard fields of its component type, and the
 * standard fields that its prop map maps.
 */
export const stageSidecarProblems = ({
  file,
  sidecar,
  componentType,
  props,
  definitions,
}: StageSidecarInput): string[] => {
  try {
    // A sidecar with no prop map is checked with the map of the labels.
    parseScriptSidecar(file, { ...sidecar, props })
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)]
  }
  const definition = definitions.find(({ id }) => id === componentType)
  const missingFields = STANDARD_FIELDS.filter(
    (field) => definition === undefined || !meetsRequirement(definition, [field]).ok,
  ).map(({ name, type }) => `${file}: the component type has no field "${name}" of the type ${type}`)
  const unmapped =
    props === undefined ?
      []
    : STANDARD_FIELDS.filter(({ name, type }) => {
        const result = definition === undefined ? undefined : meetsRequirement(definition, [{ name, type }])
        return result?.ok === true && props[name] !== result.props[name]
      }).map(({ name }) => `${file}: the prop map does not map "${name}" to the standard field "${name}"`)
  return [...missingFields, ...unmapped]
}
