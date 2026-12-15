import {
  isBytesHash,
  isEqual,
  newPropMap,
  storeInputs,
  type Component,
  type FieldValue,
  type FieldWrite,
  type Id,
  type ImageItem,
} from '@thrashplay/wishem-core'
import { PIPELINE_FIELDS } from './ids.js'
import { componentsOf, itemsOf, listOf, pipelineOf, readPipeline, type PipelineState } from './read.js'
import type { Input, Plan } from './run-plan.js'
import { snapshotOf, type PipelineSnapshot } from './snapshot.js'

/**
 * A state that a list of states gives: with `missing` for a state whose bytes are gone.
 */
export type RestorableState = PipelineSnapshot & { readonly missing?: true }

const refuse = (problem: string): Plan => ({ ok: false, problem })

const STAGE_LEFT_OUT: readonly string[] = ['input', 'runs', 'run', 'spent']
const PIPELINE_LEFT_OUT: readonly string[] = [...STAGE_LEFT_OUT, 'hold']

/**
 * The IDs of the fields of a component that the names give.
 */
const idsOf = (state: PipelineState, component: Component, names: readonly string[]): ReadonlySet<Id> => {
  const definition = state.workbench.definitions.find(({ id }) => id === component.type)
  const { props } = definition === undefined ? { props: {} as Record<string, Id> } : newPropMap(definition)
  return new Set(names.flatMap((name) => props[name] ?? []))
}

/**
 * The ID of a field of a component type by its name.
 */
const fieldOf = (state: PipelineState, type: Id, name: string): Id | undefined => {
  const definition = state.workbench.definitions.find(({ id }) => id === type)
  return definition === undefined ? undefined : newPropMap(definition).props[name]
}

const hashesIn = (value: unknown, found: Set<string>): void => {
  if (isBytesHash(value)) {
    found.add(value)
  } else if (Array.isArray(value)) {
    value.forEach((held) => {
      hashesIn(held, found)
    })
  } else if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach((held) => {
      hashesIn(held, found)
    })
  }
}

/**
 * Each hash that a state names.
 */
const hashesOf = (snapshot: PipelineSnapshot): readonly string[] => {
  const found = new Set<string>()
  hashesIn([snapshot.active, snapshot.pipeline.fields, snapshot.stages.map(({ fields }) => fields)], found)
  return [...found]
}

/**
 * The writes that make the fields of a component the `wanted` fields. A field of `leftOut` stays as it is.
 */
const writesOf = (
  component: Id,
  held: Component | undefined,
  wanted: Readonly<Record<Id, FieldValue>>,
  leftOut: ReadonlySet<Id>,
): FieldWrite[] => [
  ...Object.entries(wanted).flatMap(([field, value]): FieldWrite[] =>
    held !== undefined && isEqual(held.fields[field], value) ?
      []
    : [{ type: 'set-field', payload: { component, field, value } }],
  ),
  ...Object.keys(held?.fields ?? {}).flatMap((field): FieldWrite[] =>
    field in wanted || leftOut.has(field) ? [] : [{ type: 'clear-field', payload: { component, field } }],
  ),
]

/**
 * The plan that gives back the pipeline and the picture of a state of an image asset, under a hold of the reconciler.
 */
export const restoreState = (
  state: PipelineState,
  { asset, snapshot }: { asset: Id; snapshot: RestorableState },
): Plan => {
  const view = readPipeline(state, asset)
  const found = pipelineOf(state.product, state.workbench, asset)
  if (view === undefined || found === undefined) {
    return refuse('The asset has no picture.')
  }
  if (snapshotOf(state, asset)?.key === snapshot.key) {
    return refuse('This state is the state now.')
  }
  if (snapshot.missing === true) {
    return refuse('The bytes of this state are missing.')
  }
  if (!view.settled) {
    return refuse('A stage works. Try again after the run.')
  }
  const { entity, component: own, target, fields: image } = found
  const components = componentsOf(state.workbench)
  const wantedIds = new Set(snapshot.stages.map(({ component }) => component))
  const inEntity = new Set(entity.components.map(({ id }) => id))
  const removed = listOf(own).filter((id) => inEntity.has(id) && id !== own.id && !wantedIds.has(id))
  const added = snapshot.stages.filter(({ component }) => !inEntity.has(component))
  const flagged = snapshot.stages.filter(({ component, enabled }) => {
    const held = components.get(component)
    return held !== undefined && inEntity.has(component) && held.enabled !== enabled
  })

  const hold = (value: boolean): Input =>
    storeInputs().setField({ component: own.id, field: PIPELINE_FIELDS.hold, value })
  const size: readonly (readonly [Id, number | undefined])[] = [
    [image.width, snapshot.size.width],
    [image.height, snapshot.size.height],
  ]
  const wantedPicture: readonly (readonly [Id, FieldValue | undefined])[] = [[image.bytes, snapshot.active], ...size]
  const pictureWrites = wantedPicture.flatMap(([field, value]): FieldWrite[] =>
    isEqual(target.fields[field], value) ? []
    : value === undefined ? [{ type: 'clear-field', payload: { component: target.id, field } }]
    : [{ type: 'set-field', payload: { component: target.id, field, value } }],
  )

  const stageWrites = snapshot.stages.flatMap((stage): FieldWrite[] => {
    const held = inEntity.has(stage.component) ? components.get(stage.component) : undefined
    const writes = writesOf(
      stage.component,
      held,
      stage.fields,
      idsOf(state, held ?? ({ type: stage.type } as Component), STAGE_LEFT_OUT),
    )
    if (held !== undefined) {
      return writes
    }
    // A component that the plan adds starts with the pictures of its output.
    const output = fieldOf(state, stage.type, 'output')
    const runs = fieldOf(state, stage.type, 'runs')
    const run = fieldOf(state, stage.type, 'run')
    const items: readonly ImageItem[] = output === undefined ? [] : itemsOf(stage.fields[output])
    const last = Math.max(0, ...items.flatMap(({ notes }) => (typeof notes.run === 'number' ? [notes.run] : [])))
    const kept: FieldWrite[] = [
      ...(runs === undefined ?
        []
      : [{ type: 'set-field' as const, payload: { component: stage.component, field: runs, value: items } }]),
      ...(run === undefined || last === 0 ?
        []
      : [{ type: 'set-field' as const, payload: { component: stage.component, field: run, value: last } }]),
    ]
    return [...writes, ...kept]
  })
  const ownWrites = writesOf(own.id, own, snapshot.pipeline.fields, idsOf(state, own, PIPELINE_LEFT_OUT))

  return {
    ok: true,
    copy: [],
    ensure: hashesOf(snapshot),
    inputs: [
      hold(true),
      ...(pictureWrites.length === 0 ? [] : [storeInputs('product').writeFields({ writes: pictureWrites })]),
      ...removed.map((component) => storeInputs().removeComponent({ component })),
      ...added.map(({ component, type }) =>
        storeInputs().addComponent({ entity: entity.id, component: { id: component, type, fields: {} } }),
      ),
      ...[...added.filter(({ enabled }) => !enabled), ...flagged].map(({ component, enabled }) =>
        storeInputs().setComponentEnabled({ component, enabled }),
      ),
      storeInputs().writeFields({
        writes: [
          ...ownWrites,
          ...stageWrites,
          { type: 'set-field', payload: { component: own.id, field: PIPELINE_FIELDS.hold, value: false } },
        ],
      }),
    ],
    made: {},
  }
}
