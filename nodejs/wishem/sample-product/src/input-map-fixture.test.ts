// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createStore, validateModel, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, type Hub, type HubRecord } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { generateScriptTypes } from '@thrashplay/wishem-scripts/script-types'
import { createUpdate, UPDATE_SEND, UPDATE_START } from '@thrashplay/wishem-update'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  RUNNER_COMPONENT,
  RUNNER_ENTITY,
  RUNNER_MOVE_X_FIELD,
  RUNNER_MOVE_Y_FIELD,
  RUNNER_SWINGS_FIELD,
  RUNNER_SWORD_FIELD,
  RUNNER_TYPE,
  RUNNER_X_FIELD,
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
  moveX: RUNNER_MOVE_X_FIELD,
  moveY: RUNNER_MOVE_Y_FIELD,
  x: RUNNER_X_FIELD,
  sword: RUNNER_SWORD_FIELD,
  swings: RUNNER_SWINGS_FIELD,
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
          { id: RUNNER_MOVE_X_FIELD, label: 'moveX', type: 'number' },
          { id: RUNNER_MOVE_Y_FIELD, label: 'moveY', type: 'number' },
          { id: RUNNER_X_FIELD, label: 'x', type: 'number' },
          { id: RUNNER_SWORD_FIELD, label: 'sword', type: 'boolean' },
          { id: RUNNER_SWINGS_FIELD, label: 'swings', type: 'number' },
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
              fields: { [RUNNER_X_FIELD]: 0, [RUNNER_SWINGS_FIELD]: 0 },
            },
          ],
        },
      ],
    })
  })

  it('The fixture is correct: the input map', async () => {
    expect(await readJson('views', 'Runner.input.json')).toEqual({
      componentType: RUNNER_TYPE,
      event: 'player-input',
      actions: {
        move: { direction: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] } },
        sword: { button: ['Space'] },
      },
    })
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
    [
      { x: 12.56, moveX: Math.SQRT1_2, moveY: -Math.SQRT1_2, sword: true, swings: 2 },
      'x 12.6 · move 0.71,-0.71 · sword true · swings 2',
    ],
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
    expect(fieldsOf(hub)?.[RUNNER_X_FIELD]).toBe(0)
    await send({ moveX: 1, moveY: 0, sword: false })
    await ticks(18)
    await send({ moveX: 0, moveY: 0, sword: false })
    expect(fieldsOf(hub)?.[RUNNER_X_FIELD]).toBe(63)
    await ticks(2)
    expect(fieldsOf(hub)?.[RUNNER_X_FIELD]).toBe(63)

    await send({ moveX: -1, moveY: 1, sword: true })
    await ticks(6)
    expect(namedFieldsOf(hub)).toEqual({ moveX: -1, moveY: 1, x: 42, sword: true, swings: 1 })

    const replay = await open({ start: hub.recordStart(), inputs: hub.record() })
    expect(namedFieldsOf(replay)).toEqual(namedFieldsOf(hub))
  })

  it('adds 1 to swings only when sword changes from false to true', async () => {
    const { hub, send } = await start()
    const sword = async (value: boolean) => {
      await send({ moveX: 0, moveY: 0, sword: value })
      return fieldsOf(hub)?.[RUNNER_SWINGS_FIELD]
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
    expect(namedFieldsOf(hub)).toEqual({ moveX: 0, moveY: 0, x: 0, sword: false, swings: 1 })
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
    expect(await readJson('expected-fields.json')).toEqual({ moveX: 1, moveY: 0, sword: false, swings: 2 })
    expect(fields).toEqual(await readJson('expected-fields.json'))
  })
})
