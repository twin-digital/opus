import { newPropMap, type Component, type FieldValue, type Id } from '@thrashplay/wishem-core'
import { codeMark } from '@thrashplay/wishem-scripts'
import { PIPELINE_FIELDS } from './ids.js'
import { componentsOf, listOf, pipelineOf, readPipeline, RESTORE_OPEN, type PipelineState } from './read.js'

export interface StageSnapshot {
  readonly component: Id
  readonly type: Id
  readonly enabled: boolean
  /**
   * Each field but `input`, `runs`, `run`, and `spent`.
   */
  readonly fields: Readonly<Record<Id, FieldValue>>
}

export interface PipelineSnapshot {
  /**
   * A hash of the content.
   */
  readonly key: string
  /**
   * ISO 8601, the last time that the asset had this state.
   */
  readonly at: string
  readonly active?: string
  readonly size: { readonly width?: number; readonly height?: number }
  readonly entity: Id
  /**
   * The pipeline component: its ID, and each field but `input`, `runs`, `run`, `spent`, and `hold`.
   */
  readonly pipeline: { readonly component: Id; readonly fields: Readonly<Record<Id, FieldValue>> }
  /**
   * The stages that the list of the pipeline component names, in order.
   */
  readonly stages: readonly StageSnapshot[]
}

const LEFT_OUT_OF_STAGE: readonly string[] = ['input', 'runs', 'run', 'spent']
const LEFT_OUT_OF_PIPELINE: readonly string[] = [...LEFT_OUT_OF_STAGE, 'hold']

/**
 * JSON with the keys of each object in order, so that equal content gives equal text.
 */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, held: unknown) =>
    typeof held === 'object' && held !== null && !Array.isArray(held) ?
      Object.fromEntries(Object.entries(held).sort(([left], [right]) => (left < right ? -1 : 1)))
    : held,
  )

/**
 * The fields of a component but those whose names the list names.
 */
const fieldsOf = (
  state: PipelineState,
  component: Component,
  leftOut: readonly string[],
): Readonly<Record<Id, FieldValue>> => {
  const definition = state.workbench.definitions.find(({ id }) => id === component.type)
  const { props } = definition === undefined ? { props: {} as Record<string, Id> } : newPropMap(definition)
  const skipped = new Set(leftOut.flatMap((name) => props[name] ?? []))
  return Object.fromEntries(Object.entries(component.fields).filter(([field]) => !skipped.has(field)))
}

/**
 * The state of the pipeline of an image asset, with no time, or no value when the asset has no pipeline.
 */
export const snapshotOf = (state: PipelineState, asset: Id): Omit<PipelineSnapshot, 'at'> | undefined => {
  const view = readPipeline(state, asset)
  const found = pipelineOf(state.product, state.workbench, asset)
  if (view === undefined || found === undefined) {
    return undefined
  }
  const components = componentsOf(state.workbench)
  const stages = listOf(found.component).flatMap((id): StageSnapshot[] => {
    const component = components.get(id)
    return component === undefined ?
        []
      : [
          {
            component: id,
            type: component.type,
            enabled: component.enabled,
            fields: fieldsOf(state, component, LEFT_OUT_OF_STAGE),
          },
        ]
  })
  const content = {
    ...(view.active === undefined ? {} : { active: view.active }),
    size: view.size,
    entity: view.entity,
    pipeline: { component: found.component.id, fields: fieldsOf(state, found.component, LEFT_OUT_OF_PIPELINE) },
    stages,
  }
  return { key: codeMark(canonical(content)), ...content }
}

/**
 * True when the history can record the state of the asset: the pipeline is settled, no restore is open, and the
 * pushed picture is not set or is the active picture.
 */
export const recordable = (state: PipelineState, asset: Id): boolean => {
  const view = readPipeline(state, asset)
  const pushed = pipelineOf(state.product, state.workbench, asset)?.component.fields[PIPELINE_FIELDS.pushed]
  return (
    view?.settled === true &&
    !view.problems.includes(RESTORE_OPEN) &&
    (typeof pushed !== 'string' || view.active === pushed)
  )
}
