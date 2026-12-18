import { nameOf } from '@thrashplay/wishem-core'
import type { ComponentOwner, ComponentTypeDefinition } from '@thrashplay/wishem-core'
import type { JoinedState, RecordedInput } from '@thrashplay/wishem-hub'
import { AGENT_ID } from '../wishes/ids.js'
import type { WishEntry } from '../wishes/wish-list.js'
import { stepClass } from './classes.js'
import type { FoundStep } from './last-step.js'

const MAX_NAME = 24
const MODEL_PARTS = ['store', 'product']
const CODE_NEW_SOURCE = 'code-new'

/**
 * Keeps the names of the model parts and gives the label of a step.
 */
export interface StepNames {
  /**
   * Remembers the names of the state. Call it after each applied input.
   */
  see: (state: JoinedState) => void
  labelOf: (step: FoundStep, state: JoinedState) => string
}

type Fields = Record<string, unknown>

interface ModelLike {
  definitions: ComponentTypeDefinition[]
  entities: ComponentOwner[]
  assets: ComponentOwner[]
}

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined)

const list = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : [])

const cut = (value: string): string => (value.length > MAX_NAME ? `${value.slice(0, MAX_NAME - 1)}…` : value)

const modelOf = (value: unknown): ModelLike | undefined =>
  isFields(value) && Array.isArray(value.definitions) && Array.isArray(value.entities) && Array.isArray(value.assets) ?
    (value as unknown as ModelLike)
  : undefined

const fieldsOf = (value: unknown): Fields => (isFields(value) ? value : {})

/**
 * The memory of one part: the names by ID.
 */
interface Memory {
  entities: Map<string, string>
  assets: Map<string, string>
  types: Map<string, string>
  fields: Map<string, string>
  components: Map<string, { owner: string; ownerKind: 'entity' | 'asset'; type: string }>
}

const newMemory = (): Memory => ({
  entities: new Map(),
  assets: new Map(),
  types: new Map(),
  fields: new Map(),
  components: new Map(),
})

const fieldKey = (type: string, field: string): string => `${type}\u0000${field}`

const remember = (memory: Memory, model: ModelLike): void => {
  for (const definition of model.definitions) {
    memory.types.set(definition.id, definition.label)
    for (const field of definition.fields) {
      memory.fields.set(fieldKey(definition.id, field.id), field.label)
    }
  }
  const owners: [ComponentOwner[], Map<string, string>, 'entity' | 'asset'][] = [
    [model.entities, memory.entities, 'entity'],
    [model.assets, memory.assets, 'asset'],
  ]
  for (const [items, names, ownerKind] of owners) {
    for (const owner of items) {
      const name = nameOf(owner, model.definitions)
      if (name !== undefined) {
        names.set(owner.id, name)
      }
      for (const component of owner.components) {
        memory.components.set(component.id, { owner: owner.id, ownerKind, type: component.type })
      }
    }
  }
}

const withName = (verb: string, name: string | undefined, noun: string, bare = verb): string =>
  name === undefined ? `${bare} ${noun}` : `${verb} ${cut(name)}`

const fieldLabel = (memory: Memory, componentId: unknown, fieldId: unknown): string | undefined => {
  const known = memory.components.get(String(componentId))
  return known === undefined ? undefined : memory.fields.get(fieldKey(known.type, String(fieldId)))
}

const writeLabel = (memory: Memory, payload: Fields): string => {
  const writes = list(payload.writes).map((write) => fieldsOf(fieldsOf(write).payload))
  if (writes.length !== 1) {
    return `set ${String(writes.length)} fields`
  }
  return withName('set', fieldLabel(memory, writes[0].component, writes[0].field), 'a field')
}

