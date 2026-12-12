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
 * The names of the gamepad buttons. Each name is a position of the standard mapping of the Gamepad API, and its index is
 * the index of the button.
 */
export const GAMEPAD_BUTTONS: readonly string[] = [
  'FaceDown',
  'FaceRight',
  'FaceLeft',
  'FaceUp',
  'ShoulderLeft',
  'ShoulderRight',
  'TriggerLeft',
  'TriggerRight',
  'Select',
  'Start',
  'StickLeft',
  'StickRight',
  'DpadUp',
  'DpadDown',
  'DpadLeft',
  'DpadRight',
]

/**
 * The name of the boolean value that is `true` while the subsystem reads a gamepad.
 */
export const GAMEPAD_VALUE = 'gamepad'

/**
 * The step of a stick value.
 */
export const STICK_STEP = 0.125

/**
 * The dead zone of a stick with no `deadZone`.
 */
export const DEFAULT_DEAD_ZONE = 0.25

// A step changes only when the scaled value is more than this far from the last step.
const HYSTERESIS = 5 / 64

export interface GamepadButtonSources {
  readonly buttons: readonly string[]
}

export interface GamepadAxisSources {
  readonly negative?: readonly string[]
  readonly positive?: readonly string[]
  readonly stick?: 'LeftX' | 'LeftY' | 'RightX' | 'RightY'
  readonly deadZone?: number
}

export interface GamepadDirectionSources {
  readonly left?: readonly string[]
  readonly right?: readonly string[]
  readonly up?: readonly string[]
  readonly down?: readonly string[]
  readonly stick?: 'Left' | 'Right'
  readonly deadZone?: number
}

/**
 * One action of an input map. Each slot is a list of one key name or more. The member `gamepad` is optional.
 */
