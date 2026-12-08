// The input map: which keys give which values of an event. No React and no DOM: Node.js code imports this module.
import { isPropName } from '@thrashplay/wishem-core'
import { EVENT_VALUE_LIMITS, isCustomEventName, type EventValue, type EventValues } from '@thrashplay/wishem-scripts'

export const INPUT_MAP_SUFFIX = '.input.json'

const numbered = (prefix: string, suffixes: string): string[] => Array.from(suffixes, (suffix) => `${prefix}${suffix}`)

/**
 * The valid key names. Each one is a `KeyboardEvent.code`, so it names a position of the keyboard.
 */
export const KEY_NAMES: ReadonlySet<string> = new Set([
  ...numbered('Key', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
  ...numbered('Digit', '0123456789'),
  ...numbered('Numpad', '0123456789'),
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Enter',
  'NumpadEnter',
  'Backspace',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'Minus',
  'Equal',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'Semicolon',
  'Quote',
  'Backquote',
  'Comma',
  'Period',
  'Slash',
  'NumpadAdd',
  'NumpadSubtract',
  'NumpadMultiply',
  'NumpadDivide',
  'NumpadDecimal',
])

/**
 * One action of an input map. Each slot is a list of one key name or more.
 */
export type InputAction =
  | { readonly button: readonly string[] }
  | { readonly axis: { readonly negative: readonly string[]; readonly positive: readonly string[] } }
  | {
      readonly direction: {
        readonly left: readonly string[]
        readonly right: readonly string[]
        readonly up: readonly string[]
        readonly down: readonly string[]
      }
    }

/**
 * The content of a file `<Name>.input.json`.
 */
export interface InputMap {
  readonly componentType: string
  readonly event: string
  readonly actions: Readonly<Record<string, InputAction>>
}

export interface InputMapProblem {
  readonly message: string
  readonly path: readonly (string | number)[]
}

type Path = InputMapProblem['path']

const KINDS = ['button', 'axis', 'direction'] as const

const SLOTS = { axis: ['negative', 'positive'], direction: ['left', 'right', 'up', 'down'] } as const

const problem = (message: string, ...path: Path): InputMapProblem => ({ message, path })

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const unknownKeys = (
  object: Readonly<Record<string, unknown>>,
  known: readonly string[],
  subject: string,
  path: Path,
): InputMapProblem[] =>
  Object.keys(object)
    .filter((key) => !known.includes(key))
    .map((key) => problem(`${subject} has the unknown key "${key}".`, ...path, key))

// `used` holds the keys of the earlier places of the map.
const keyListProblems = (action: string, list: unknown, used: Set<unknown>, path: Path): InputMapProblem[] => {
  if (!Array.isArray(list) || list.length === 0) {
    return [problem(`The action "${action}" needs a list of one key or more.`, ...path)]
  }
  return list.flatMap((key: unknown, index) => {
    if (typeof key !== 'string' || !KEY_NAMES.has(key)) {
      return [problem(`The key ${JSON.stringify(key)} is not a valid key name.`, ...path, index)]
    }
    if (used.has(key)) {
      return [problem(`The key "${key}" is in more than one place.`, ...path, index)]
    }
    used.add(key)
    return []
  })
}

const namesOfAction = (name: string, kind: (typeof KINDS)[number]): string[] =>
  kind === 'direction' ? [`${name}X`, `${name}Y`] : [name]

const isValueName = (name: string): boolean => isPropName(name) && name.length <= EVENT_VALUE_LIMITS.keyLength

const nameProblems = (name: string, kind: (typeof KINDS)[number]): InputMapProblem[] => {
  if (!isValueName(name)) {
    return [problem(`The action name "${name}" is not a valid name of a value.`, 'actions', name)]
  }
  const long = namesOfAction(name, kind).find((value) => !isValueName(value))
  const limit = EVENT_VALUE_LIMITS.keyLength.toString()
  return long === undefined ?
      []
    : [problem(`The value name "${long}" has more than ${limit} characters.`, 'actions', name)]
}

const actionProblems = (name: string, action: unknown, used: Set<unknown>): InputMapProblem[] => {
  const path = ['actions', name]
  const subject = `The action "${name}"`
  const object = isObject(action) ? action : {}
  const unknown = unknownKeys(object, KINDS, subject, path)
  const kinds = KINDS.filter((candidate) => Object.hasOwn(object, candidate))
  if (kinds.length !== 1) {
    return [...unknown, problem(`${subject} needs one of "button", "axis", or "direction".`, ...path)]
  }
  const [kind] = kinds
  const found = [...nameProblems(name, kind), ...unknown]
  const body = object[kind]
  if (kind === 'button') {
    return [...found, ...keyListProblems(name, body, used, [...path, kind])]
  }
  if (!isObject(body)) {
    return [...found, problem(`The entry "${kind}" of the action "${name}" is not an object.`, ...path, kind)]
  }
  return [
    ...found,
    ...unknownKeys(body, SLOTS[kind], subject, [...path, kind]),
    ...SLOTS[kind].flatMap((slot) => keyListProblems(name, body[slot], used, [...path, kind, slot])),
  ]
}

const countProblems = (actions: Readonly<Record<string, unknown>>): InputMapProblem[] => {
  const count = Object.entries(actions).flatMap(([name, action]) => {
    const kind = KINDS.find((candidate) => isObject(action) && Object.hasOwn(action, candidate))
    return kind === undefined ? [] : namesOfAction(name, kind)
  }).length
  const limit = EVENT_VALUE_LIMITS.keys
  return count > limit ?
      [problem(`The input map gives ${count.toString()} values. The limit is ${limit.toString()}.`, 'actions')]
    : []
}

const repeatedNameProblems = (actions: Readonly<Record<string, unknown>>): InputMapProblem[] => {
  const seen = new Set<string>()
  return Object.entries(actions).flatMap(([name, action]) => {
    const kinds = KINDS.filter((candidate) => isObject(action) && Object.hasOwn(action, candidate))
    if (kinds.length !== 1 || !isValueName(name)) {
      return []
    }
    return namesOfAction(name, kinds[0]).flatMap((value) => {
      if (seen.has(value)) {
        return [problem(`The value name "${value}" is in more than one action.`, 'actions', name)]
      }
      seen.add(value)
      return []
    })
  })
}

const eventProblems = (event: unknown): InputMapProblem[] => {
  if (typeof event !== 'string') {
    return [problem('The input map has no event name.', 'event')]
  }
  return isCustomEventName(event) ? [] : [problem(`The event name "${event}" is not a custom name.`, 'event')]
}

/**
 * The problems of the content of an input map. It reads no model and no other map. An empty list: the value is an
 * `InputMap`.
 */
export const inputMapProblems = (value: unknown): InputMapProblem[] => {
  if (!isObject(value)) {
    return [problem('The input map is not an object.')]
  }
  const { componentType, event, actions } = value
  const used = new Set()
  return [
    ...unknownKeys(value, ['componentType', 'event', 'actions'], 'The input map', []),
    ...(typeof componentType === 'string' && componentType !== '' ?
      []
    : [problem('The input map has no component type ID.', 'componentType')]),
    ...eventProblems(event),
    ...(isObject(actions) ?
      [
        ...(Object.keys(actions).length === 0 ? [problem('The input map has no action.', 'actions')] : []),
        ...Object.entries(actions).flatMap(([name, action]) => actionProblems(name, action, used)),
        ...repeatedNameProblems(actions),
        ...countProblems(actions),
      ]
    : [problem('The input map has no object of actions.', 'actions')]),
  ]
}

/**
 * The names of the values of a correct map: the order of the actions, and `X` before `Y`.
 */
export const valueNames = (map: InputMap): string[] =>
  Object.entries(map.actions).flatMap(([name, action]) =>
    namesOfAction(name, 'direction' in action ? 'direction' : 'button'),
  )

/**
 * What the player holds.
 */
export interface InputState {
  /**
   * Key names (`KeyboardEvent.code`).
   */
  readonly keys: ReadonlySet<string>
}

const entriesOfAction = (name: string, action: InputAction, { keys }: InputState): [string, EventValue][] => {
  const held = (list: readonly string[]): boolean => list.some((key) => keys.has(key))
  if ('button' in action) {
    return [[name, held(action.button)]]
  }
  if ('axis' in action) {
    return [[name, Number(held(action.axis.positive)) - Number(held(action.axis.negative))]]
  }
  const { left, right, up, down } = action.direction
  const x = Number(held(right)) - Number(held(left))
  // The y axis points down, as on the screen.
  const y = Number(held(down)) - Number(held(up))
  const scale = x !== 0 && y !== 0 ? Math.SQRT1_2 : 1
  return [
    [`${name}X`, x * scale],
    [`${name}Y`, y * scale],
  ]
}

/**
 * All the values of a correct map for a state, in the order of `valueNames`. A diagonal of a direction has the length 1.
 *
 * ```ts
 * actionValues(map, { keys: new Set(['ArrowRight']) }) // { moveX: 1, moveY: 0, sword: false }
 * ```
 */
export const actionValues = (map: InputMap, state: InputState): EventValues =>
  Object.fromEntries(Object.entries(map.actions).flatMap(([name, action]) => entriesOfAction(name, action, state)))

/**
 * The values with no held key.
 */
export const releasedValues = (map: InputMap): EventValues => actionValues(map, { keys: new Set() })

export interface NamedInputMap {
  /**
   * The file name without `.input.json`.
   */
  readonly name: string
  readonly map: InputMap
}

export interface InputMapTable {
  /**
   * The correct maps, in the order of the names.
   */
  readonly maps: readonly NamedInputMap[]
  /**
   * Each problem of each other map.
   */
  readonly problems: readonly { readonly name: string; readonly problem: InputMapProblem }[]
}

const parsed = (file: unknown): { value: unknown } | undefined => {
  if (typeof file !== 'string') {
    return { value: file }
  }
  try {
    return { value: JSON.parse(file) as unknown }
  } catch {
    return undefined
  }
}

/**
 * Makes the table of the input maps. `files` maps a path or a file name to the JSON text or the parsed value. It keeps
 * only the names that end with `.input.json`. A component type has one map: each later map of the type, in the order of
 * the names, has a problem.
 */
export const collectInputMaps = (files: Readonly<Record<string, unknown>>): InputMapTable => {
  const named = Object.entries(files)
    .filter(([path]) => path.endsWith(INPUT_MAP_SUFFIX))
    .map(([path, file]) => ({ name: path.slice(path.lastIndexOf('/') + 1, -INPUT_MAP_SUFFIX.length), file }))
    .toSorted((a, b) => (a.name < b.name ? -1 : 1))
  const owners = new Map<string, string>()
  const maps: NamedInputMap[] = []
  const problems: InputMapTable['problems'][number][] = []
  for (const { name, file } of named) {
    const content = parsed(file)
    const found = [
      ...(isPropName(name) ? [] : [problem(`The name "${name}" is not a valid name.`)]),
      ...(content ? inputMapProblems(content.value) : [problem('The file is not JSON.')]),
    ]
    const type = isPropName(name) && isObject(content?.value) ? content.value.componentType : undefined
    if (typeof type === 'string' && type !== '') {
      const owner = owners.get(type)
      if (owner === undefined) {
        owners.set(type, name)
      } else {
        found.push(problem(`The component type ${type} already has the input map ${owner}.`, 'componentType'))
      }
    }
    if (found.length === 0) {
      maps.push({ name, map: content?.value as InputMap })
    } else {
      problems.push(...found.map((item) => ({ name, problem: item })))
    }
  }
  return { maps, problems }
}
