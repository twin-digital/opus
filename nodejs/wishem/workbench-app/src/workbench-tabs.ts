import { enabledComponents, nameOf, type Id, type Model } from '@thrashplay/wishem-core'
import { drawnEntities, type ViewTable } from '@thrashplay/wishem-renderer-react'

export const GAME_TAB = 'game'
export const PACKAGES_TAB = 'packages'
export const SETTINGS_TAB = 'settings'

export interface ToolTab {
  id: Id
  label: string
}

export interface WorkbenchTabs {
  /**
   * The entities of the app bar line.
   */
  bar: readonly Id[]
  tools: readonly ToolTab[]
}

/**
 * Splits the drawn entities of the workbench model: an entity with a drawn component of a built-in type goes in the app
 * bar line, and each other one is a tool with a tab.
 */
export const workbenchTabs = (views: ViewTable, model: Model, builtInTypes: ReadonlySet<Id>): WorkbenchTabs => {
  const definitions = new Map(model.definitions.map((definition) => [definition.id, definition]))
  const entities = new Map(model.entities.map((entity) => [entity.id, entity]))
  const bar: Id[] = []
  const tools: ToolTab[] = []
  for (const id of drawnEntities(views, model)) {
    const entity = entities.get(id)
    if (!entity) {
      continue
    }
    const drawn = enabledComponents(entity).filter(({ type }) => views.has(type) && definitions.has(type))
    if (drawn.some(({ type }) => builtInTypes.has(type))) {
      bar.push(id)
    } else {
      tools.push({ id, label: nameOf(entity, model.definitions) ?? definitions.get(drawn[0].type)?.label ?? id })
    }
  }
  return { bar, tools }
}
