import { meetsRequirement, type Id } from '@thrashplay/wishem-core'
import { PIPELINE_FIELDS, PIPELINE_TYPE } from './ids.js'
import type { PipelineState, PipelineView } from './read.js'

/**
 * What the stages of a pipeline spent, in US dollars.
 */
export const pipelineCost = ({ stages }: Pick<PipelineView, 'stages'>): number =>
  stages.reduce((sum, { spent }) => sum + spent, 0)

/**
 * What the stages of each pipeline entity of the workbench model spent, in US dollars. A pipeline whose asset is gone
 * counts too.
 */
export const projectCost = ({ workbench }: Pick<PipelineState, 'workbench'>): number => {
  const components = workbench.entities.flatMap((entity) => entity.components)
  const listed = new Set(
    components.flatMap(({ type, fields }): readonly Id[] => {
      const stages = type === PIPELINE_TYPE ? fields[PIPELINE_FIELDS.stages] : undefined
      return Array.isArray(stages) ? (stages as readonly Id[]) : []
    }),
  )
  return components
    .filter(({ id }) => listed.has(id))
    .reduce((sum, { type, fields }) => {
      const definition = workbench.definitions.find(({ id }) => id === type)
      const found =
        definition === undefined ? undefined : meetsRequirement(definition, [{ name: 'spent', type: 'number' }])
      const spent = found?.ok === true ? fields[found.props.spent] : undefined
      return sum + (typeof spent === 'number' ? spent : 0)
    }, 0)
}
