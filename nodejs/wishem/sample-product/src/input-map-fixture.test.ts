// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createStore, validateModel, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, type Hub, type HubRecord } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { generateScriptTypes } from '@thrashplay/wishem-scripts/script-types'
import { createUpdate, UPDATE_SEND, UPDATE_START } from '@thrashplay/wishem-update'
import { inputMapProblems, valueNames, type InputMap } from '@thrashplay/wishem-renderer-react'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  MOVE_X_FIELD,
  MOVE_Y_FIELD,
  PAD_FIELD,
  RUNNER_COMPONENT,
  RUNNER_ENTITY,
  RUNNER_TYPE,
  SWINGS_FIELD,
  SWORD_FIELD,
  X_FIELD,
} from './index.js'

const folder = resolve(import.meta.dirname, '..', 'fixtures', 'input-map')

const readJson = async (...path: string[]): Promise<unknown> =>
  JSON.parse(await readFile(resolve(folder, ...path), 'utf8')) as unknown

const readModel = async (): Promise<Model> => {
  const names = await readdir(resolve(folder, 'model', 'definitions'))
  const definitions = await Promise.all(names.map((name) => readJson('model', 'definitions', name)))
  const state = (await readJson('model', 'state.json')) as object
  return { ...state, definitions } as Model
}

const FIELDS = {
  moveX: MOVE_X_FIELD,
  moveY: MOVE_Y_FIELD,
  x: X_FIELD,
  sword: SWORD_FIELD,
  swings: SWINGS_FIELD,
  pad: PAD_FIELD,
}

const open = async (record?: HubRecord): Promise<Hub> => {
  const scripts = await loadScripts(resolve(folder, 'scripts'))
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: await readModel() }), scripts })],
    ...(record ? { record } : {}),
  })
  hub.start()
  return hub
}

const start = async () => {
  const hub = await open()
  const port = hub.attach({ id: 'input', kind: 'input' })
  const submit = async (input: Parameters<typeof port.submit>[0]) => {
    expect(await port.submit(input)).toMatchObject({ ok: true })
  }
  await submit({ type: UPDATE_START })
  return {
    hub,
    send: (values: Record<string, number | boolean>) =>
      submit({ type: UPDATE_SEND, payload: { component: RUNNER_COMPONENT, name: 'player-input', values } }),
    ticks: async (count: number) => {
      for (let i = 0; i < count; i++) {
        await submit(timeInputs.advance(50))
      }
    },
  }
}

const fieldsOf = (hub: Hub) =>
  (hub.read().store as Model).entities
    .find((entity) => entity.id === RUNNER_ENTITY)
    ?.components.find((component) => component.id === RUNNER_COMPONENT)?.fields

const namedFieldsOf = (hub: Hub) =>
  Object.fromEntries(Object.entries(FIELDS).map(([name, id]) => [name, fieldsOf(hub)?.[id]]))

