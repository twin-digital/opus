import { Container } from 'pixi.js'
import { enabledComponents } from '@thrashplay/wishem-core'
import type { Component, ComponentTypeDefinition, Id, Model } from '@thrashplay/wishem-core'
import { mappedProps } from './sidecar.js'
import type { DrawnComponent, PixiRenderer, RendererOptions, ViewProps } from './types.js'
import { describeWarning, viewWarnings } from './view-warnings.js'

interface Drawn extends DrawnComponent {
  display: Container
  /** True after a failed update hid the object. */
  failed: boolean
}

const NOT_READ = Symbol('not read')

const propsOf = (
  map: Readonly<Record<string, Id>>,
  definition: ComponentTypeDefinition,
  fields: Component['fields'],
): ViewProps =>
  Object.fromEntries(mappedProps(map, definition).props.map(({ name, field }) => [name, fields[field.id]]))

const destroy = (display: Container): void => {
  if (!display.destroyed) {
    display.destroy({ children: true })
  }
}

/** Draws at once from `port.read()`, then after each event of the port. */
export const startRenderer = (options: RendererOptions): PixiRenderer => {
  const { port, views, stage, viewport } = options
  const onError =
    options.onError ??
    ((error: unknown) => {
      console.error(error)
    })

  const root = new Container()
  stage.addChild(root)

  const drawn = new Map<string, Drawn>()
  let order: Drawn[] = []
  let lastPart: unknown = NOT_READ
  let stopped = false
  let lastWarnings = ''

  /** Writes the lines only when they differ from the last lines. */
  const warn = (definitions: readonly ComponentTypeDefinition[] | undefined): void => {
    const lines = definitions ? viewWarnings(views, definitions).map(describeWarning) : []
    const text = lines.join('\n')
    if (text !== lastWarnings) {
      lastWarnings = text
      lines.forEach((line) => {
        console.warn(line)
      })
    }
  }

  /** Returns no value when the view throws. */
  const attempt = <T>(run: () => T): { value: T } | undefined => {
    try {
      return { value: run() }
    } catch (error) {
      onError(error)
      return undefined
    }
  }

  const sync = (): void => {
    if (stopped || root.destroyed) {
      return
    }
    const part = port.read().store as Model | undefined
    if (part === lastPart) {
      return
    }
    lastPart = part
    warn(part?.definitions)

    const next: Drawn[] = []
    const wanted = new Set<string>()
    const definitions = new Map((part?.definitions ?? []).map((definition) => [definition.id, definition]))
    for (const entity of part?.entities ?? []) {
      for (const component of enabledComponents(entity)) {
        const definition = definitions.get(component.type)
        const entry = views.get(component.type)
        if (!definition || !entry) {
          continue
        }
        const key = `${component.id}:${component.type}`
        wanted.add(key)

        let item = drawn.get(key)
        if (!item) {
          const created = attempt(() => entry.view.create())
          if (!created) {
            continue
          }
          item = {
            entity: entity.id,
            component: component.id,
            componentType: component.type,
            display: created.value,
            failed: false,
          }
          drawn.set(key, item)
          root.addChild(created.value)
        }

        const target = item
        target.entity = entity.id
        if (target.failed) {
          // The view decides the visibility again.
          target.display.visible = true
        }
        if (
          attempt(() => {
            entry.view.update(target.display, propsOf(entry.props, definition, component.fields), viewport)
          })
        ) {
          target.failed = false
        } else {
          target.display.visible = false
          target.failed = true
        }
        next.push(target)
      }
    }

    for (const [key, item] of drawn) {
      if (!wanted.has(key)) {
        drawn.delete(key)
        root.removeChild(item.display)
        destroy(item.display)
      }
    }

    next.forEach((item, index) => {
      if (root.children[index] !== item.display) {
        root.setChildIndex(item.display, index)
      }
    })
    order = next
  }

  const unsubscribe = port.subscribe((event) => {
    if (event.type !== 'stopping') {
      sync()
    }
  })
  sync()

  return {
    entityAt: (x, y) => {
      if (stopped || root.destroyed) {
        return undefined
      }
      for (let index = order.length - 1; index >= 0; index -= 1) {
        const { display, entity, component, componentType } = order[index]
        if (display.visible && !display.destroyed && display.getBounds().containsPoint(x, y)) {
          return { entity, component, componentType }
        }
      }
      return undefined
    },
    stop: () => {
      if (stopped) {
        return
      }
      stopped = true
      unsubscribe()
      drawn.clear()
      order = []
      root.removeFromParent()
      destroy(root)
    },
  }
}
