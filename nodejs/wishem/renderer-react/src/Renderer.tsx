import type { ComponentTypeDefinition, Entity, FieldValue, Id, Model } from '@thrashplay/wishem-core'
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
import { RESERVED_PROP_NAMES } from './field-names.js'
import { findHolds } from './hold.js'
import type { PropMap } from './sidecar.js'
import { createViewTools, type InputPort } from './view-tools.js'
import { describeWarning, holdWarnings, viewWarnings } from './view-warnings.js'

/** The two operations of a port that a renderer uses. */
export type PortReader = Pick<Port, 'read' | 'subscribe'>

export interface RendererProps {
  port: PortReader
  views: ViewTable
  /** With no value, each input of a view has the outcome `not-permitted`. */
  input?: InputPort
}

interface ViewHostProps {
  view: ComponentType<ViewProps>
  /** The ID of the component that the view draws. */
  component: Id
  definition: ComponentTypeDefinition
  propMap: PropMap
  /** The props of the fields. */
  fields: Readonly<Record<string, FieldValue | ReactNode>>
  input: InputPort | undefined
}

/** Gives a view its fields and its tools. The tools stay the same until the input port, the component, the definition, or the prop map changes. */
const ViewHost = ({ view: View, component, definition, propMap, fields, input }: ViewHostProps) => {
  const wishem = useMemo(
    () => createViewTools({ input, component, definition, props: propMap }),
    [input, component, definition, propMap],
  )
  return createElement(View, Object.assign({}, fields, { wishem }))
}

/**
 * Draws each component that has a view, from the part `store` of the joined state of a port.
 * Each picture is in a wrapper that gives its entity, its component, and its component type.
 * A held entity is drawn only in the picture of its holder, as the prop of a `reference` field.
 * The renderer sends an input only when a view calls its tools, and only through `input`.
 * It attaches no subsystem and closes no port.
 */
export const Renderer = ({ port, views, input }: RendererProps) => {
  const subscribe = useCallback((listener: () => void) => port.subscribe(listener), [port])
  const getStore = useCallback(() => port.read().store as Model | undefined, [port])
  const model = useSyncExternalStore(subscribe, getStore)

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

  /** One wrapper for each component of the entity that has a view. `path` holds the holders above it. */
  const draw = (entity: Entity, path: readonly Id[]): ReactNode[] => {
    const here = [...path, entity.id]
    return model.definitions.flatMap((definition) => {
      const component = entity.components.find((candidate) => candidate.type === definition.id)
      const entry = views.get(definition.id)
      if (!component || !entry) {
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
          />
        </div>,
      ]
    })
  }

  return <>{model.entities.filter(({ id }) => !holds.held.has(id)).flatMap((entity) => draw(entity, []))}</>
}
