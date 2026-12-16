import {
  isEqual,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
  type Model,
  type NewAsset,
  type ReferenceScope,
} from '@thrashplay/wishem-core'
import type { ApplyContext, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import type { LoadedScript, ResultAsset, ResultAssetComponent } from '@thrashplay/wishem-scripts'
import type { StoreWrite, TaskEntry, TaskMade } from './part.js'
import { propsHash } from './props-hash.js'
import { throughWrites } from './through.js'
import { writeInput } from './write-store.js'

export const componentOf = (model: Model, id: Id): Component | undefined =>
  model.entities.flatMap((entity) => entity.components).find((candidate) => candidate.id === id)

export const isFieldValue = (value: unknown): value is FieldValue | undefined =>
  value === undefined || ['string', 'number', 'boolean'].includes(typeof value) || Array.isArray(value)

export interface WriteSessionOptions {
  /**
   * The store of the update subsystem.
   */
  readonly store: ModelSubsystem<Model>
  /**
   * The stores by ID: `store` and each target.
   */
  readonly stores: ReadonlyMap<string, ModelSubsystem<Model>>
  /**
   * The target stores in the order of the scope.
   */
  readonly targets: readonly ModelSubsystem<Model>[]
  /**
   * The model of `store` at the start.
   */
  readonly start: Model
  readonly input: RecordedInput
  readonly context: ApplyContext
}

/**
 * The models of the stores of one input, and the writes that apply to them.
 */
export interface WriteSession {
  /**
   * The model of `store` after the writes so far.
   */
  model: Model
  readonly writes: StoreWrite[]
  /**
   * The scope of a reference: the model of `store`, and then each target.
   */
  scope: () => ReferenceScope
  /**
   * Applies one write to the model of its store with the `apply` of that store.
   */
  apply: (write: StoreWrite) => void
}

export const createWriteSession = (options: WriteSessionOptions): WriteSession => {
  const { store, stores, targets, input, context } = options
  const others = new Map<string, Model>()
  for (const target of targets) {
    const part = context.read()[target.id] as Model | undefined
    if (part !== undefined) {
      others.set(target.id, part)
    }
  }
  const session: WriteSession = {
    model: options.start,
    writes: [],
    scope: () => [
      { store: store.id, model: session.model },
      ...[...others].map(([id, other]) => ({ store: id, model: other })),
    ],
    apply: (write) => {
      const id = write.store ?? store.id
      const owner = stores.get(id) as ModelSubsystem<Model>
      const written = owner.apply(
        id === store.id ? session.model : (others.get(id) as Model),
        writeInput(owner, input, write),
        context,
      )
      if (id === store.id) {
        session.model = written
      } else {
        others.set(id, written)
      }
      session.writes.push(write)
    },
  }
  return session
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isFlag = (value: unknown): boolean => value === undefined || typeof value === 'boolean'

const isAssetComponent = (value: unknown): value is ResultAssetComponent =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.type === 'string' &&
  isFlag(value.enabled) &&
  isObject(value.fields)

const isAsset = (value: unknown): value is ResultAsset =>
  isObject(value) &&
  typeof value.id === 'string' &&
  isFlag(value.product) &&
  isFlag(value.enabled) &&
  Array.isArray(value.components)

const readNewAssets = (value: unknown): readonly ResultAsset[] => {
  if (!Array.isArray(value)) {
    throw new TypeError('The value of "newAssets" is not a list.')
  }
  return value.map((item: unknown, index) => {
    if (!isAsset(item)) {
      throw new TypeError(
        `The item ${String(index)} of "newAssets" is not an asset: it needs a string "id" and a list "components".`,
      )
    }
    const bad = item.components.findIndex((component) => !isAssetComponent(component))
    if (bad >= 0) {
      throw new TypeError(
        `The component ${String(bad)} of the new asset ${item.id} needs a string "id", a string "type", and an object "fields".`,
      )
    }
    return item
  })
}

const checkNewIds = (scope: ReferenceScope, assets: readonly ResultAsset[]): void => {
  const taken = new Set(
    scope.flatMap(({ model }) =>
      [...model.entities, ...model.assets].flatMap((owner) => [owner.id, ...owner.components.map((c) => c.id)]),
    ),
  )
  for (const id of assets.flatMap((asset) => [asset.id, ...asset.components.map((c) => c.id)])) {
    if (taken.has(id)) {
      throw new TypeError(`The ID ${id} of a new asset or component is already in use.`)
    }
    taken.add(id)
  }
}

const copyOf = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(copyOf)
  : isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyOf(item)]))
  : value