describe('The sample product holds the fixture input-map', () => {
  it('The fixture is correct: the model', async () => {
    const model = await readModel()
    expect(validateModel(model)).toMatchObject({ ok: true, warnings: [] })
    expect(model.definitions).toEqual([
      {
        id: RUNNER_TYPE,
        label: 'Runner',
        fields: [
          { id: MOVE_X_FIELD, label: 'moveX', type: 'number' },
          { id: MOVE_Y_FIELD, label: 'moveY', type: 'number' },
          { id: X_FIELD, label: 'x', type: 'number' },
          { id: SWORD_FIELD, label: 'sword', type: 'boolean' },
          { id: SWINGS_FIELD, label: 'swings', type: 'number' },
          { id: PAD_FIELD, label: 'pad', type: 'boolean' },
        ],
      },
    ])
    expect(await readJson('model', 'state.json')).toEqual({
      entities: [
        {
          id: RUNNER_ENTITY,
          enabled: true,
          components: [
            {
              id: RUNNER_COMPONENT,
              type: RUNNER_TYPE,
              enabled: true,
              fields: { [X_FIELD]: 0, [SWINGS_FIELD]: 0 },
            },
          ],
        },
      ],
    })
  })

  it('The fixture is correct: the input map', async () => {
    const map = await readJson('views', 'Runner.input.json')
    expect(map).toEqual({
      componentType: RUNNER_TYPE,
      event: 'player-input',
      actions: {
        move: {
          direction: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] },
          gamepad: {
            left: ['DpadLeft'],
            right: ['DpadRight'],
            up: ['DpadUp'],
            down: ['DpadDown'],
            stick: 'Left',
            deadZone: 0.25,
          },
        },
        sword: { button: ['Space'], gamepad: { buttons: ['FaceDown', 'FaceLeft'] } },
      },
    })
    expect(inputMapProblems(map)).toEqual([])
    expect(valueNames(map as InputMap)).toEqual(['moveX', 'moveY', 'sword', 'gamepad'])
  })

  it('has the sidecars of the script and of the view', async () => {
    expect(await readJson('scripts', 'Runner.script.json')).toEqual({ componentType: RUNNER_TYPE, props: FIELDS })
    expect(await readJson('views', 'Runner.view.json')).toEqual({
      kind: 'react',
      componentType: RUNNER_TYPE,
      props: FIELDS,
    })
  })

  it('has a current generated file of the script', async () => {
    const result = await generateScriptTypes({
      definitions: (await readModel()).definitions,
      scripts: resolve(folder, 'scripts'),
      command: 'pnpm --filter @thrashplay/wishem-workbench-app generate',
      check: true,
    })
    expect(result.errors).toEqual([])
    expect(result.files.map(({ file, status }) => ({ file, status }))).toEqual([
      { file: 'Runner.script.gen.ts', status: 'current' },
    ])
  })

  it.each([
    [{}, 'x 0.0 · move 0,0 · sword false · swings 0'],
    [{ pad: false }, 'x 0.0 · move 0,0 · sword false · swings 0'],
    [
      { x: 12.56, moveX: Math.SQRT1_2, moveY: -Math.SQRT1_2, sword: true, swings: 2 },
      'x 12.6 · move 0.71,-0.71 · sword true · swings 2',
    ],
    [{ pad: true }, 'x 0.0 · move 0,0 · sword false · swings 0 · Controller ready'],
  ])('has a view that shows the fields %o', async (props, text) => {
    const path = '../fixtures/input-map/views/Runner.js'
    const view = ((await import(/* @vite-ignore */ path)) as { default: ComponentType<object> }).default
    expect(renderToStaticMarkup(createElement(view, props)).replace(/<[^>]*>/g, '')).toBe(text)
  })
})

describe('The root entry exports the IDs of the fixture', () => {
  it('The IDs', async () => {
    const model = await readModel()
    expect(model.definitions.map((definition) => definition.id)).toEqual([RUNNER_TYPE])
    expect(model.definitions[0]?.fields.map((field) => field.id)).toEqual(Object.values(FIELDS))
    expect(model.entities.map((entity) => entity.id)).toEqual([RUNNER_ENTITY])
    expect(model.entities[0]?.components.map((component) => component.id)).toEqual([RUNNER_COMPONENT])
  })
})

