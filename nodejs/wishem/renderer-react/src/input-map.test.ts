import { describe, expect, it } from 'vitest'
import {
  actionValues,
  axisValue,
  collectInputMaps,
  DEFAULT_DEAD_ZONE,
  GAMEPAD_BUTTONS,
  GAMEPAD_VALUE,
  INPUT_MAP_SUFFIX,
  inputMapProblems,
  KEY_NAMES,
  releasedValues,
  STICK_STEP,
  stickSteps,
  stickValue,
  usesGamepad,
  valueNames,
  type GamepadSnapshot,
  type InputAction,
  type InputMap,
  type StickSteps,
} from './input-map.js'

const TYPE = 'ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14'
const OTHER_TYPE = 'ct_00000000-0000-4000-8000-000000000001'

const move: InputAction = {
  direction: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] },
}
const turn: InputAction = { axis: { negative: ['KeyQ'], positive: ['KeyE'] } }
const sword: InputAction = { button: ['Space', 'KeyJ'] }

const mapOf = (actions: Record<string, InputAction>): InputMap => ({
  componentType: TYPE,
  event: 'player-input',
  actions,
})

const runner = mapOf({ move, sword: { button: ['Space'] } })

const withActions = (actions: unknown) => ({ ...runner, actions })

const held = (map: InputMap, ...keys: string[]) => actionValues(map, { keys: new Set(keys) })

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

