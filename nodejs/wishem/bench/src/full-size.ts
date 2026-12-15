import type {
  Component,
  ComponentTypeDefinition,
  Entity,
  FieldType,
  FieldValue,
  Id,
  Model,
} from '@thrashplay/wishem-core'
import type { LoadedScript } from '@thrashplay/wishem-scripts'

/**
 * An ID from a counter, in the form of a UUID.
 */
const countedId = (prefix: string, kind: number, count: number): Id =>
  `${prefix}_${String(kind).padStart(8, '0')}-0000-4000-8000-${count.toString(16).padStart(12, '0')}`

const typeId = (count: number) => countedId('ct', 1, count)
const fieldId = (count: number) => countedId('fld', 2, count)
const entityId = (count: number) => countedId('e', 3, count)
const componentId = (count: number) => countedId('c', 4, count)

const ROOM_COUNT = 19
const MOVER_COUNT = 9
const THING_COUNT = 67

/**
 * The size of the shown room in logical pixels.
 */
const ROOM_WIDTH = 640
const ROOM_HEIGHT = 320

const SPEED = 70
const FRAMES = 4

const types = { room: typeId(1), mover: typeId(2), thing: typeId(3) }

const fields = {
  room: { name: fieldId(1), tiles: fieldId(2), shown: fieldId(3) },
  mover: {
    name: fieldId(4),
    x: fieldId(5),
    y: fieldId(6),
    speed: fieldId(7),
    active: fieldId(8),
    frame: fieldId(9),
    phaseX: fieldId(10),
    phaseY: fieldId(11),
  },
  thing: { name: fieldId(12), text: fieldId(13), x: fieldId(14), y: fieldId(15) },
}

/**
 * The IDs of the model of the full size. `movers` holds the components of the type `Mover`, the hero first.
 */
export const fullSizeIds = {
  types,
  fields,
  movers: Array.from({ length: MOVER_COUNT }, (_item, index) => componentId(ROOM_COUNT + index + 1)),
}

const definition = <Name extends string>(
  id: Id,
  label: string,
  ids: Record<Name, Id>,
  fieldTypes: Record<Name, FieldType>,
  smooth: readonly NoInfer<Name>[] = [],
): ComponentTypeDefinition => ({
  id,
  label,
  fields: (Object.keys(ids) as Name[]).map((name) => ({
    id: ids[name],
    label: name,
    type: fieldTypes[name],
    ...(smooth.includes(name) ? { smooth: true } : {}),
  })),
})

const definitions = (): ComponentTypeDefinition[] => [
  definition(types.room, 'Room', fields.room, { name: 'string', tiles: 'string', shown: 'boolean' }),
  definition(
    types.mover,
    'Mover',
    fields.mover,
    {
      name: 'string',
      x: 'number',
      y: 'number',
      speed: 'number',
      active: 'boolean',
      frame: 'number',
      phaseX: 'number',
      phaseY: 'number',
    },
    ['x', 'y'],
  ),
  definition(types.thing, 'Thing', fields.thing, { name: 'string', text: 'string', x: 'number', y: 'number' }),
]

/**
 * Walls on the border and floor in the middle, one line for each row.
 */
const tiles = (width: number, height: number): string =>
  Array.from({ length: height }, (_row, y) =>
    Array.from({ length: width }, (_tile, x) =>
      x === 0 || y === 0 || x === width - 1 || y === height - 1 ? '#' : '.',
    ).join(''),
  ).join('\n')

/**
 * One room of 40 × 20, 11 of 20 × 10, and 7 of 30 × 17: 6,570 tiles.
 */
const roomSize = (index: number): [number, number] =>
  index === 0 ? [40, 20]
  : index <= 11 ? [20, 10]
  : [30, 17]

/**
 * The position on one side of the room, a triangle wave of the time. `phase` is the way in pixels at the time 0.
 * The sum is in thousandths of a pixel, so that a whole time gives a short number.
 */
