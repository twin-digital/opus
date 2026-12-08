import { describe, expect, it } from 'vitest'
import {
  actionValues,
  collectInputMaps,
  INPUT_MAP_SUFFIX,
  inputMapProblems,
  KEY_NAMES,
  releasedValues,
  valueNames,
  type InputAction,
  type InputMap,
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
