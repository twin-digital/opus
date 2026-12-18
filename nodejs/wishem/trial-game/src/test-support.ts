import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validateModel } from '@thrashplay/wishem-core'
import type { Component, Entity, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { projectFolder, readAssetSlots, slotFile } from './index.js'
import type { AssetSlot } from './index.js'

export const IMAGE_TYPE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
export const IMAGE_BYTES_FIELD = 'fld_88820135-b958-4773-8066-73a2691fafa5'
export const IMAGE_WIDTH_FIELD = 'fld_3d0f6c1e-9a7b-4e52-8c41-6b2f9d0a7e13'
export const IMAGE_HEIGHT_FIELD = 'fld_a4c82f57-1b3d-4c9e-95f0-7e6a1d2b8c44'
export const NAME_TYPE = 'ct_7e1b4d92-3c58-4a06-b9f1-52d8a0c6e347'
export const NAME_FIELD = 'fld_c06a39e5-8d24-4f71-a3b8-19e5d7f20b6c'

/**
 * The folder of the product model of a copy of the project. Default: the project of this package.
 */
export const modelFolderOf = (project: string = projectFolder) => join(project, 'product', 'model')

/**
 * Reads and checks the product model of a copy of the project. Throws for a model that is not correct.
 */
export const readProductModel = async (project: string = projectFolder): Promise<Model> => {
  const read = await readModelFolder(modelFolderOf(project))
  const checked = read.data === undefined ? undefined : validateModel(read.data)
  if (checked?.ok !== true) {
    throw new Error(`The product model in ${project} is not correct.`)
  }
  return checked.model
}

/**
 * The hash of the image of an asset of the model.
 */
export const hashOf = (model: Model, asset: string): string => {
  const value = model.assets
    .find((candidate) => candidate.id === asset)
    ?.components.find((component) => component.type === IMAGE_TYPE)?.fields[IMAGE_BYTES_FIELD]
  if (typeof value !== 'string') {
    throw new Error(`The asset ${asset} has no image.`)
  }
  return value
}

/**
 * A slot of the manifest with the path of its PNG file and the ID of its asset in the product model.
 */
export interface SlotAsset extends AssetSlot {
  file: string
  asset: string
}

/**
 * Reads the slots of a copy of the project. The map of the asset files gives the asset of each PNG file.
 */
export const readSlotAssets = async (project: string = projectFolder): Promise<SlotAsset[]> => {
  const { slots } = await readAssetSlots(project)
  const map = JSON.parse(await readFile(join(modelFolderOf(project), 'asset-files.json'), 'utf8')) as {
    files: { path: string; asset: string }[]
  }
  return slots.map((slot) => {
    const entry = map.files.find(({ path }) => path === `assets/${slot.name}.png`)
    if (entry === undefined) {
      throw new Error(`The map of the asset files has no file for the slot ${slot.name}.`)
    }
    return { ...slot, file: slotFile(slot.name), asset: entry.asset }
  })
}

export interface ViewSidecar {
  kind: string
  componentType: string
  props: Record<string, string>
}

/**
 * Reads the sidecar of a React view of the product.
 */
export const readViewSidecar = async (name: string): Promise<ViewSidecar> =>
  JSON.parse(
    await readFile(join(projectFolder, 'product', 'views', 'react', `${name}.view.json`), 'utf8'),
  ) as ViewSidecar

/**
 * The first component of the type in each entity of the model, with its entity.
 */
export const componentsOfType = (model: Model, type: string): { entity: Entity; component: Component }[] =>
  model.entities.flatMap((entity) =>
    entity.components.filter((component) => component.type === type).map((component) => ({ entity, component })),
  )
