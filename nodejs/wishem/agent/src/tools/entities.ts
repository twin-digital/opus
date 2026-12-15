import { duplicateEntity as copyEntity } from '@thrashplay/wishem-core'
import type { FieldValue, NewComponent } from '@thrashplay/wishem-core'
import { submit } from './change.js'
import { newId } from './new-id.js'
import type {
  AddComponentArgs,
  AddEntityArgs,
  ClearFieldArgs,
  DuplicateEntityArgs,
  RemoveComponentArgs,
  RemoveEntityArgs,
  SetEnabledArgs,
  SetEntityNameArgs,
  SetFieldArgs,
} from './schemas.js'
import { resolveTarget } from './target.js'
import type { Tool } from './types.js'

interface NewComponentArgs {
  type: string
  fields?: Record<string, FieldValue> | undefined
  enabled?: boolean | undefined
}

const toComponent = (args: NewComponentArgs): NewComponent => ({
  id: newId('c'),
  type: args.type,
  fields: args.fields ?? {},
  ...(args.enabled === undefined ? {} : { enabled: args.enabled }),
})

export const addEntity: Tool<AddEntityArgs> = (context, args) => {
  const components = (args.components ?? []).map(toComponent)
  const entity = {
    id: newId('e'),
    components,
    ...(args.enabled === undefined ? {} : { enabled: args.enabled }),
  }
  return submit(context, 'addEntity', args.target, (inputs) => inputs.addEntity(entity, args.index), {
    entity: entity.id,
    components: components.map((component) => component.id),
  })
}

export const removeEntity: Tool<RemoveEntityArgs> = (context, args) =>
  submit(context, 'removeEntity', args.target, (inputs) => inputs.removeEntity(args.entity))

export const duplicateEntity: Tool<DuplicateEntityArgs> = (context, args) => {
  const resolved = resolveTarget(context, args.target)
  if (!resolved.ok) {
    return Promise.resolve(resolved)
  }
  const { model } = resolved
  const index = model.entities.findIndex((candidate) => candidate.id === args.entity)
  if (index < 0) {
    return Promise.resolve({ ok: false, text: `The ${args.target} has no entity ${args.entity}.` })
  }
  const copy = copyEntity(model.entities[index], model.definitions, newId)
  return submit(context, 'duplicateEntity', args.target, (inputs) => inputs.addEntity(copy, index + 1), {
    entity: copy.id,
    components: copy.components.map((component) => component.id),
  })
}

export const addComponent: Tool<AddComponentArgs> = (context, args) => {
  const { entity, asset } = args
  if ((entity === undefined) === (asset === undefined)) {
    return Promise.resolve({
      ok: false,
      text: 'The arguments "entity" and "asset" are not correct: give exactly one of them.',
    })
  }
  const component = toComponent(args)
  const index = args.index === undefined ? {} : { index: args.index }
  return submit(
    context,
    'addComponent',
    args.target,
    (inputs) =>
      inputs.addComponent(
        entity === undefined ? { asset: asset as string, component, ...index } : { entity, component, ...index },
      ),
    { component: component.id },
  )
}

export const removeComponent: Tool<RemoveComponentArgs> = (context, args) =>
  submit(context, 'removeComponent', args.target, (inputs) => inputs.removeComponent({ component: args.component }))

export const setField: Tool<SetFieldArgs> = (context, args) =>
  submit(context, 'setField', args.target, (inputs) =>
    inputs.setField({ component: args.component, field: args.field, value: args.value }),
  )

export const clearField: Tool<ClearFieldArgs> = (context, args) =>
  submit(context, 'clearField', args.target, (inputs) =>
    inputs.clearField({ component: args.component, field: args.field }),
  )

export const setEnabled: Tool<SetEnabledArgs> = (context, args) => {
  const { id, enabled } = args
  const resolved = resolveTarget(context, args.target)
  if (!resolved.ok) {
    return Promise.resolve(resolved)
  }
  if (id.startsWith('e_')) {
    return submit(context, 'setEnabled', args.target, (inputs) => inputs.setEntityEnabled({ entity: id, enabled }))
  }
  if (id.startsWith('a_')) {
    return submit(context, 'setEnabled', args.target, (inputs) => inputs.setAssetEnabled({ asset: id, enabled }))
  }
  if (id.startsWith('c_')) {
    return submit(context, 'setEnabled', args.target, (inputs) =>
      inputs.setComponentEnabled({ component: id, enabled }),
    )
  }
  return Promise.resolve({
    ok: false,
    text: `The argument "id" is not correct: "${id}" must start with "e_" (an entity), "a_" (an asset), or "c_" (a component).`,
  })
}

export const setEntityName: Tool<SetEntityNameArgs> = (context, args) =>
  submit(context, 'setEntityName', args.target, (inputs) =>
    inputs.setEntityName({
      entity: args.entity,
      name: args.name,
      ids: { componentType: newId('ct'), field: newId('fld'), component: newId('c') },
    }),
  )
