import type { Id } from '@thrashplay/wishem-core'
import { PIPELINE_FIELDS, PIPELINE_TYPE } from './ids.js'
import { readPipelines, type PipelineState, type PipelineView } from './read.js'

export interface GarbagePlan {
  readonly pictures: readonly {
    readonly asset: Id
    /**
     * The component ID of the stage.
     */
    readonly stage: string
    readonly label: string
    readonly image: string
  }[]
  /**
   * The pipeline entities whose asset is gone.
   */
  readonly entities: readonly Id[]
}

/**
 * The hash of each picture that a reference setting of a stage of a pipeline holds.
 */
const referencedBy = (views: readonly PipelineView[]): ReadonlySet<string> =>
  new Set(
    views.flatMap(({ stages }) =>
      stages.flatMap(({ references }) => references.flatMap(({ items }) => items.map(({ image }) => image))),
    ),
  )

/**
 * The hash of each picture that a stage or the pipeline component of the pipeline holds in `input`, `output`, or `runs`
 * of the pipeline component.
 */
const heldIn = ({ stages, result }: PipelineView): ReadonlySet<string> =>
  new Set(
    [
      ...stages.flatMap(({ input, output }) => [...input, ...output]),
      ...result.input,
      ...result.output,
      ...result.runs,
    ].map(({ image }) => image),
  )

/**
 * The pictures of `runs` that nothing needs, and the pipeline entities whose asset is gone. `kept` gives the hashes of
 * the states of the history of an asset. With `asset`, the plan is the plan of that asset, with no entity.
 */
export const garbagePlan = (
  state: PipelineState,
  kept: (asset: Id) => ReadonlySet<string>,
  asset?: Id,
): GarbagePlan => {
  const views = readPipelines(state)
  const referenced = referencedBy(views)
  const pictures = views
    .filter((view) => asset === undefined || view.asset === asset)
    .flatMap((view) => {
      const held = heldIn(view)
      const states = kept(view.asset)
      return view.stages.flatMap((stage) => {
        const needed = stage.runs.map(
          ({ image, notes }) => held.has(image) || notes.picked === true || referenced.has(image) || states.has(image),
        )
        // A picture that a needed picture of the stage names with `from` is needed too.
        for (let changed = true; changed;) {
          changed = false
          const named = new Set(
            stage.runs.flatMap(({ notes }, index) =>
              needed[index] && typeof notes.from === 'string' ? notes.from.split(', ') : [],
            ),
          )
          stage.runs.forEach(({ label }, index) => {
            if (!needed[index] && label !== undefined && named.has(label)) {
              needed[index] = true
              changed = true
            }
          })
        }
        return stage.runs.flatMap(({ image, label }, index) =>
          needed[index] ? [] : [{ asset: view.asset, stage: stage.component, label: label ?? image, image }],
        )
      })
    })
  return { pictures, entities: asset === undefined ? goneEntities(state) : [] }
}

/**
 * The entities with a pipeline component whose `target` is no component of an asset of the product.
 */
const goneEntities = ({ product, workbench }: PipelineState): readonly Id[] => {
  const targets = new Set(product.assets.flatMap(({ components }) => components.map(({ id }) => id)))
  return workbench.entities
    .filter(({ components }) =>
      components.some(
        ({ type, fields }) =>
          type === PIPELINE_TYPE &&
          typeof fields[PIPELINE_FIELDS.target] === 'string' &&
          !targets.has(fields[PIPELINE_FIELDS.target] as Id),
      ),
    )
    .map(({ id }) => id)
}