describe('The script of the fixture puts the values into the fields', () => {
  it('900 ms, and A replay with no keyboard', async () => {
    const { hub, send, ticks } = await start()
    expect(fieldsOf(hub)?.[X_FIELD]).toBe(0)
    await send({ moveX: 1, moveY: 0, sword: false })
    await ticks(18)
    await send({ moveX: 0, moveY: 0, sword: false })
    expect(fieldsOf(hub)?.[X_FIELD]).toBe(63)
    await ticks(2)
    expect(fieldsOf(hub)?.[X_FIELD]).toBe(63)

    await send({ moveX: -1, moveY: 1, sword: true })
    await ticks(6)
    expect(namedFieldsOf(hub)).toEqual({ moveX: -1, moveY: 1, x: 42, sword: true, swings: 1, pad: false })

    const replay = await open({ start: hub.recordStart(), inputs: hub.record() })
    expect(namedFieldsOf(replay)).toEqual(namedFieldsOf(hub))
  })

  it('adds 1 to swings only when sword changes from false to true', async () => {
    const { hub, send } = await start()
    const sword = async (value: boolean) => {
      await send({ moveX: 0, moveY: 0, sword: value })
      return fieldsOf(hub)?.[SWINGS_FIELD]
    }
    expect(await sword(true)).toBe(1)
    expect(await sword(true)).toBe(1)
    expect(await sword(false)).toBe(1)
    expect(await sword(true)).toBe(2)
    expect(await sword(false)).toBe(2)
  })

  it('gives the released values for an event with no values', async () => {
    const { hub, send } = await start()
    await send({ moveX: 1, moveY: 1, sword: true })
    await send({})
    expect(namedFieldsOf(hub)).toEqual({ moveX: 0, moveY: 0, x: 0, sword: false, swings: 1, pad: false })
  })

  it('gives the expected fields of the steps of the scenario "The same steps"', async () => {
    const { hub, send, ticks } = await start()
    const released = { moveX: 0, moveY: 0, sword: false }
    for (const values of [
      { ...released, sword: true },
      released,
      { ...released, sword: true },
      released,
      { ...released, moveY: -1 },
      { ...released, moveX: Math.SQRT1_2, moveY: -Math.SQRT1_2 },
      { ...released, moveX: 1 },
    ]) {
      await send(values)
      await ticks(1)
    }
    const { x: _x, ...fields } = namedFieldsOf(hub)
    expect(await readJson('expected-fields.json')).toEqual({ moveX: 1, moveY: 0, sword: false, swings: 2, pad: false })
    expect(fields).toEqual(await readJson('expected-fields.json'))
  })

  it('A replay of gamepad values, and the steps of the scenario "The same gamepad steps"', async () => {
    const { hub, send, ticks } = await start()
    await send({ moveX: 0.5, moveY: 0, sword: false, gamepad: true })
    await ticks(2)
    expect(fieldsOf(hub)?.[PAD_FIELD]).toBe(true)
    await send({ moveX: -1, moveY: 0, sword: true, gamepad: true })
    await ticks(2)
    await send({ moveX: 0, moveY: 0, sword: false, gamepad: false })
    expect(namedFieldsOf(hub)).toMatchObject({ moveX: 0, sword: false, swings: 1, pad: false })

    const replay = await open({ start: hub.recordStart(), inputs: hub.record() })
    expect(namedFieldsOf(replay)).toEqual(namedFieldsOf(hub))
  })

  it('writes pad true only when the value gamepad is true', async () => {
    const { hub, send } = await start()
    const pad = async (values: Record<string, number | boolean>) => {
      await send({ moveX: 0, moveY: 0, sword: false, ...values })
      return fieldsOf(hub)?.[PAD_FIELD]
    }
    expect(await pad({ gamepad: true })).toBe(true)
    expect(await pad({ gamepad: false })).toBe(false)
    expect(await pad({ gamepad: true })).toBe(true)
    expect(await pad({})).toBe(false)
    expect(await pad({ gamepad: 1 })).toBe(false)
  })

  it('gives the expected fields of the steps of the scenario "The same gamepad steps"', async () => {
    const { hub, send, ticks } = await start()
    const rest = { moveX: 0, moveY: 0, sword: false, gamepad: true }
    for (const values of [
      { ...rest, moveX: 0.6 },
      { ...rest, moveX: -1 },
      { ...rest },
      { ...rest, sword: true },
      { ...rest },
      { ...rest, sword: true },
      { ...rest },
    ]) {
      await send(values)
      await ticks(1)
    }
    const { x: _x, ...fields } = namedFieldsOf(hub)
    expect(await readJson('expected-fields-gamepad.json')).toEqual({
      moveX: 0,
      moveY: 0,
      sword: false,
      swings: 2,
      pad: true,
    })
    expect(fields).toEqual(await readJson('expected-fields-gamepad.json'))

    await send({ ...rest, moveX: 1 })
    await send({ moveX: 0, moveY: 0, sword: false, gamepad: false })
    expect(namedFieldsOf(hub)).toMatchObject({ moveX: 0, pad: false })
  })
})