const addAssets = (session: WriteSession, value: unknown, script: string): void => {
  const assets = readNewAssets(value)
  checkNewIds(session.scope(), assets)
  // The scope holds the own store, and then each target.
  const target = session.scope().at(1)?.store
  for (const { product, ...item } of assets) {
    if (product === true && target === undefined) {
      throw new TypeError(
        `The new asset ${item.id} cannot go into the product: only a task of a workbench with a product can do this.`,
      )
    }
    session.apply({
      type: 'add-asset',
      payload: { asset: copyOf(item) as NewAsset },
      script,
      ...(product === true ? { store: target } : {}),
    })
  }
}

export interface WriteResultOptions {
  /**
   * `true` for a task result: the result can hold the key `newAssets`.
   */
  readonly newAssets?: boolean
  /**
   * `true` for the payload of `tasks/result`: `null` of an own prop or of a name of `through` clears the field.
   */
  readonly clearNull?: boolean
}

const nullToUndefined = (result: Record<string, unknown>): Record<string, unknown> => {
  const copy: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(result)) {
    if (name === 'newAssets') {
      copy[name] = value
    } else if (name !== 'through') {
      copy[name] = value === null ? undefined : value
    } else if (isObject(value)) {
      copy[name] = Object.fromEntries(
        Object.entries(value).map(([prop, fields]) => [
          prop,
          isObject(fields) ?
            Object.fromEntries(Object.entries(fields).map(([field, item]) => [field, item === null ? undefined : item]))
          : fields,
        ]),
      )
    } else {
      copy[name] = value
    }
  }
  return copy
}

/**
 * Converts the result of a handler or a task to writes and applies them to the session: the new assets of a task
 * result, then the own props in the order of the keys, and then `through`. Throws a `TypeError` for a new asset that
 * breaks a rule, for the key `newAssets` without the option `newAssets`, and for a prop that is not in the prop map or
 * has a value that is not a prop value. It throws `ReferenceWriteError` for a write through a reference that is not
 * valid. With `path` (the path of a task result), it throws `TaskCycleError` for a write that changes a field of a
 * component on the path.
 */
export const writeResult = (
  session: WriteSession,
  result: Record<string, unknown>,
  script: LoadedScript,
  component: Id,
  current: Component,
  definition: ComponentTypeDefinition,
  path?: readonly Id[],
  options: WriteResultOptions = {},
): void => {
  if (options.clearNull === true) {
    result = nullToUndefined(result)
  }
  if (Object.hasOwn(result, 'newAssets')) {
    if (options.newAssets !== true) {
      throw new TypeError('The key "newAssets" is only for the result of a task.')
    }
    addAssets(session, result.newAssets, script.name)
  }
  for (const [name, value] of Object.entries(result)) {
    if (name === 'through' || name === 'newAssets') {
      continue
    }
    const field = Object.hasOwn(script.props, name) ? script.props[name] : undefined
    if (field === undefined) {
      throw new TypeError(`The prop "${name}" is not in the prop map.`)
    }
    if (!isFieldValue(value)) {
      throw new TypeError(`The value of the prop "${name}" is not a prop value.`)
    }
    const own = componentOf(session.model, component)?.fields[field]
    if (value === undefined ? own === undefined : isEqual(own, value)) {
      continue
    }
    session.apply(
      value === undefined ?
        { type: 'clear-field', payload: { component, field }, script: script.name }
      : { type: 'set-field', payload: { component, field, value }, script: script.name },
    )
  }
  if (Object.hasOwn(result, 'through')) {
    const after = componentOf(session.model, component) ?? current
    for (const write of throughWrites(session.scope(), script, definition, after, result.through, path)) {
      session.apply(write)
    }
  }
}

/**
 * What a successful result was made from: the sorted field IDs of the props of the mark that the prop map of `script`
 * has and that `result` does not write on the own component, and the hash of their values in the mark. `null` when
 * `script` is not known.
 */
export const madeOf = (
  entry: Pick<TaskEntry, 'props'>,
  script: LoadedScript | undefined,
  result: Record<string, unknown> | undefined,
): TaskMade | null => {
  if (script === undefined) {
    return null
  }
  const pairs = Object.entries(entry.props)
    .filter(
      ([name]) =>
        Object.hasOwn(script.props, name) &&
        !(result !== undefined && name !== 'through' && Object.hasOwn(result, name)),
    )
    .map(([name, value]) => [script.props[name], value] as const)
    .sort(([left], [right]) =>
      left < right ? -1
      : left > right ? 1
      : 0,
    )
  const fields = pairs.map(([field]) => field)
  return {
    fields,
    hash: propsHash(
      fields,
      pairs.map(([, value]) => value as FieldValue),
    ),
  }
}
