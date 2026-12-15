import type { Component, Id, ImageItem } from '@thrashplay/wishem-core'
import type { StageType } from './stage-types.js'

/**
 * The most characters of the name of a reference.
 */
export const REFERENCE_NAME_LIMIT = 32

/**
 * One reference of the argument of `setReferences`.
 */
export interface ReferenceArg {
  readonly name: string
  /**
   * With no `stage`: the item follows the pipeline component of this image asset.
   */
  readonly asset?: Id
  /**
   * With `asset`: the item follows this stage of the pipeline of that asset.
   */
  readonly stage?: string
  /**
   * In place of `asset`: a label or a hash of a picture of this pipeline.
   */
  readonly picture?: string
  /**
   * In place of `asset` and `picture`: the name of an item of the setting now, which stays as it is with `name`.
   */
  readonly keep?: string
}

/**
 * The component that an item follows, or no value for the item of a fixed picture.
 */
export const followsOf = ({ notes }: ImageItem): Id | undefined =>
  typeof notes.follows === 'string' ? notes.follows : undefined

/**
 * The reference settings of a stage component: each with its name, its field, and its items.
 */
export const referenceSettingsOf = (
  component: Component,
  { stage, props }: StageType,
): readonly { setting: string; field: Id; items: readonly ImageItem[] }[] =>
  (stage.references ?? []).flatMap((setting) => {
    if (!Object.hasOwn(props, setting)) {
      return []
    }
    const field = props[setting]
    const value = component.fields[field]
    return [{ setting, field, items: Array.isArray(value) ? (value as readonly ImageItem[]) : [] }]
  })

/**
 * A component of a pipeline, with the components that it depends on: the one before it in its list, then each one that
 * it follows.
 */
export interface GraphNode {
  readonly asset: Id
  readonly before?: Id
  readonly follows: readonly Id[]
}

export type ReferenceGraph = ReadonlyMap<Id, GraphNode>

/**
 * The components from `start` to `goal` through their dependencies, or no value.
 */
const pathTo = (graph: ReferenceGraph, start: Id, goal: Id): readonly Id[] | undefined => {
  const seen = new Set<Id>()
  const walk = (id: Id): readonly Id[] | undefined => {
    if (id === goal) {
      return [id]
    }
    const node = graph.get(id)
    if (node === undefined || seen.has(id)) {
      return undefined
    }
    seen.add(id)
    for (const next of [...node.follows, ...(node.before === undefined ? [] : [node.before])]) {
      const rest = walk(next)
      if (rest !== undefined) {
        return [id, ...rest]
      }
    }
    return undefined
  }
  return walk(start)
}

/**
 * The loop that a reference of the component `from` to the component `to` would close, as the IDs of the assets of
 * their pipelines: from the asset of `from` back to it. No value when `to` does not depend on `from`.
 */
export const loopIn = (graph: ReferenceGraph, from: Id, to: Id): readonly Id[] | undefined => {
  const source = graph.get(from)
  const path = source === undefined ? undefined : pathTo(graph, to, from)
  if (source === undefined || path === undefined) {
    return undefined
  }
  const assets = [source.asset, ...path.map((id) => (graph.get(id) as GraphNode).asset)]
  const turns = assets.filter((asset, index) => asset !== assets[index - 1])
  return turns.length === 1 ? [turns[0], turns[0]] : turns
}