export type InputAction =
  | { readonly button: readonly string[]; readonly gamepad?: GamepadButtonSources }
  | {
      readonly axis: { readonly negative: readonly string[]; readonly positive: readonly string[] }
      readonly gamepad?: GamepadAxisSources
    }
  | {
      readonly direction: {
        readonly left: readonly string[]
        readonly right: readonly string[]
        readonly up: readonly string[]
        readonly down: readonly string[]
      }
      readonly gamepad?: GamepadDirectionSources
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

const PAD_SLOTS = {
  button: ['buttons'],
  axis: ['negative', 'positive'],
  direction: ['left', 'right', 'up', 'down'],
} as const

const STICKS = { axis: ['LeftX', 'LeftY', 'RightX', 'RightY'], direction: ['Left', 'Right'] } as const

// The axes (indexes of `GamepadSnapshot.axes`) that a stick name holds.
const STICK_AXES: Readonly<Record<string, readonly number[]>> = {
  LeftX: [0],
  LeftY: [1],
  RightX: [2],
  RightY: [3],
  Left: [0, 1],
  Right: [2, 3],
}

const hasGamepadSource = (actions: Readonly<Record<string, unknown>>): boolean =>
  Object.values(actions).some((action) => isObject(action) && Object.hasOwn(action, 'gamepad'))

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

interface PadUsed {
  readonly buttons: Set<string>
  readonly sticks: Set<string>
}

const buttonListProblems = (list: unknown, used: PadUsed, path: Path): InputMapProblem[] => {
  if (!Array.isArray(list) || list.length === 0) {
    return [problem('The list of buttons is empty.', ...path)]
  }
  return list.flatMap((name: unknown, index) => {
    if (typeof name !== 'string' || !GAMEPAD_BUTTONS.includes(name)) {
      const shown = typeof name === 'string' ? JSON.stringify(name) : String(name)
      return [problem(`The button ${shown} is not a valid button name.`, ...path, index)]
    }
    if (used.buttons.has(name)) {
      return [problem(`The button "${name}" is in more than one place.`, ...path, index)]
    }
    used.buttons.add(name)
    return []
  })
}

const stickProblems = (kind: 'axis' | 'direction', stick: unknown, used: PadUsed, path: Path): InputMapProblem[] => {
  const valid: readonly string[] = STICKS[kind]
  if (typeof stick !== 'string' || !valid.includes(stick)) {
    const shown = typeof stick === 'string' ? JSON.stringify(stick) : String(stick)
    return [problem(`The stick ${shown} is not valid. Use one of: ${valid.join(', ')}.`, ...path)]
  }
  const places = STICK_AXES[stick].map((index) => index.toString())
  if (places.some((place) => used.sticks.has(place))) {
    return [problem(`The stick ${stick} is in more than one place.`, ...path)]
  }
  places.forEach((place) => used.sticks.add(place))
  return []
}

const deadZoneProblems = (deadZone: unknown, path: Path): InputMapProblem[] => {
  if (typeof deadZone === 'number' && deadZone >= 0 && deadZone < 1) {
    return []
  }
  const shown = typeof deadZone === 'number' ? String(deadZone) : JSON.stringify(deadZone)
  return [problem(`The dead zone ${shown} is not from 0 to less than 1.`, ...path)]
}

const gamepadProblems = (
  name: string,
  kind: (typeof KINDS)[number],
  gamepad: unknown,
  used: PadUsed,
  path: Path,
): InputMapProblem[] => {
  if (!isObject(gamepad)) {
    return [problem(`The entry "gamepad" of the action "${name}" is not an object.`, ...path)]
  }
  const slots = PAD_SLOTS[kind].filter((slot) => Object.hasOwn(gamepad, slot))
  const hasStick = kind !== 'button' && Object.hasOwn(gamepad, 'stick')
  const hasDeadZone = kind !== 'button' && Object.hasOwn(gamepad, 'deadZone')
  const members: readonly string[] = kind === 'button' ? PAD_SLOTS.button : [...PAD_SLOTS[kind], 'stick', 'deadZone']
  return [
    ...Object.keys(gamepad)
      .filter((key) => !members.includes(key))
      .map((key) => problem(`The key "${key}" is not a valid member of gamepad sources.`, ...path, key)),
    ...(slots.length === 0 && !hasStick ?
      [problem(`The gamepad sources of the action "${name}" are empty.`, ...path)]
    : []),
    ...slots.flatMap((slot) => buttonListProblems(gamepad[slot], used, [...path, slot])),
    ...(hasStick ? stickProblems(kind, gamepad.stick, used, [...path, 'stick']) : []),
    ...(hasDeadZone ? deadZoneProblems(gamepad.deadZone, [...path, 'deadZone']) : []),
    ...(hasDeadZone && !hasStick ? [problem('A dead zone needs a stick.', ...path, 'deadZone')] : []),
  ]
}

const namesOfAction = (name: string, kind: (typeof KINDS)[number]): string[] =>
  kind === 'direction' ? [`${name}X`, `${name}Y`] : [name]

const isValueName = (name: string): boolean => isPropName(name) && name.length <= EVENT_VALUE_LIMITS.keyLength

const nameProblems = (name: string, kind: (typeof KINDS)[number], padded: boolean): InputMapProblem[] => {
  if (padded && name === GAMEPAD_VALUE) {
    return [problem(`The action name "${name}" is the name of the gamepad value.`, 'actions', name)]
  }
  if (!isValueName(name)) {
    return [problem(`The action name "${name}" is not a valid name of a value.`, 'actions', name)]
  }
  const long = namesOfAction(name, kind).find((value) => !isValueName(value))
  const limit = EVENT_VALUE_LIMITS.keyLength.toString()
  return long === undefined ?
      []
    : [problem(`The value name "${long}" has more than ${limit} characters.`, 'actions', name)]
}

const actionProblems = (
  name: string,
  action: unknown,
  used: Set<unknown>,
  pad: PadUsed,
  padded: boolean,
): InputMapProblem[] => {
  const path = ['actions', name]
  const subject = `The action "${name}"`
  const object = isObject(action) ? action : {}
  const unknown = unknownKeys(object, [...KINDS, 'gamepad'], subject, path)
  const kinds = KINDS.filter((candidate) => Object.hasOwn(object, candidate))
  if (kinds.length !== 1) {
    return [...unknown, problem(`${subject} needs one of "button", "axis", or "direction".`, ...path)]
  }
  const [kind] = kinds
  const found = [
    ...nameProblems(name, kind, padded),
    ...unknown,
    ...(Object.hasOwn(object, 'gamepad') ? gamepadProblems(name, kind, object.gamepad, pad, [...path, 'gamepad']) : []),
  ]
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
  const count =
    Object.entries(actions).flatMap(([name, action]) => {
      const kind = KINDS.find((candidate) => isObject(action) && Object.hasOwn(action, candidate))
      return kind === undefined ? [] : namesOfAction(name, kind)
    }).length + (hasGamepadSource(actions) ? 1 : 0)
  const limit = EVENT_VALUE_LIMITS.keys
  return count > limit ?
      [problem(`The input map gives ${count.toString()} values. The limit is ${limit.toString()}.`, 'actions')]
    : []
}

const repeatedNameProblems = (actions: Readonly<Record<string, unknown>>, padded: boolean): InputMapProblem[] => {
  const seen = new Set<string>()
  return Object.entries(actions).flatMap(([name, action]) => {
    const kinds = KINDS.filter((candidate) => isObject(action) && Object.hasOwn(action, candidate))
    if (kinds.length !== 1 || !isValueName(name) || (padded && name === GAMEPAD_VALUE)) {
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
  const pad: PadUsed = { buttons: new Set(), sticks: new Set() }
  const padded = isObject(actions) && hasGamepadSource(actions)
  return [
    ...unknownKeys(value, ['componentType', 'event', 'actions'], 'The input map', []),
    ...(typeof componentType === 'string' && componentType !== '' ?
      []
    : [problem('The input map has no component type ID.', 'componentType')]),
    ...eventProblems(event),
    ...(isObject(actions) ?
      [
        ...(Object.keys(actions).length === 0 ? [problem('The input map has no action.', 'actions')] : []),
        ...Object.entries(actions).flatMap(([name, action]) => actionProblems(name, action, used, pad, padded)),
        ...repeatedNameProblems(actions, padded),
        ...countProblems(actions),
      ]
    : [problem('The input map has no object of actions.', 'actions')]),
  ]
}

/**
 * `true` when an action of the map has a gamepad source.
 */
export const usesGamepad = (map: InputMap): boolean => hasGamepadSource(map.actions)

/**
 * The names of the values of a correct map: the order of the actions, and `X` before `Y`. A map with a gamepad source
 * ends with `gamepad`.
 */
export const valueNames = (map: InputMap): string[] => [
  ...Object.entries(map.actions).flatMap(([name, action]) =>
    namesOfAction(name, 'direction' in action ? 'direction' : 'button'),
  ),
  ...(usesGamepad(map) ? [GAMEPAD_VALUE] : []),
]

/**
 * The state of a gamepad that follows the standard mapping.
 */
export interface GamepadSnapshot {
  /**
   * `pressed` of the buttons 0 to 15 of the standard mapping.
   */
  readonly buttons: readonly boolean[]
  /**
   * LeftX, LeftY, RightX, RightY.
   */
  readonly axes: readonly number[]
}

/**
 * What the player holds.
 */
export interface InputState {
  /**
   * Key names (`KeyboardEvent.code`).
   */
  readonly keys: ReadonlySet<string>
  /**
   * No value: the subsystem reads no gamepad.
   */
  readonly gamepad?: GamepadSnapshot
}

/**
 * The last step of each stick, by action: a number for an axis, a pair for a direction.
 */
export type StickSteps = Readonly<Record<string, number | readonly [number, number]>>

// Nearest step of the scaled value, with no -0.
const nearestStep = (scaled: number): number =>
  Math.min(1, Math.round(Math.abs(scaled) / STICK_STEP) * STICK_STEP) * Math.sign(scaled) + 0

const nextStep = (scaled: number, last: number): number =>
  Math.abs(scaled - last) > HYSTERESIS ? nearestStep(scaled) : last

/**
 * D3 for one axis value: dead zone, rescale, steps of `STICK_STEP`, and hysteresis. `last`: the last step of this stick.
 */
export const axisValue = (value: number, deadZone: number, last: number): number => {
  const magnitude = Math.abs(value)
  const scaled = magnitude <= deadZone ? 0 : Math.sign(value) * Math.min(1, (magnitude - deadZone) / (1 - deadZone))
  return nextStep(scaled, last)
}

/**
 * D3 for a stick of a direction: the dead zone and the rescale use the length of the vector. `last`: the last step of
 * this stick.
 */
export const stickValue = (
  x: number,
  y: number,
  deadZone: number,
  last: readonly [number, number],
): readonly [number, number] => {
  const length = Math.hypot(x, y)
  const factor = length <= deadZone ? 0 : Math.min(1, (length - deadZone) / (1 - deadZone)) / length
  return [nextStep(x * factor, last[0]), nextStep(y * factor, last[1])]
}

const stickAxes = (gamepad: GamepadSnapshot, stick: string): number[] =>
  (STICK_AXES[stick] ?? []).map((index) => gamepad.axes[index] ?? 0)

/**
 * D3 for each stick of the map. No gamepad gives `{}`. `last`: the steps of the last frame.
 */
export const stickSteps = (map: InputMap, gamepad: GamepadSnapshot | undefined, last: StickSteps): StickSteps => {
  if (gamepad === undefined) {
    return {}
  }
  const steps: Record<string, number | readonly [number, number]> = {}
  for (const [name, action] of Object.entries(map.actions)) {
    const sources = action.gamepad
    if (sources === undefined || !('stick' in sources) || sources.stick === undefined) {
      continue
    }
    const deadZone = 'deadZone' in sources ? (sources.deadZone ?? DEFAULT_DEAD_ZONE) : DEFAULT_DEAD_ZONE
    const before = last[name]
    const axes = stickAxes(gamepad, sources.stick)
    if ('direction' in action) {
      steps[name] = stickValue(
        axes[0],
        axes[1],
        deadZone,
        Array.isArray(before) ? (before as [number, number]) : [0, 0],
      )
    } else {
      steps[name] = axisValue(axes[0], deadZone, typeof before === 'number' ? before : 0)
    }
  }
  return steps
}

const pressed = (state: InputState, names: readonly string[] | undefined): boolean =>
  names?.some((name) => state.gamepad?.buttons[GAMEPAD_BUTTONS.indexOf(name)] === true) === true

const entriesOfAction = (
  name: string,
  action: InputAction,
  state: InputState,
  sticks: StickSteps,
): [string, EventValue][] => {
  const { keys } = state
  const held = (list: readonly string[]): boolean => list.some((key) => keys.has(key))
  const stick = sticks[name]
  if ('button' in action) {
    return [[name, held(action.button) || pressed(state, action.gamepad?.buttons)]]
  }
  if ('axis' in action) {
    const pad = action.gamepad
    const fromKeys = Number(held(action.axis.positive)) - Number(held(action.axis.negative))
    const fromButtons = Number(pressed(state, pad?.positive)) - Number(pressed(state, pad?.negative))
    return [
      [
        name,
        fromKeys !== 0 ? fromKeys
        : fromButtons !== 0 ? fromButtons
        : typeof stick === 'number' ? stick
        : 0,
      ],
    ]
  }
  const { left, right, up, down } = action.direction
  const pad = action.gamepad
  // The y axis points down, as on the screen.
  const vector = (
    isHeld: (list: readonly string[] | undefined) => boolean,
    sides: Pick<GamepadDirectionSources, 'left' | 'right' | 'up' | 'down'>,
  ) => {
    const x = Number(isHeld(sides.right)) - Number(isHeld(sides.left))
    const y = Number(isHeld(sides.down)) - Number(isHeld(sides.up))
    const scale = x !== 0 && y !== 0 ? Math.SQRT1_2 : 1
    return [x * scale, y * scale] as const
  }
  const fromKeys = vector((list) => list !== undefined && held(list), { left, right, up, down })
  const fromButtons = vector((list) => pressed(state, list), pad ?? {})
  const fromStick = Array.isArray(stick) ? (stick as readonly [number, number]) : ([0, 0] as const)
  const [x, y] = [fromKeys, fromButtons, fromStick].find((source) => source[0] !== 0 || source[1] !== 0) ?? [0, 0]
  return [
    [`${name}X`, x + 0],
    [`${name}Y`, y + 0],
  ]
}

/**
 * All the values of a correct map for a state, in the order of `valueNames`. A diagonal of keys or buttons has the
 * length 1. `sticks`: the result of `stickSteps` of the last frame.
 *
 * ```ts
 * actionValues(map, { keys: new Set(['ArrowRight']) }) // { moveX: 1, moveY: 0, sword: false }
 * ```
 */
export const actionValues = (map: InputMap, state: InputState, sticks: StickSteps = {}): EventValues => ({
  ...Object.fromEntries(
    Object.entries(map.actions).flatMap(([name, action]) => entriesOfAction(name, action, state, sticks)),
  ),
  ...(usesGamepad(map) ? { [GAMEPAD_VALUE]: state.gamepad !== undefined } : {}),
})

/**
 * The values with no held key and no gamepad.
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
