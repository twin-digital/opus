import {
  enabledComponents,
  positionOf,
  type Asset,
  type ComponentTypeDefinition,
  type Entity,
  type FieldValue,
  type Id,
} from '@thrashplay/wishem-core'
import type { Port } from '@thrashplay/wishem-hub'
import {
  createElement,
  Fragment,
  memo,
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
import { browserFrames, type FrameSource } from './frames.js'
import { findHolds } from './hold.js'
import { createMotionStore, valueAt, type Blend, type MotionStore } from './motion.js'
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
  /**
   * The source of the time and of the frames. With no value, `browserFrames`.
   */
  frames?: FrameSource
  /**
   * Draws only these top-level entities. With no value, each top-level entity.
   */
  entities?: readonly Id[]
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
  /**
   * The blend of each prop whose field moves, by the name of the prop.
   */
  blends: Readonly<Record<string, Blend>>
  motion: MotionStore
}

interface WrittenWarnings {
  last: string
  byViews: WeakMap<ViewTable, string>
}

/**
 * The warnings that the renderers of each port saw last: of all tables of views, and of each table.
 */
const writtenWarnings = new WeakMap<PortReader, WrittenWarnings>()

const noFrames = (): (() => void) => () => undefined
const noTime = (): number => 0

const sameEntries = (a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean => {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && Object.is(a[key], b[key]))
}

const sameHost = (a: ViewHostProps, b: ViewHostProps): boolean =>
  a.view === b.view &&
  a.component === b.component &&
  a.definition === b.definition &&
  a.propMap === b.propMap &&
  a.input === b.input &&
  a.assets === b.assets &&
  a.bytesUrl === b.bytesUrl &&
  a.tasks === b.tasks &&
  a.motion === b.motion &&
  sameEntries(a.blends, b.blends) &&
  sameEntries(a.fields, b.fields)

/**
 * Gives a view its fields and its tools.
 * The tools stay the same until the input port, the component, the definition,
 * the prop map, the list of assets, the function `bytesUrl`, or the part `tasks` changes.
 * A view with a blend gets the blended value at the frame time.
 */
const ViewHost = memo(
  ({
    view: View,
    component,
    definition,
    propMap,
    fields,
    input,
    assets,
    bytesUrl,
    tasks,
    blends,
    motion,
  }: ViewHostProps) => {
    const moving = Object.keys(blends).length > 0
    const frameTime = useSyncExternalStore(
      moving ? motion.subscribeFrame : noFrames,
      moving ? motion.readFrame : noTime,
    )
    const wishem = useMemo(
      () => createViewTools({ input, component, definition, props: propMap, assets, bytesUrl, tasks }),
      [input, component, definition, propMap, assets, bytesUrl, tasks],
    )
    const drawn = moving ? { ...fields } : fields
    for (const [name, blend] of Object.entries(blends)) {
      ;(drawn as Record<string, unknown>)[name] = valueAt(blend, frameTime)
    }
    return createElement(View, Object.assign({}, drawn, { wishem }))
  },
  sameHost,
)

const noBlends: Readonly<Record<string, Blend>> = {}

/**
 * The blends of the props of one component, by the name of the prop.
 */
const blendsOf = (props: PropMap, component: Id, all: ReadonlyMap<string, Blend>): Readonly<Record<string, Blend>> => {
  if (all.size === 0) {
    return noBlends
  }
  const found: Record<string, Blend> = {}
  for (const [name, fieldId] of Object.entries(props)) {
    const blend = all.get(`${component} ${fieldId}`)
    if (blend !== undefined) {
      found[name] = blend
    }
  }
  return found
}

/**
 * Draws each enabled component that has a view, in the order of the entities and of their components, from the part `store` of the joined state of a port.
 * A view reads the status of a task from the part `tasks`.
 * Each picture is in a wrapper that gives its entity, its component, and its component type.
 * The wrappers of a top-level entity with an enabled `Position` component are in one box at `x`, `y` px (`data-wishem-position`).
 * An entity with no view has no box.
 * A held entity is drawn only in the picture of its holder, as the prop of a `reference` field.
 * With `entities`, only the entities of the list are drawn at the top level, in the order of the part `store`.
 * A disabled entity, a disabled component, and a disabled held entity are drawn nowhere. A holder holds its entities whether or not it is enabled.
 * The renderer sends an input only when a view calls its tools, and only through `input`.
 * The renderers of one port write a set of warnings to the console one time.
 * A smooth number value moves between two ticks: a view gets the blended value at each frame of `frames`.
 * It attaches no subsystem and closes no port.
 */
export const Renderer = ({ port, views, input, frames = browserFrames, entities: only }: RendererProps) => {
  const subscribe = useCallback((listener: () => void) => port.subscribe(listener), [port])
  // A new `views` starts a new motion store.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const motion = useMemo(() => createMotionStore(port, frames), [port, views, frames])
  const motionState = useSyncExternalStore(motion.subscribe, motion.read)
  const { model, blends } = motionState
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
    const shared = writtenWarnings.get(port) ?? { last: '', byViews: new WeakMap<ViewTable, string>() }
    writtenWarnings.set(port, shared)
    const isWritten = text === lastWarned.current || text === shared.last || text === shared.byViews.get(views)
    // Each renderer records its set, also when it writes nothing.
    lastWarned.current = text
    shared.last = text
    shared.byViews.set(views, text)
    if (!isWritten) {
      warnings.forEach((line) => {
        console.warn(line)
      })
    }
  }, [port, views, warnings])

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
            blends={blendsOf(entry.props, component.id, blends)}
            motion={motion}
          />
        </div>,
      ]
    })
  }

  return (
    <>
      {model.entities
        .filter(({ id }) => !holds.held.has(id) && (only?.includes(id) ?? true))
        .flatMap((entity) => {
          const nodes = draw(entity, [])
          const position = nodes.length > 0 ? positionOf(entity, model.definitions) : undefined
          return position === undefined ? nodes : (
              [
                <div
                  key={entity.id}
                  data-wishem-position={entity.id}
                  style={{ position: 'absolute', left: position.x, top: position.y }}
                >
                  {nodes}
                </div>,
              ]
            )
        })}
    </>
  )
}
