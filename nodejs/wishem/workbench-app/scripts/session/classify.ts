import { isEqual } from '@thrashplay/wishem-core'
import type { Asset, Model } from '@thrashplay/wishem-core'
import type { JoinedState, RecordedInput } from '@thrashplay/wishem-hub'
import type { Action } from '@thrashplay/wishem-host-nodejs/session-log'

/**
 * The roles of the sources of the inputs. The start script knows the source IDs of the ports and the subsystems.
 */
export interface SourceRoles {
  isPage(source: string): boolean
  isProductStorage(source: string): boolean
  isAgent(source: string): boolean
}

const GENERATION_LABEL = 'Generation'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const modelOf = (state: JoinedState, id: string): Model | undefined => {
  const part = state[id]
  return isRecord(part) && Array.isArray(part.assets) ? (part as unknown as Model) : undefined
}

/**
 * The IDs of the types with the label `Generation`.
 */
const generationTypes = (model: Model): ReadonlySet<string> =>
  new Set(model.definitions.filter((definition) => definition.label === GENERATION_LABEL).map(({ id }) => id))

const isGeneration = (asset: Asset | undefined, types: ReadonlySet<string>): boolean =>
  asset?.components.some((component) => types.has(component.type)) === true

const assetsOf = (model: Model | undefined): readonly Asset[] => model?.assets ?? []

const added = (before: readonly Asset[], after: readonly Asset[]): readonly Asset[] =>
  after.filter((asset) => !before.some((old) => old.id === asset.id))

/**
 * The IDs of the product assets that an input adds, removes, or changes.
 */
const changedAssets = (before: readonly Asset[], after: readonly Asset[]): readonly string[] => [
  ...after
    .filter(
      (asset) =>
        !isEqual(
          before.find((old) => old.id === asset.id),
          asset,
        ),
    )
    .map(({ id }) => id),
  ...before.filter((old) => !after.some((asset) => asset.id === old.id)).map(({ id }) => id),
]

/**
 * The new values of the fields of the type `asset` of the components of entities and assets that name a candidate (a workbench asset with a `Generation` component).
 */
const componentsOfModel = (model: Model | undefined) => [
  ...(model?.entities ?? []).flatMap((entity) => entity.components),
  ...(model?.assets ?? []).flatMap((asset) => asset.components),
]

const selected = (before: Model | undefined, after: Model): readonly string[] => {
  const types = generationTypes(after)
  const typeOf = (id: string) => after.definitions.find((definition) => definition.id === id)
  const old = new Map(componentsOfModel(before).map((component) => [component.id, component]))
  const values: string[] = []
  for (const component of componentsOfModel(after)) {
    for (const field of typeOf(component.type)?.fields ?? []) {
      const value = component.fields[field.id]
      if (field.type !== 'asset' || typeof value !== 'string') {
        continue
      }
      if (
        !isEqual(old.get(component.id)?.fields[field.id], value) &&
        isGeneration(
          after.assets.find(({ id }) => id === value),
          types,
        )
      ) {
        values.push(value)
      }
    }
  }
  return values
}

/**
 * Gives the actions of one applied input: the rules of the design in order. It is pure.
 *
 * `earlier` holds the actions of the session so far. A generation of a generator with an earlier
 * `generation` or `regeneration` line is a `regeneration`.
 */
export const classifyInput = (
  input: RecordedInput,
  before: JoinedState,
  after: JoinedState,
  earlier: readonly Action[],
  roles: SourceRoles,
): readonly Action[] => {
  const { seq, source, type } = input
  const payload = isRecord(input.payload) ? input.payload : {}
  if (type.startsWith('hub/')) {
    return []
  }
  if (type === 'agent/wish') {
    return [typeof payload.wish === 'string' ? { kind: 'wish', seq, wish: payload.wish } : { kind: 'wish', seq }]
  }
  if (type === 'agent/undo') {
    return [{ kind: 'undo', seq }]
  }
  if (type.startsWith('agent/') || roles.isAgent(source)) {
    return []
  }

  const store = modelOf(after, 'store')
  if (type === 'tasks/result' && payload.error === undefined && store !== undefined) {
    const types = generationTypes(store)
    const images = added(assetsOf(modelOf(before, 'store')), store.assets).filter((asset) =>
      isGeneration(asset, types),
    ).length
    if (images > 0) {
      const generator = typeof payload.component === 'string' ? payload.component : ''
      const again = earlier.some(
        (action) => (action.kind === 'generation' || action.kind === 'regeneration') && action.generator === generator,
      )
      return [{ kind: again ? 'regeneration' : 'generation', seq, generator, images }]
    }
  }

  const productBefore = assetsOf(modelOf(before, 'product'))
  const productAfter = assetsOf(modelOf(after, 'product'))
  if (type === 'product/add-asset' && roles.isPage(source)) {
    const asset = added(productBefore, productAfter).at(0)
    return asset === undefined ? [] : [{ kind: 'import', seq, asset: asset.id }]
  }

  const actions: Action[] = []
  if (roles.isPage(source) || roles.isProductStorage(source)) {
    actions.push(
      ...changedAssets(productBefore, productAfter).map((asset): Action => ({
        kind: 'asset-change',
        seq,
        asset,
        input: type,
      })),
    )
  }
  if (store !== undefined) {
    actions.push(...selected(modelOf(before, 'store'), store).map((asset): Action => ({ kind: 'select', seq, asset })))
  }
  return actions
}
