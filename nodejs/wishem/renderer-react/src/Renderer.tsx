import {
  enabledComponents,
  type Asset,
  type ComponentTypeDefinition,
  type Entity,
  type FieldValue,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import type { Port } from '@thrashplay/wishem-hub'
import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react'
import type { ViewProps, ViewTable } from './collect-views.js'
import { bytesUrlOf } from './bytes-url.js'
import { RESERVED_PROP_NAMES } from './field-names.js'
import { findHolds } from './hold.js'
import type { PropMap } from './sidecar.js'
import { createViewTools, type InputPort, type ViewTools } from './view-tools.js'
import { describeWarning, holdWarnings, viewWarnings } from './view-warnings.js'

/**
 * The operations of a port that a renderer uses.
 * A renderer uses `bytesUrl` only for the function `bytesUrl` of a view.
 */
export type PortReader = Pick<Port, 'read' | 'subscribe'> & { bytesUrl?: (hash: string) => string }

export interface RendererProps {
  port: PortReader
  views: ViewTable
  /**
   * With no value, each input of a view has the outcome `not-permitted`.
   */
  input?: InputPort
}

interface ViewHostProps {
  view: ComponentType<ViewProps>
  /**
   * The ID of the component that the view draws.
   */
  component: Id
  definition: ComponentTypeDefinition
  propMap: PropMap
  /**
   * The props of the fields.
   */
  fields: Readonly<Record<string, FieldValue | ReactNode>>
  input: InputPort | undefined
  assets: readonly Asset[]
  bytesUrl: ViewTools['bytesUrl']
  /**
   * The part `tasks`.
   */
  tasks: unknown
}

/**
 * Gives a view its fields and its tools.
 * The tools stay the same until the input port, the component, the definition,
 * the prop map, the list of assets, the function `bytesUrl`, or the part `tasks` changes.
 */
const ViewHost = ({
  view: View,
  component,
  definition,
  propMap,
  fields,
  input,
  assets,
  bytesUrl,
  tasks,
}: ViewHostProps) => {
  const wishem = useMemo(
    () => createViewTools({ input, component, definition, props: propMap, assets, bytesUrl, tasks }),
    [input, component, definition, propMap, assets, bytesUrl, tasks],
  )
  return createElement(View, Object.assign({}, fields, { wishem }))
}

/**
 * Draws each enabled component that has a view, in the order of the entities and of their components, from the part `store` of the joined state of a port.
 * A view reads the status of a task from the part `tasks`.
 * Each picture is in a wrapper that gives its entity, its component, and its component type.
 * A held entity is drawn only in the picture of its holder, as the prop of a `reference` field.
 * A disabled entity, a disabled component, and a disabled held entity are drawn nowhere. A holder holds its entities whether or not it is enabled.
 * The renderer sends an input only when a view calls its tools, and only through `input`.
 * It attaches no subsystem and closes no port.
 */
export const Renderer = ({ port, views, input }: RendererProps) => {
  const subscribe = useCallback((listener: () => void) => port.subscribe(listener), [port])
  const getStore = useCallback(() => port.read().store as Model | undefined, [port])
  const model = useSyncExternalStore(subscribe, getStore)
  const getTasks = useCallback(() => port.read().tasks, [port])
  const tasks = useSyncExternalStore(subscribe, getTasks)
  const bytesUrl = useMemo(() => bytesUrlOf(port), [port])

  const holds = useMemo(() => (model ? findHolds(views, model) : undefined), [views, model])
  const warnings = useMemo(
    () =>
      model ? [...viewWarnings(views, model.definitions), ...holdWarnings(views, model)].map(describeWarning) : [],
    [views, model],
  )
  const lastWarned = useRef('')
  useEffect(() => {
    const text = warnings.join('\n')
    if (text === lastWarned.current) {
      return
    }
    lastWarned.current = text
    warnings.forEach((line) => {
      console.warn(line)
    })
  }, [warnings])

  if (!model || !holds) {
    return null
  }

  const entities = new Map(model.entities.map((entity) => [entity.id, entity]))

  const definitions = new Map(model.definitions.map((definition) => [definition.id, definition]))

  /**
   * One wrapper for each enabled component of the entity that has a view, in order. `path` holds the holders above it.
   */
  const draw = (entity: Entity, path: readonly Id[]): ReactNode[] => {
    const here = [...path, entity.id]
    return enabledComponents(entity).flatMap((component) => {
      const definition = definitions.get(component.type)
      const entry = views.get(component.type)
      if (!definition || !entry) {
        return []
      }
      const fields = Object.fromEntries(
        Object.entries(entry.props)
          .filter(([name]) => !(RESERVED_PROP_NAMES as readonly string[]).includes(name))
          .map(([name, fieldId]): [string, FieldValue | ReactNode] => {
            const field = definition.fields.find(({ id }) => id === fieldId)
            if (!field) {
              return [name, undefined]
            }
            const value: FieldValue | undefined = component.fields[field.id]
            const picture = (id: Id): ReactNode => {
              const named = entities.get(id)
              return named && !here.includes(id) ? draw(named, here) : null
            }
            if (field.type === 'reference' && typeof value === 'string') {
              return [name, picture(value)]
            }
            if (field.type === 'reference-list' && Array.isArray(value)) {
              return [
                name,
                (value as readonly Id[]).map((id) => {
                  const item = picture(id)
                  return item === null ? null : <Fragment key={id}>{item}</Fragment>
                }),
              ]
            }
            return [name, value]
          }),
      )
      return [
        <div
          key={component.id}
          data-wishem-entity={entity.id}
          data-wishem-component={component.id}
          data-wishem-component-type={definition.id}
          style={{ display: 'contents' }}
        >
          <ViewHost
            view={entry.view}
            component={component.id}
            definition={definition}
            propMap={entry.props}
            fields={fields}
            input={input}
            assets={model.assets}
            bytesUrl={bytesUrl}
            tasks={tasks}
          />
        </div>,
      ]
    })
  }

  return <>{model.entities.filter(({ id }) => !holds.held.has(id)).flatMap((entity) => draw(entity, []))}</>
}
