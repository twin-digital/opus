import { enabledComponents, isEqual, type Id, type Model, type PropMap } from '@thrashplay/wishem-core'
import type { EventValues } from '@thrashplay/wishem-scripts'

/**
 * One event for one component. `props` is set for `changed`. `values` can be set for a custom name.
 */
export interface ComponentEvent {
  /**
   * An event name or a custom name.
   */
  readonly event: string
  readonly entity: Id
  readonly component: Id
  readonly componentType: Id
  readonly props?: readonly string[]
  readonly values?: EventValues
}

export interface EventRuleInput {
  /**
   * `false` before `update/start`: no event comes.
   */
  readonly begun: boolean
  /**
   * The components that got `start`, before the input.
   */
  readonly started: readonly Id[]
  /**
   * The components that were live before the input.
   */
  readonly live: ReadonlySet<Id>
  /**
   * The model after the input of the store.
   */
  readonly model: Model
  /**
   * The names of the changed props of each component, in the order of the map.
   */
  readonly changed: Readonly<Record<Id, readonly string[]>>
  /**
   * `true` for `time/advance`.
   */
  readonly tick: boolean
  /**
   * The components that kept their ID and got a different type. Each one is removed and added. Default: none.
   */
  readonly retyped?: ReadonlySet<Id>
  /**
   * The component types whose script changed. A live started component of one of them gets `reload` before `changed`. Default: none.
   */
  readonly reloaded?: ReadonlySet<Id>
}

export interface EventRuleResult {
  /**
   * In the model order. A component gets `reload` and then `changed`, or one other event.
   */
  readonly events: readonly ComponentEvent[]
  /**
   * In the model order.
   */
  readonly started: readonly Id[]
}

/**
 * The IDs of the enabled components of the enabled entities.
 */
export const liveComponents = (model: Model): Set<Id> =>
  new Set(model.entities.flatMap((entity) => enabledComponents(entity).map((component) => component.id)))

/**
 * The IDs of the components that are in both models with a different type.
 */
export const retypedComponents = (before: Model, after: Model): Set<Id> => {
  const old = new Map(before.entities.flatMap((entity) => entity.components.map((c) => [c.id, c.type] as const)))
  return new Set(
    after.entities.flatMap((entity) =>
      entity.components.filter((c) => old.has(c.id) && old.get(c.id) !== c.type).map((c) => c.id),
    ),
  )
}

/**
 * For each component in both models: the names of the mapped props whose value changed, in the order of the map.
 */
export const changedProps = (
  before: Model,
  after: Model,
  propMapOf: (componentType: Id) => PropMap | undefined,
): Record<Id, readonly string[]> => {
  const old = new Map(before.entities.flatMap((entity) => entity.components.map((c) => [c.id, c] as const)))
  const result: Record<Id, readonly string[]> = {}
  for (const entity of after.entities) {
    for (const component of entity.components) {
      const previous = old.get(component.id)
      const map = propMapOf(component.type)
      if (previous === undefined || map === undefined) {
        continue
      }
      const names = Object.entries(map)
        .filter(([, field]) => !isEqual(previous.fields[field], component.fields[field]))
        .map(([name]) => name)
      if (names.length > 0) {
        result[component.id] = names
      }
    }
  }
  return result
}

/**
 * The rule of the events (D7): one function from the state before and the model after.
 */
export const eventsOf = (input: EventRuleInput): EventRuleResult => {
  if (!input.begun) {
    return { events: [], started: input.started }
  }
  const retyped = input.retyped ?? new Set<Id>()
  const startedBefore = new Set(input.started.filter((id) => !retyped.has(id)))
  const events: ComponentEvent[] = []
  const started: Id[] = []
  for (const entity of input.model.entities) {
    const liveNow = new Set(enabledComponents(entity).map((component) => component.id))
    for (const component of entity.components) {
      const target = { entity: entity.id, component: component.id, componentType: component.type }
      const isLive = liveNow.has(component.id)
      if (!startedBefore.has(component.id)) {
        if (isLive) {
          events.push({ event: 'start', ...target })
          started.push(component.id)
        }
        continue
      }
      started.push(component.id)
      const wasLive = input.live.has(component.id)
      if (isLive && !wasLive) {
        events.push({ event: 'enable', ...target })
      } else if (!isLive && wasLive) {
        events.push({ event: 'disable', ...target })
      } else if (isLive && input.tick) {
        events.push({ event: 'time/advance', ...target })
      } else if (isLive) {
        if (input.reloaded?.has(component.type) === true) {
          events.push({ event: 'reload', ...target })
        }
        const props = input.changed[component.id] as readonly string[] | undefined
        if (props !== undefined && props.length > 0) {
          events.push({ event: 'changed', ...target, props })
        }
      }
    }
  }
  return { events, started }
}