const range = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index.toString()}`)

const buttons = (count: number) =>
  Object.fromEntries(letters.slice(0, count).map((letter) => [`a${letter}`, { button: [`Key${letter}`] }]))

describe('the names of an input map', () => {
  it('ends the file name with .input.json', () => {
    expect(INPUT_MAP_SUFFIX).toBe('.input.json')
  })

  it('holds exactly the valid key names', () => {
    const expected = [
      ...letters.map((letter) => `Key${letter}`),
      ...range('Digit', 10),
      ...range('Numpad', 10),
      ...'ArrowUp ArrowDown ArrowLeft ArrowRight Space Enter NumpadEnter Backspace'.split(' '),
      ...'ShiftLeft ShiftRight ControlLeft ControlRight AltLeft AltRight Minus Equal'.split(' '),
      ...'BracketLeft BracketRight Backslash Semicolon Quote Backquote Comma Period Slash'.split(' '),
      ...'NumpadAdd NumpadSubtract NumpadMultiply NumpadDivide NumpadDecimal'.split(' '),
    ]
    expect([...KEY_NAMES].sort()).toEqual(expected.sort())
  })
})

describe('inputMapProblems', () => {
  it('finds no problem in a correct input map, with the values moveX, moveY, and sword', () => {
    expect(inputMapProblems(runner)).toEqual([])
    expect(valueNames(runner)).toEqual(['moveX', 'moveY', 'sword'])
  })

  it.each([null, 3, 'text', []])('refuses %j, which is not an object', (value) => {
    expect(inputMapProblems(value)).toEqual([{ message: 'The input map is not an object.', path: [] }])
  })

  it.each([undefined, '', 5])('refuses the component type %j', (componentType) => {
    expect(inputMapProblems({ ...runner, componentType })).toEqual([
      { message: 'The input map has no component type ID.', path: ['componentType'] },
    ])
  })

  it.each(['playerInput', 'start', ''])('refuses the event name "%s"', (event) => {
    expect(inputMapProblems({ ...runner, event })).toEqual([
      { message: `The event name "${event}" is not a custom name.`, path: ['event'] },
    ])
  })

  it.each([undefined, 5])('refuses the event %j, which is not a text', (event) => {
    expect(inputMapProblems({ ...runner, event })).toEqual([
      { message: 'The input map has no event name.', path: ['event'] },
    ])
  })

  it.each([undefined, [], 'move'])('refuses the actions %j', (actions) => {
    expect(inputMapProblems(withActions(actions))).toEqual([
      { message: 'The input map has no object of actions.', path: ['actions'] },
    ])
  })

  it('refuses an unknown key at the top level', () => {
    expect(inputMapProblems({ ...runner, evnet: 'x' })).toEqual([
      { message: 'The input map has the unknown key "evnet".', path: ['evnet'] },
    ])
  })

  it('refuses an unknown key in an action', () => {
    expect(inputMapProblems(withActions({ sword: { button: ['Space'], buton: ['KeyJ'] } }))).toEqual([
      { message: 'The action "sword" has the unknown key "buton".', path: ['actions', 'sword', 'buton'] },
    ])
  })

  it('refuses an unknown key in an axis', () => {
    const axis = { negative: ['KeyQ'], positive: ['KeyE'], neutral: ['KeyR'] }
    expect(inputMapProblems(withActions({ turn: { axis } }))).toEqual([
      { message: 'The action "turn" has the unknown key "neutral".', path: ['actions', 'turn', 'axis', 'neutral'] },
    ])
  })

  it.each([{}, { buton: ['Space'] }, { button: ['Space'], axis: {} }, 'Space'])(
    'refuses the action %j, which does not have one kind',
    (action) => {
      expect(inputMapProblems(withActions({ sword: action }))).toContainEqual({
        message: 'The action "sword" needs one of "button", "axis", or "direction".',
        path: ['actions', 'sword'],
      })
    },
  )

  it.each(['axis', 'direction'])('refuses a %s that is not an object', (kind) => {
    expect(inputMapProblems(withActions({ turn: { [kind]: ['KeyQ'] } }))).toEqual([
      { message: `The entry "${kind}" of the action "turn" is not an object.`, path: ['actions', 'turn', kind] },
    ])
  })

  it.each([[[]], ['Space'], [null]])('refuses the key list %j of a button', (button) => {
    expect(inputMapProblems(withActions({ sword: { button } }))).toEqual([
      { message: 'The action "sword" needs a list of one key or more.', path: ['actions', 'sword', 'button'] },
    ])
  })

  it('refuses an empty and a missing key list of a direction', () => {
    const direction = { left: [], right: ['ArrowRight'], up: ['ArrowUp'] }
    const message = 'The action "move" needs a list of one key or more.'
    expect(inputMapProblems(withActions({ move: { direction } }))).toEqual([
      { message, path: ['actions', 'move', 'direction', 'left'] },
      { message, path: ['actions', 'move', 'direction', 'down'] },
    ])
  })

  it.each(['Tab', 'w', 'Escape', 'F1', 'MetaLeft'])('refuses the key %s with its path', (key) => {
    expect(inputMapProblems(withActions({ sword: { button: ['Space', key] } }))).toEqual([
      { message: `The key "${key}" is not a valid key name.`, path: ['actions', 'sword', 'button', 1] },
    ])
  })

  it('refuses a key that is not a text', () => {
    expect(inputMapProblems(withActions({ sword: { button: [32] } }))).toEqual([
      { message: 'The key 32 is not a valid key name.', path: ['actions', 'sword', 'button', 0] },
    ])
  })

  it('refuses a key of two actions at its second place', () => {
    expect(inputMapProblems(mapOf({ jump: { button: ['Space'] }, sword: { button: ['Space'] } }))).toEqual([
      { message: 'The key "Space" is in more than one place.', path: ['actions', 'sword', 'button', 0] },
    ])
  })

  it('refuses a key that is two times in one action', () => {
    expect(inputMapProblems(mapOf({ turn: { axis: { negative: ['KeyQ'], positive: ['KeyQ'] } } }))).toEqual([
      { message: 'The key "KeyQ" is in more than one place.', path: ['actions', 'turn', 'axis', 'positive', 0] },
    ])
  })

  it.each(['move-left', '2nd', '', 'a'.repeat(33)])('refuses the action name "%s"', (name) => {
    expect(inputMapProblems(withActions({ [name]: { button: ['Space'] } }))).toEqual([
      { message: `The action name "${name}" is not a valid name of a value.`, path: ['actions', name] },
    ])
  })

  it('gives the problem of the action name and the problem of a key', () => {
    expect(inputMapProblems(withActions({ 'move-left': { button: ['Tab'] } }))).toEqual([
      { message: 'The action name "move-left" is not a valid name of a value.', path: ['actions', 'move-left'] },
      { message: 'The key "Tab" is not a valid key name.', path: ['actions', 'move-left', 'button', 0] },
    ])
  })

  it('accepts a button name of 32 characters', () => {
    expect(inputMapProblems(mapOf({ ['a'.repeat(32)]: sword }))).toEqual([])
  })

  it('refuses a direction name of 32 characters, because its value name is too long', () => {
    const name = 'a'.repeat(32)
    expect(inputMapProblems(mapOf({ [name]: move }))).toEqual([
      { message: `The value name "${name}X" has more than 32 characters.`, path: ['actions', name] },
    ])
  })

  it('refuses an object of actions with no action', () => {
    expect(inputMapProblems(withActions({}))).toEqual([{ message: 'The input map has no action.', path: ['actions'] }])
  })

  const keyed = (name: string): Record<string, InputAction> => ({ [name]: { button: ['KeyB'] } })
  const turned = (name: string): Record<string, InputAction> => ({ [name]: turn })

  it.each([
    ['a button, then a direction', { ...keyed('moveX'), move }, 'moveX', 'move'],
    ['a button, then a direction, at Y', { ...keyed('moveY'), move }, 'moveY', 'move'],
    ['a direction, then a button', { move, ...keyed('moveX') }, 'moveX', 'moveX'],
    ['an axis, then a direction', { ...turned('moveX'), move }, 'moveX', 'move'],
    ['a direction, then an axis', { move, ...turned('moveY') }, 'moveY', 'moveY'],
  ])('refuses a value name of two actions: %s', (_, actions, value, later) => {
    expect(inputMapProblems(withActions(actions))).toEqual([
      { message: `The value name "${value}" is in more than one action.`, path: ['actions', later] },
    ])
  })

  it('accepts 16 values', () => {
    expect(inputMapProblems(mapOf(buttons(16)))).toEqual([])
  })

  it('refuses 17 values', () => {
    expect(inputMapProblems(mapOf(buttons(17)))).toEqual([
      { message: 'The input map gives 17 values. The limit is 16.', path: ['actions'] },
    ])
  })

  it('refuses 9 direction actions, which give 18 values', () => {
    const keys = [...KEY_NAMES]
    const actions = Object.fromEntries(
      range('move', 9).map((name, index) => {
        const [left, right, up, down] = keys.slice(index * 4, index * 4 + 4).map((key) => [key])
        return [name, { direction: { left, right, up, down } }]
      }),
    )
    expect(inputMapProblems(withActions(actions))).toEqual([
      { message: 'The input map gives 18 values. The limit is 16.', path: ['actions'] },
    ])
  })
})

describe('valueNames', () => {
  it('follows the order of the actions, with X before Y', () => {
    expect(valueNames(mapOf({ sword, move, turn }))).toEqual(['sword', 'moveX', 'moveY', 'turn'])
  })
})

describe('actionValues', () => {
  const map = mapOf({ move, turn, sword })

  it('gives the values in the order of the value names', () => {
    expect(Object.keys(held(map))).toEqual(valueNames(map))
  })

  it('gives true for a held key of a button, and false with no held key', () => {
    expect(held(map, 'KeyJ').sword).toBe(true)
    expect(held(map, 'Space').sword).toBe(true)
    expect(held(map).sword).toBe(false)
  })

  it('gives -1, 1, or 0 for an axis, and 0 for both keys', () => {
    expect(held(map, 'KeyQ').turn).toBe(-1)
    expect(held(map, 'KeyE').turn).toBe(1)
    expect(held(map, 'KeyQ', 'KeyE').turn).toBe(0)
    expect(held(map).turn).toBe(0)
  })

  it('gives each side of a direction, with the y axis down', () => {
    expect(held(map, 'ArrowLeft')).toMatchObject({ moveX: -1, moveY: 0 })
    expect(held(map, 'ArrowRight')).toMatchObject({ moveX: 1, moveY: 0 })
    expect(held(map, 'ArrowUp')).toMatchObject({ moveX: 0, moveY: -1 })
    expect(held(map, 'ArrowDown')).toMatchObject({ moveX: 0, moveY: 1 })
  })

  it('gives 0 for left and right together, and for up and down together', () => {
    expect(held(map, 'ArrowLeft', 'ArrowRight')).toMatchObject({ moveX: 0, moveY: 0 })
    expect(held(map, 'ArrowUp', 'ArrowDown')).toMatchObject({ moveX: 0, moveY: 0 })
  })

  it('gives a diagonal with the length 1', () => {
    expect(held(map, 'ArrowUp', 'ArrowRight')).toMatchObject({ moveX: Math.SQRT1_2, moveY: -Math.SQRT1_2 })
    expect(held(map, 'ArrowDown', 'ArrowLeft')).toMatchObject({ moveX: -Math.SQRT1_2, moveY: Math.SQRT1_2 })
  })
})

describe('releasedValues', () => {
  it('gives false for a button, and 0 for an axis and a direction', () => {
    expect(releasedValues(mapOf({ move, turn, sword }))).toStrictEqual({ moveX: 0, moveY: 0, turn: 0, sword: false })
  })
})

describe('collectInputMaps', () => {
  const other: InputMap = { ...runner, componentType: OTHER_TYPE }
  const second = {
    name: 'B',
    problem: { message: `The component type ${TYPE} already has the input map A.`, path: ['componentType'] },
  }

  it('takes a JSON text and a parsed value, by path or file name, in the order of the names', () => {
    const files = { './views/Runner.input.json': runner, 'Other.input.json': JSON.stringify(other) }
    expect(collectInputMaps(files)).toEqual({
      maps: [
        { name: 'Other', map: other },
        { name: 'Runner', map: runner },
      ],
      problems: [],
    })
  })

  it('keeps only the files that end with .input.json', () => {
    expect(collectInputMaps({ 'views/Runner.view.json': '{', 'views/Runner.tsx': 'x' })).toEqual({
      maps: [],
      problems: [],
    })
  })

  it('gives the problem of a text that is not JSON', () => {
    expect(collectInputMaps({ 'views/Runner.input.json': '{' })).toEqual({
      maps: [],
      problems: [{ name: 'Runner', problem: { message: 'The file is not JSON.', path: [] } }],
    })
  })

  it('refuses a file name that is not a code name', () => {
    expect(collectInputMaps({ 'views/my-map.input.json': runner })).toEqual({
      maps: [],
      problems: [{ name: 'my-map', problem: { message: 'The name "my-map" is not a valid name.', path: [] } }],
    })
  })

  it('keeps the correct maps next to a map with a problem', () => {
    const wrong = { ...other, actions: { sword: { button: ['Tab'] } } }
    expect(collectInputMaps({ 'A.input.json': wrong, 'B.input.json': runner })).toEqual({
      maps: [{ name: 'B', map: runner }],
      problems: [
        {
          name: 'A',
          problem: { message: 'The key "Tab" is not a valid key name.', path: ['actions', 'sword', 'button', 0] },
        },
      ],
    })
  })

  it('gives the problem to the second map of a component type in the order of the names', () => {
    expect(collectInputMaps({ 'B.input.json': runner, 'A.input.json': runner })).toEqual({
      maps: [{ name: 'A', map: runner }],
      problems: [second],
    })
  })

  it('gives no component type to a file with a name that is not valid', () => {
    expect(collectInputMaps({ 'Old-Runner.input.json': runner, 'Runner.input.json': runner })).toEqual({
      maps: [{ name: 'Runner', map: runner }],
      problems: [{ name: 'Old-Runner', problem: { message: 'The name "Old-Runner" is not a valid name.', path: [] } }],
    })
  })

  it('counts a first map that has a problem', () => {
    const table = collectInputMaps({ 'A.input.json': { ...runner, event: 'start' }, 'B.input.json': runner })
    expect(table.maps).toEqual([])
    expect(table.problems).toContainEqual(second)
  })
})

const pad = (pressed: string[] = [], axes: number[] = [0, 0, 0, 0]): GamepadSnapshot => ({
  buttons: GAMEPAD_BUTTONS.map((name) => pressed.includes(name)),
  axes,
})

const padMove: InputAction = {
  direction: move.direction,
  gamepad: {
    left: ['DpadLeft'],
    right: ['DpadRight'],
    up: ['DpadUp'],
    down: ['DpadDown'],
    stick: 'Left',
    deadZone: 0.25,
  },
}

const padSword: InputAction = { button: ['Space'], gamepad: { buttons: ['FaceDown', 'FaceLeft'] } }
const padTurn: InputAction = {
  axis: turn.axis,
  gamepad: { negative: ['ShoulderLeft'], positive: ['ShoulderRight'], stick: 'RightX' },
}

const padMap = mapOf({ move: padMove, sword: padSword })

const withPad = (gamepad: unknown, base: InputAction = move) =>
  withActions({ move: { ...base, gamepad }, sword: { button: ['Space'] } })

const messages = (value: unknown) => inputMapProblems(value)

describe('the constants of the gamepad', () => {
  it('lists the 16 button names of the standard mapping in the order of the indexes', () => {
    expect(GAMEPAD_BUTTONS).toEqual([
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
    ])
  })

  it('fixes the names and numbers', () => {
    expect(GAMEPAD_VALUE).toBe('gamepad')
    expect(STICK_STEP).toBe(0.125)
    expect(DEFAULT_DEAD_ZONE).toBe(0.25)
  })
})

describe('inputMapProblems of the gamepad sources', () => {
  it('accepts the gamepad sources of a direction and a button, and gives the value gamepad', () => {
    expect(inputMapProblems(padMap)).toEqual([])
    expect(valueNames(padMap)).toEqual(['moveX', 'moveY', 'sword', 'gamepad'])
  })

  it('accepts the gamepad sources of an axis', () => {
    expect(inputMapProblems(mapOf({ turn: padTurn }))).toEqual([])
  })

  it('gives the names of a map of the keys with no gamepad source as before', () => {
    expect(valueNames(runner)).toEqual(['moveX', 'moveY', 'sword'])
    expect(usesGamepad(runner)).toBe(false)
    expect(usesGamepad(padMap)).toBe(true)
  })

  it('refuses a button name that is not valid, with the path of the name', () => {
    expect(messages(withPad({ left: ['A'] }))).toEqual([
      { message: 'The button "A" is not a valid button name.', path: ['actions', 'move', 'gamepad', 'left', 0] },
    ])
    expect(messages(withActions({ sword: { button: ['Space'], gamepad: { buttons: ['FaceDown', 5] } } }))).toEqual([
      { message: 'The button 5 is not a valid button name.', path: ['actions', 'sword', 'gamepad', 'buttons', 1] },
    ])
  })

  it('refuses a stick that is not valid for a direction', () => {
    expect(messages(withPad({ stick: 'LeftX' }))).toEqual([
      {
        message: 'The stick "LeftX" is not valid. Use one of: Left, Right.',
        path: ['actions', 'move', 'gamepad', 'stick'],
      },
    ])
  })

  it('refuses a stick that is not valid for an axis', () => {
    expect(messages(withPad({ stick: 'Left' }, turn))).toEqual([
      {
        message: 'The stick "Left" is not valid. Use one of: LeftX, LeftY, RightX, RightY.',
        path: ['actions', 'move', 'gamepad', 'stick'],
      },
    ])
  })

  it.each([1, -0.1, 2, 'x', null, Number.NaN])('refuses the dead zone %j', (deadZone) => {
    const shown = typeof deadZone === 'number' ? String(deadZone) : JSON.stringify(deadZone)
    expect(messages(withPad({ stick: 'Left', deadZone }))).toEqual([
      {
        message: `The dead zone ${shown} is not from 0 to less than 1.`,
        path: ['actions', 'move', 'gamepad', 'deadZone'],
      },
    ])
  })

  it('accepts the dead zones 0 and 0.99', () => {
    expect(messages(withPad({ stick: 'Left', deadZone: 0 }))).toEqual([])
    expect(messages(withPad({ stick: 'Left', deadZone: 0.99 }))).toEqual([])
  })

  it('refuses a dead zone with no stick', () => {
    expect(messages(withPad({ left: ['DpadLeft'], deadZone: 0.3 }))).toEqual([
      { message: 'A dead zone needs a stick.', path: ['actions', 'move', 'gamepad', 'deadZone'] },
    ])
  })

  it('refuses gamepad sources that are empty', () => {
    expect(messages(withPad({}))).toEqual([
      { message: 'The gamepad sources of the action "move" are empty.', path: ['actions', 'move', 'gamepad'] },
    ])
    expect(messages(withActions({ sword: { button: ['Space'], gamepad: {} } }))).toEqual([
      { message: 'The gamepad sources of the action "sword" are empty.', path: ['actions', 'sword', 'gamepad'] },
    ])
  })

  it('refuses a gamepad entry that is not an object', () => {
    expect(messages(withPad('Left'))).toEqual([
      { message: 'The entry "gamepad" of the action "move" is not an object.', path: ['actions', 'move', 'gamepad'] },
    ])
  })

  it('refuses a member that is not valid, with the path of the member', () => {
    expect(messages(withPad({ left: ['DpadLeft'], buttons: ['FaceDown'] }))).toEqual([
      {
        message: 'The key "buttons" is not a valid member of gamepad sources.',
        path: ['actions', 'move', 'gamepad', 'buttons'],
      },
    ])
    expect(
      messages(withActions({ sword: { button: ['Space'], gamepad: { buttons: ['FaceDown'], stick: 'Left' } } })),
    ).toEqual([
      {
        message: 'The key "stick" is not a valid member of gamepad sources.',
        path: ['actions', 'sword', 'gamepad', 'stick'],
      },
    ])
  })

  it('refuses an empty list of buttons, and a list that is not a list', () => {
    expect(messages(withPad({ left: [] }))).toEqual([
      { message: 'The list of buttons is empty.', path: ['actions', 'move', 'gamepad', 'left'] },
    ])
    expect(messages(withActions({ sword: { button: ['Space'], gamepad: { buttons: [] } } }))).toEqual([
      { message: 'The list of buttons is empty.', path: ['actions', 'sword', 'gamepad', 'buttons'] },
    ])
    expect(messages(withPad({ left: 'DpadLeft' }))).toEqual([
      { message: 'The list of buttons is empty.', path: ['actions', 'move', 'gamepad', 'left'] },
    ])
  })

  it('refuses a button in two places', () => {
    expect(
      messages(
        withActions({
          jump: { button: ['KeyW'], gamepad: { buttons: ['FaceDown'] } },
          sword: { button: ['Space'], gamepad: { buttons: ['FaceLeft', 'FaceDown'] } },
        }),
      ),
    ).toEqual([
      {
        message: 'The button "FaceDown" is in more than one place.',
        path: ['actions', 'sword', 'gamepad', 'buttons', 1],
      },
    ])
  })

  it('refuses a stick in two places, and Left holds LeftX and LeftY', () => {
    const two = withActions({
      move: { ...move, gamepad: { stick: 'Left' } },
      turn: { ...turn, gamepad: { stick: 'LeftY' } },
    })
    expect(messages(two)).toEqual([
      { message: 'The stick LeftY is in more than one place.', path: ['actions', 'turn', 'gamepad', 'stick'] },
    ])
    expect(
      messages(
        withActions({
          a: { ...turn, gamepad: { stick: 'RightX' } },
          b: { axis: { negative: ['KeyA'], positive: ['KeyD'] }, gamepad: { stick: 'RightY' } },
        }),
      ),
    ).toEqual([])
  })

  it('gives one problem for the action name gamepad, only when the map has a gamepad source', () => {
    expect(messages(withActions({ gamepad: { button: ['Space'] }, move: padMove }))).toEqual([
      {
        message: 'The action name "gamepad" is the name of the gamepad value.',
        path: ['actions', 'gamepad'],
      },
    ])
    expect(messages(withActions({ gamepad: { button: ['Space'] } }))).toEqual([])
  })

  it('counts the value gamepad in the limit of 16', () => {
    const sixteen = buttons(16)
    expect(messages(withActions(sixteen))).toEqual([])
    expect(
      messages(withActions({ ...buttons(14), aP: { button: ['KeyP'], gamepad: { buttons: ['FaceUp'] } } })),
    ).toEqual([])
    expect(
      messages(withActions({ ...sixteen, aP: { button: ['KeyP'], gamepad: { buttons: ['FaceUp'] } } })).map(
        (item) => item.message,
      ),
    ).toEqual(['The input map gives 17 values. The limit is 16.'])
    const sixteenPlusPad = {
      ...buttons(14),
      aP: { button: ['KeyP'], gamepad: { buttons: ['FaceUp'] } },
      aQ: { button: ['KeyQ'] },
    }
    expect(messages(withActions(sixteenPlusPad)).map((item) => item.message)).toEqual([
      'The input map gives 17 values. The limit is 16.',
    ])
  })
})

describe('axisValue', () => {
  it.each([
    [0.2, 0.25, 0],
    [-0.2, 0.25, 0],
    [0.25, 0.25, 0],
    [0.6, 0.25, 0.5],
    [-0.6, 0.25, -0.5],
    [1, 0.25, 1],
    [-1, 0.25, -1],
    [0.2, 0, 0.25],
    [0.6, 0, 0.625],
  ])('gives the value %s with the dead zone %s as %s', (value, deadZone, expected) => {
    expect(axisValue(value, deadZone, 0)).toBe(expected)
  })

  it('gives each step once for a slow move from 0 to 1', () => {
    let last = 0
    const given: number[] = []
    for (let index = 1; index <= 100; index++) {
      const next = axisValue(index / 100, 0, last)
      if (next !== last) {
        given.push(next)
      }
      last = next
    }
    expect(given).toEqual([0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1])
  })

  it('gives no change for a shake of 0.01 around 0.5625', () => {
    expect(axisValue(0.5525, 0, 0.5)).toBe(0.5)
    expect(axisValue(0.5725, 0, 0.5)).toBe(0.5)
    expect(axisValue(0.5525, 0, 0.625)).toBe(0.625)
    expect(axisValue(0.5725, 0, 0.625)).toBe(0.625)
  })

  it('goes to 0 in the dead zone from each last step', () => {
    expect(axisValue(0.1, 0.25, 0.125)).toBe(0)
    expect(axisValue(0.1, 0.25, -1)).toBe(0)
  })
})

describe('stickValue', () => {
  const at = (x: number, y: number, deadZone = 0.25, last: readonly [number, number] = [0, 0]) =>
    stickValue(x, y, deadZone, last)

  it('gives 0 inside the dead zone and the radial length', () => {
    expect(at(0.2, 0)).toEqual([0, 0])
    expect(at(0.15, 0.15)).toEqual([0, 0])
  })

  it('gives 0.5 at 0.6, 1 at 1, and -1 at -1', () => {
    expect(at(0.6, 0)).toEqual([0.5, 0])
    expect(at(1, 0)).toEqual([1, 0])
    expect(at(-1, 0)).toEqual([-1, 0])
    expect(at(0, -1)).toEqual([0, -1])
  })

  it('gives 0.75 for each part of a full diagonal', () => {
    expect(at(1, 1)).toEqual([0.75, 0.75])
    expect(at(-1, 1)).toEqual([-0.75, 0.75])
  })

  it('works with the dead zone 0 and the default', () => {
    expect(at(0.6, 0, 0)).toEqual([0.625, 0])
    expect(at(0.6, 0, DEFAULT_DEAD_ZONE)).toEqual([0.5, 0])
  })

  it('keeps the last step for a change that is not more than 5/64', () => {
    expect(at(0.5725, 0, 0, [0.5, 0])).toEqual([0.5, 0])
    expect(at(0.5725, 0, 0, [0.625, 0])).toEqual([0.625, 0])
    expect(at(0.9, 0, 0, [0.5, 0])).toEqual([0.875, 0])
  })
})

describe('stickSteps', () => {
  const full = mapOf({ move: padMove, turn: padTurn, sword: padSword })

  it('gives {} with no gamepad', () => {
    expect(stickSteps(full, undefined, { move: [1, 0] })).toEqual({})
  })

  it('gives a pair for a direction and a number for an axis, and none for a button', () => {
    expect(stickSteps(full, pad([], [1, 0, 0.6, 0]), {})).toEqual({ move: [1, 0], turn: 0.5 })
  })

  it('gives {} for a map with no stick', () => {
    expect(stickSteps(runner, pad(), {})).toEqual({})
  })

  it('uses the last steps for the hysteresis', () => {
    const last: StickSteps = { move: [0.5, 0], turn: 0.625 }
    expect(stickSteps(full, pad([], [0.5725 * 0.75 + 0.25, 0, 0.5725 * 0.75 + 0.25, 0]), last)).toEqual({
      move: [0.5, 0],
      turn: 0.625,
    })
  })

  it('reads the right stick for the direction Right, and the axes that are missing as 0', () => {
    const right = mapOf({ look: { direction: move.direction, gamepad: { stick: 'Right' } } })
    expect(stickSteps(right, { buttons: [], axes: [0, 0, 1] }, {})).toEqual({ look: [1, 0] })
  })
})

describe('actionValues with a gamepad', () => {
  const map = mapOf({ move: padMove, turn: padTurn, sword: padSword })
  const values = (keys: string[], gamepad?: GamepadSnapshot, sticks?: StickSteps) =>
    actionValues(map, { keys: new Set(keys), gamepad }, sticks)

  it('gives the value gamepad last, true with a snapshot and false with none', () => {
    expect(Object.keys(values([]))).toEqual(['moveX', 'moveY', 'turn', 'sword', 'gamepad'])
    expect(values([]).gamepad).toBe(false)
    expect(values([], pad()).gamepad).toBe(true)
    expect(releasedValues(map)).toStrictEqual({ moveX: 0, moveY: 0, turn: 0, sword: false, gamepad: false })
    expect(releasedValues(runner)).not.toHaveProperty('gamepad')
  })

  it('gives a button with two gamepad buttons', () => {
    expect(values([], pad(['FaceLeft'])).sword).toBe(true)
    expect(values([], pad(['FaceDown'])).sword).toBe(true)
    expect(values(['Space'], pad()).sword).toBe(true)
    expect(values([], pad(['FaceUp'])).sword).toBe(false)
  })

  it('gives an axis from the buttons, and the keys win over the buttons', () => {
    expect(values([], pad(['ShoulderLeft'])).turn).toBe(-1)
    expect(values([], pad(['ShoulderRight'])).turn).toBe(1)
    expect(values(['KeyE'], pad(['ShoulderLeft'])).turn).toBe(1)
    expect(values([], pad(['ShoulderLeft', 'ShoulderRight'], [0, 0, 1, 0]), { turn: 0.5 }).turn).toBe(0.5)
  })

  it('gives the D-pad over the stick', () => {
    expect(values([], pad(['DpadLeft']), { move: [1, 0] })).toMatchObject({ moveX: -1, moveY: 0 })
  })

  it('gives a key over the gamepad', () => {
    expect(values(['ArrowRight'], pad(['DpadLeft']))).toMatchObject({ moveX: 1, moveY: 0 })
  })

  it('takes both values of a direction from one source', () => {
    expect(values(['ArrowUp'], pad(), { move: [1, 0] })).toMatchObject({ moveX: 0, moveY: -1 })
  })

  it('gives a diagonal of the D-pad with the length 1', () => {
    expect(values([], pad(['DpadUp', 'DpadRight']))).toMatchObject({ moveX: Math.SQRT1_2, moveY: -Math.SQRT1_2 })
  })

  it('gives the stick when no key and no button gives a value', () => {
    expect(values([], pad(), { move: [0.5, -0.25], turn: -0.75 })).toMatchObject({
      moveX: 0.5,
      moveY: -0.25,
      turn: -0.75,
    })
  })

  it('gives 0 for a stick with no sticks argument', () => {
    expect(values([], pad())).toMatchObject({ moveX: 0, moveY: 0, turn: 0 })
  })

  it('gives the last stick step after a release of the keys on a diagonal', () => {
    const diagonal = values(['ArrowUp', 'ArrowRight'], pad(), { move: [0.75, 0] })
    expect(diagonal).toMatchObject({ moveX: Math.SQRT1_2, moveY: -Math.SQRT1_2 })
    const steps = stickSteps(map, pad([], [0.25 + 0.72 * 0.75, 0, 0, 0]), { move: [0.75, 0] })
    expect(steps).toEqual({ move: [0.75, 0], turn: 0 })
    expect(values([], pad([], [0.25 + 0.72 * 0.75, 0, 0, 0]), steps)).toMatchObject({ moveX: 0.75, moveY: 0 })
  })

  it('gives 0.875 after a release of a key at 1 with the stick at a scaled 0.93', () => {
    const axes = [0.25 + 0.93 * 0.75, 0, 0, 0]
    const held = stickSteps(map, pad([], axes), {})
    expect(held).toEqual({ move: [0.875, 0], turn: 0 })
    expect(values(['ArrowRight'], pad([], axes), held)).toMatchObject({ moveX: 1 })
    expect(values([], pad([], axes), held)).toMatchObject({ moveX: 0.875 })
  })
})
