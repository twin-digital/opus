import { Container } from 'pixi.js'
import { assetComponent, enabledComponents, isBytesHash, TASKS_STOP, taskView } from '@thrashplay/wishem-core'
import type { Component, ComponentTypeDefinition, Id, Model } from '@thrashplay/wishem-core'
import { LinkClosedError } from '@thrashplay/wishem-hub'
import { createImageLoader } from './image-loader.js'
import type { ImageLoader } from './image-loader.js'
import { mappedProps } from './sidecar.js'
import { createTextureCache } from './texture-cache.js'
import type {
  DrawnComponent,
  PixiInputOutcome,
  PixiRenderer,
  PixiViewTools,
  RendererOptions,
  TextureState,
  ViewProps,
} from './types.js'
import { describeWarning, viewWarnings } from './view-warnings.js'

interface Drawn extends DrawnComponent {
  display: Container
  /**
   * True after a failed update hid the object.
   */
  failed: boolean
  /**
   * The hashes that the last update asked for, or the asks of the last good update and of the last update.
   */
  asked: ReadonlySet<string>
  /**
   * The asks of the last update that did not throw.
   */
  goodAsked: ReadonlySet<string>
  /**
   * Hashes that were ready before the last update, kept while a hash of `asked` loads.
   */
  kept: ReadonlySet<string>
}

/**
 * Internal parts of a renderer that a test replaces.
 */
export interface RendererInternals {
  load: ImageLoader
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

const FAILED: TextureState = { status: 'failed' }

const stopTask = async (input: RendererOptions['input'], component: Id): Promise<PixiInputOutcome> => {
  if (!input) {
    return { ok: false, reason: 'not-permitted', problems: [] }
  }
  try {
    return await input.submit({ type: TASKS_STOP, payload: { component } })
  } catch (error) {
    return { ok: false, reason: error instanceof LinkClosedError ? 'unknown' : 'failed', problems: [] }
  }
}

/**
 * Draws at once from `port.read()`, then after each event of the port.
 */
export const startRenderer = (options: RendererOptions): PixiRenderer =>
  startRendererWith(options, { load: createImageLoader() })

/**
 * `startRenderer` with the loader of the images replaced. Not exported by the package.
 */
export const startRendererWith = (options: RendererOptions, internals: RendererInternals): PixiRenderer => {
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
  let lastTasks: unknown = NOT_READ
  let stopped = false
  let lastWarnings = ''

  /**
   * Writes the lines only when they differ from the last lines.
   */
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

  /**
   * Returns no value when the view throws.
   */
  const attempt = <T>(run: () => T): { value: T } | undefined => {
    try {
      return { value: run() }
    } catch (error) {
      onError(error)
      return undefined
    }
  }

  const cache = createTextureCache({
    load: internals.load,
    bytesUrl: () => {
      const { bytesUrl } = port
      return typeof bytesUrl === 'function' ? (hash) => bytesUrl.call(port, hash) : undefined
    },
    index: () => port.read().bytes,
    onChange: () => {
      sync(true)
    },
    onError,
  })

  const setOf = (items: Iterable<string>): ReadonlySet<string> => new Set(items)

  /**
   * Calls `update` with fresh tools, and records the asks of the call.
   */
  const runUpdate = (item: Drawn, part: Model | undefined, run: (tools: PixiViewTools) => void): boolean => {
    const before = new Set([...item.asked, ...item.kept])
    const readyBefore = [...before].filter((hash) => cache.get(hash).status === 'ready')
    const thisAsked = new Set<string>()
    const progress = { loading: false }
    let ended = false
    const tools: PixiViewTools = {
      task: taskView(port.read().tasks, item.component),
      stopTask: () => stopTask(options.input, item.component),
      taskOf: (component) => (typeof component === 'string' ? taskView(port.read().tasks, component) : undefined),
      assetComponent: (asset, componentType) =>
        typeof asset === 'string' ? assetComponent({ assets: part?.assets ?? [] }, asset, componentType) : undefined,
      texture: (hash) => {
        if (ended) {
          throw new Error('wishem: texture was called after the update ended')
        }
        if (!isBytesHash(hash)) {
          return FAILED
        }
        thisAsked.add(hash)
        const state = cache.get(hash)
        progress.loading ||= state.status === 'loading'
        return state
      },
    }
    const result = attempt(() => {
      run(tools)
    })
    ended = true
    if (result) {
      item.asked = thisAsked
      item.goodAsked = thisAsked
      item.kept = progress.loading ? setOf(readyBefore.filter((hash) => !thisAsked.has(hash))) : setOf([])
    } else {
      item.asked = setOf([...item.goodAsked, ...thisAsked])
    }
    return result !== undefined
  }

  const sync = (force = false): void => {
    if (stopped || root.destroyed) {
      return
    }
    const state = port.read()
    const part = state.store as Model | undefined
    if (!force && part === lastPart && state.tasks === lastTasks) {
      return
    }
    // A load of a texture and a new part `tasks` make no display object.
    const updateOnly = force || part === lastPart
    lastPart = part
    lastTasks = state.tasks
    if (!updateOnly) {
      warn(part?.definitions)
    }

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
        if (!item && updateOnly) {
          continue
        }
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
            asked: new Set(),
            goodAsked: new Set(),
            kept: new Set(),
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
        const props = propsOf(entry.props, definition, component.fields)
        if (
          runUpdate(target, part, (tools) => {
            entry.view.update(target.display, props, viewport, tools)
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

    const asked = new Set<string>()
    const kept = new Set<string>()
    for (const item of drawn.values()) {
      item.asked.forEach((hash) => asked.add(hash))
      item.kept.forEach((hash) => kept.add(hash))
    }
    cache.retain(asked, kept)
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
      cache.stop()
      drawn.clear()
      order = []
      root.removeFromParent()
      destroy(root)
    },
  }
}
