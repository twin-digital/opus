import {
  enabledComponents,
  nameOf,
  type AssetFilesPart,
  type Entity,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import { PIPELINE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { drawnEntities, type ViewTable } from '@thrashplay/wishem-renderer-react'
import type { TabItem } from '@thrashplay/wishem-ui'
import { assetLabel, pathsOf } from './components/assets.js'
import type { OpenImage } from './layout-store.js'

export const GAME_TAB = 'game'
export const PACKAGES_TAB = 'packages'
export const SETTINGS_TAB = 'settings'

export interface ToolTab {
  id: Id
  label: string
}

export interface ImageTab {
  /**
   * The ID of the asset.
   */
  id: Id
  label: string
}

/**
 * The open image assets of the layout record, with the product that names them.
 */
export interface OpenImages {
  images: readonly OpenImage[]
  product: Model | undefined
  files: AssetFilesPart
}

export interface WorkbenchTabs {
  /**
   * The entities of the app bar line.
   */
  bar: readonly Id[]
  tools: readonly ToolTab[]
  /**
   * The tabs of the open images that the product has, in the order in which they were opened.
   */
  images: readonly ImageTab[]
}

const isPipelineEntity = (entity: Entity): boolean =>
  enabledComponents(entity).some(({ type }) => type === PIPELINE_TYPE)

const imageTabs = ({ images, product, files }: OpenImages): ImageTab[] =>
  images.flatMap(({ asset: id }) => {
    const asset = product?.assets.find((candidate) => candidate.id === id)
    return asset && product ? [{ id, label: assetLabel(asset, product.definitions, pathsOf(files, id)) }] : []
  })

/**
 * Splits the drawn entities of the workbench model: an entity with a drawn component of a built-in type goes in the app
 * bar line, and each other one is a tool with a tab. A pipeline entity is neither.
 */
export const workbenchTabs = (
  views: ViewTable,
  model: Model,
  builtInTypes: ReadonlySet<Id>,
  open?: OpenImages,
): WorkbenchTabs => {
  const definitions = new Map(model.definitions.map((definition) => [definition.id, definition]))
  const entities = new Map(model.entities.map((entity) => [entity.id, entity]))
  const bar: Id[] = []
  const tools: ToolTab[] = []
  for (const id of drawnEntities(views, model)) {
    const entity = entities.get(id)
    if (!entity || isPipelineEntity(entity)) {
      continue
    }
    const drawn = enabledComponents(entity).filter(({ type }) => views.has(type) && definitions.has(type))
    if (drawn.some(({ type }) => builtInTypes.has(type))) {
      bar.push(id)
    } else {
      tools.push({ id, label: nameOf(entity, model.definitions) ?? definitions.get(drawn[0].type)?.label ?? id })
    }
  }
  return { bar, tools, images: open ? imageTabs(open) : [] }
}

/**
 * The items of the tab list `Workbench`: `Game`, the tools, the open images, `Packages`, and `Settings`. The menu `More`
 * can take a tool or an image.
 */
export const tabItems = (
  tools: readonly ToolTab[],
  images: readonly ImageTab[],
  onClose: (asset: Id) => void,
): TabItem[] => [
  { id: GAME_TAB, label: 'Game', keep: true },
  ...tools,
  ...images.map(({ id, label }) => ({
    id,
    label,
    close: {
      label: `Close ${label}`,
      onClose: () => {
        onClose(id)
      },
    },
  })),
  { id: PACKAGES_TAB, label: 'Packages', keep: true },
  { id: SETTINGS_TAB, label: 'Settings', keep: true },
]