const bounce = (phase: number, now: number, speed: number, side: number): number => {
  const period = 2 * side * 1000
  const way = (phase * 1000 + now * speed) % period
  return Math.min(way, period - way) / 1000
}

const roomFields = (index: number): Record<Id, FieldValue> => ({
  [fields.room.name]: `room-${String(index + 1)}`,
  [fields.room.tiles]: tiles(...roomSize(index)),
  [fields.room.shown]: index === 0,
})

const moverFields = (index: number): Record<Id, FieldValue> => {
  // Odd phases: no tick of 50, 33, or 16 ms ends at the position where it started.
  const phaseX = 101 + 136 * index
  const phaseY = 33 + 66 * index
  return {
    [fields.mover.name]: index === 0 ? 'hero' : `creature-${String(index)}`,
    [fields.mover.x]: bounce(phaseX, 0, SPEED, ROOM_WIDTH),
    [fields.mover.y]: bounce(phaseY, 0, SPEED, ROOM_HEIGHT),
    [fields.mover.speed]: SPEED,
    [fields.mover.active]: true,
    [fields.mover.frame]: 0,
    [fields.mover.phaseX]: phaseX,
    [fields.mover.phaseY]: phaseY,
  }
}

const thingFields = (index: number): Record<Id, FieldValue> => ({
  [fields.thing.name]: `thing-${String(index + 1)}`,
  [fields.thing.text]: `The text of the thing ${String(index + 1)}.`,
  [fields.thing.x]: (index * 37) % ROOM_WIDTH,
  [fields.thing.y]: (index * 23) % ROOM_HEIGHT,
})

/**
 * Makes the model of the full size: 19 rooms, then 9 movers, then 67 things, each an entity with one component.
 */
export const fullSizeModel = (): Model => {
  const groups = [
    { type: types.room, count: ROOM_COUNT, fieldsOf: roomFields },
    { type: types.mover, count: MOVER_COUNT, fieldsOf: moverFields },
    { type: types.thing, count: THING_COUNT, fieldsOf: thingFields },
  ]
  const components: Omit<Component, 'id'>[] = groups.flatMap(({ type, count, fieldsOf }) =>
    Array.from({ length: count }, (_item, index) => ({ type, enabled: true, fields: fieldsOf(index) })),
  )
  const entities: Entity[] = components.map((component, index) => ({
    id: entityId(index + 1),
    enabled: true,
    components: [{ id: componentId(index + 1), ...component }],
  }))
  return { definitions: definitions(), entities, assets: [] }
}

/**
 * The model of the full size with only the first mover active.
 */
export const oneMoverModel = (): Model => {
  const model = fullSizeModel()
  const still = new Set(fullSizeIds.movers.slice(1))
  for (const component of model.entities.flatMap((entity) => entity.components)) {
    if (still.has(component.id)) {
      component.fields[fields.mover.active] = false
    }
  }
  return model
}

export interface MoverOptions {
  /**
   * Also changes the prop `frame` at each tick. Default `false`.
   */
  frame?: boolean
}

/**
 * The script `Mover`: at each tick, it moves each active mover in the shown room. The handler `ping` writes no prop.
 */
export const moverScript = (options: MoverOptions = {}): LoadedScript => ({
  name: 'Mover',
  componentType: types.mover,
  props: Object.fromEntries(Object.entries(fields.mover).filter(([name]) => name !== 'name')),
  code: '',
  handlers: {
    'time/advance': (props, { event }) => {
      if (event.type !== 'time/advance' || props.active !== true) {
        return undefined
      }
      const speed = props.speed as number
      return {
        x: bounce(props.phaseX as number, event.now, speed, ROOM_WIDTH),
        y: bounce(props.phaseY as number, event.now, speed, ROOM_HEIGHT),
        ...(options.frame === true ? { frame: event.ticks % FRAMES } : {}),
      }
    },
    ping: () => undefined,
  },
})