const labelOfModelInput = (
  memory: Memory,
  operation: string,
  payload: Fields,
  state: ModelLike | undefined,
): string => {
  const entityName = (id: unknown): string | undefined => memory.entities.get(String(id))
  const assetName = (id: unknown): string | undefined => memory.assets.get(String(id))
  const ownerOf = (id: unknown): string | undefined => {
    const known = memory.components.get(String(id))
    if (known === undefined) {
      return undefined
    }
    return (known.ownerKind === 'entity' ? memory.entities : memory.assets).get(known.owner)
  }
  const typeLabel = (id: unknown): string | undefined => memory.types.get(String(id))
  const onOff = payload.enabled === true ? 'turn on' : 'turn off'
  const definitions = state?.definitions ?? []
  switch (operation) {
    case 'set-field':
      return withName('set', fieldLabel(memory, payload.component, payload.field), 'a field')
    case 'clear-field':
      return withName('clear', fieldLabel(memory, payload.component, payload.field), 'a field')
    case 'write-fields':
      return writeLabel(memory, payload)
    case 'add-entity':
      return withName('add', nameOf(fieldsOf(payload.entity) as unknown as ComponentOwner, definitions), 'an entity')
    case 'remove-entity':
      return withName('remove', entityName(payload.entity), 'an entity')
    case 'set-entity-name':
    case 'set-asset-name':
      return withName('rename', text(payload.name), 'an entity')
    case 'set-entity-enabled':
      return withName(onOff, entityName(payload.entity), 'an entity')
    case 'set-component-enabled':
      return withName(onOff, ownerOf(payload.component), 'a component')
    case 'set-asset-enabled':
      return withName(onOff, assetName(payload.asset), 'an asset')
    case 'add-reference':
    case 'remove-reference':
      return withName('change', fieldLabel(memory, payload.component, payload.field), 'a field')
    case 'add-asset':
      return withName('add', nameOf(fieldsOf(payload.asset) as unknown as ComponentOwner, definitions), 'an asset')
    case 'remove-asset':
      return withName('remove', assetName(payload.asset), 'an asset')
    case 'add-component':
      return withName('add', typeLabel(fieldsOf(payload.component).type), 'a component')
    case 'remove-component':
      return withName('remove', typeLabel(memory.components.get(String(payload.component))?.type), 'a component')
    case 'add-component-type':
      return withName('add type', text(fieldsOf(payload.componentType).label), 'a type', 'add')
    case 'remove-component-type':
      return withName('remove type', typeLabel(payload.componentType), 'a type', 'remove')
    case 'set-component-type-label':
      return withName('rename type', text(payload.label), 'a type', 'rename')
    case 'add-field':
      return withName('add field', text(fieldsOf(payload.field).label), 'a field', 'add')
    case 'remove-field':
      return withName(
        'remove field',
        memory.fields.get(fieldKey(String(payload.componentType), String(payload.field))),
        'a field',
        'remove',
      )
    case 'set-field-label':
      return withName('rename field', text(payload.label), 'a field', 'rename')
    case 'replace-model':
      return 'edit the model'
    case 'replace-definitions':
      return 'edit the types'
    default:
      return 'change'
  }
}

const labelOfCode = (input: RecordedInput): string => {
  const files = Object.entries(fieldsOf(fieldsOf(input.payload).files))
  const paths = files.map(([path]) => path)
  if (input.source === CODE_NEW_SOURCE) {
    const script = paths.find((path) => path.endsWith('.ts') || path.endsWith('.tsx'))
    if (script !== undefined) {
      return `new ${cut(script)}`
    }
  }
  if (files.length === 1) {
    const [[path, content]] = files
    return `${content === null ? 'remove' : 'save'} ${cut(path)}`
  }
  return `save ${String(files.length)} files`
}

/**
 * Creates the names of the labels of a step. The labels are the text of the undo bar.
 */
export const createNames = (): StepNames => {
  const memories = new Map<string, Memory>(MODEL_PARTS.map((part) => [part, newMemory()]))
  const see = (state: JoinedState): void => {
    for (const [part, memory] of memories) {
      const model = modelOf(state[part])
      if (model !== undefined) {
        remember(memory, model)
      }
    }
  }

  const labelOfInput = (input: RecordedInput, state: JoinedState): string => {
    const slash = input.type.indexOf('/')
    const part = input.type.slice(0, slash)
    const operation = input.type.slice(slash + 1)
    const memory = memories.get(part)
    if (memory !== undefined) {
      return labelOfModelInput(memory, operation, fieldsOf(input.payload), modelOf(state[part]))
    }
    return operation === 'set-files' ? labelOfCode(input) : 'change'
  }

  const labelOf = (step: FoundStep, state: JoinedState): string => {
    if (step.kind === 'wish') {
      const entries = list(fieldsOf(state[AGENT_ID]).wishes) as WishEntry[]
      const entry = entries.find((candidate) => candidate.wish === step.wish)
      return entry === undefined ? 'wish' : `wish "${cut(entry.text)}"`
    }
    if (step.group !== undefined) {
      return step.group
    }
    see(state)
    const first = step.inputs.find((input) => stepClass(input)?.kind === 'change') ?? step.inputs[0]
    return labelOfInput(first, state)
  }

  return { see, labelOf }
}
