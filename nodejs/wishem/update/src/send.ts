import { enabledComponents, type Id, type Model } from '@thrashplay/wishem-core'
import { InputRefusedError } from '@thrashplay/wishem-hub'
import {
  eventValuesProblem,
  isCustomEventName,
  isTask,
  type EventValues,
  type LoadedScript,
  type SendPayload,
} from '@thrashplay/wishem-scripts'
import { frozenValues } from './event-values.js'
import { needsPerson } from './needs-person.js'
import type { ComponentEvent } from './events.js'
import type { TaskEntry, TasksPart } from './part.js'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const refuse = (message: string, path?: readonly string[]) =>
  new InputRefusedError([path === undefined ? { message } : { message, path: [...path] }])

/**
 * Checks `update/send`. Gives the event to run, or throws `InputRefusedError`.
 */
export const sendEvent = (
  payload: unknown,
  model: Model,
  begun: boolean,
  scripts: ReadonlyMap<Id, LoadedScript>,
  tasks: TasksPart = {},
  person = true,
): ComponentEvent => {
  if (!isRecord(payload)) {
    throw refuse('The payload of update/send has no object.', ['payload'])
  }
  const { component: id, name } = payload as Partial<Record<keyof SendPayload, unknown>>
  if (typeof id !== 'string') {
    throw refuse('The payload of update/send has no string component.', ['payload', 'component'])
  }
  if (typeof name !== 'string') {
    throw refuse('The payload of update/send has no string name.', ['payload', 'name'])
  }
  if (!isCustomEventName(name)) {
    throw refuse(`The name "${name}" is not a custom name.`, ['payload', 'name'])
  }
  const hasValues = Object.hasOwn(payload, 'values')
  const problem = hasValues ? eventValuesProblem(payload.values) : undefined
  if (problem !== undefined) {
    throw refuse(problem.message, ['payload', ...problem.path])
  }
  const entity = model.entities.find((candidate) => candidate.components.some((c) => c.id === id))
  const component = entity?.components.find((c) => c.id === id)
  if (entity === undefined || component === undefined) {
    throw refuse(`The component ${id} is not a component of an entity.`, ['payload', 'component'])
  }
  if (!entity.enabled || !enabledComponents(entity).some((c) => c.id === id)) {
    throw refuse(`The component ${id} is disabled.`, ['payload', 'component'])
  }
  if (!begun) {
    throw refuse('The scripts did not start.')
  }
  const script = scripts.get(component.type)
  if (script === undefined) {
    throw refuse(`The component type ${component.type} has no script.`, ['payload', 'component'])
  }
  if (!Object.hasOwn(script.handlers, name)) {
    throw refuse(`The script ${script.name} has no handler "${name}".`, ['payload', 'name'])
  }
  if (!person && isTask(script.handlers[name]) && needsPerson(script)) {
    throw refuse(`The script ${script.name} uses a secret. Only an action of a person starts its task.`, [
      'payload',
      'component',
    ])
  }
  if (isTask(script.handlers[name]) && (tasks[id] as TaskEntry | undefined)?.status === 'working') {
    throw refuse(`The task of the component ${id} is working.`, ['payload', 'component'])
  }
  return {
    event: name,
    entity: entity.id,
    component: id,
    componentType: component.type,
    ...(hasValues ? { values: frozenValues(payload.values as EventValues) } : {}),
  }
}
