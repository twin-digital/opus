import { afterEach, describe, expect, it } from 'vitest'
import { connect, heldAt, holdingUpdate, sampleProductModel, startFixture, toolContext } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import { SESSION_CLOSED } from './change.js'
import { setField } from './entities.js'

const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const COUNT_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'

let fixture: Fixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
})

const start = async () => {
  fixture = await startFixture({ product: await sampleProductModel() })
  return fixture
}

describe('a change tool that the store accepts', () => {
  it('gives ok and the sequence number, and the part product holds the new value', async () => {
    const { hub } = await start()
    const context = toolContext(hub)
    const result = await setField(context, {
      target: 'product',
      component: COLOR_COMPONENT,
      field: COLOR_FIELD,
      value: '#b91c1c',
    })
    expect(result).toEqual({ ok: true, value: { ok: true, seq: 1 } })
    const product = hub.read().product as { entities: { components: { fields: Record<string, unknown> }[] }[] }
    expect(product.entities[0]?.components[1]?.fields[COLOR_FIELD]).toBe('#b91c1c')
    expect(hub.record().map((input) => [input.type, input.source])).toEqual([
      ['product/set-field', context.port.subsystem.id],
    ])
  })
})

const setColor = (hub: Fixture['hub'], value: string) =>
  setField(toolContext(hub), { target: 'product', component: COLOR_COMPONENT, field: COLOR_FIELD, value })

describe('a change tool while the part update holds a fault', () => {
  it('gives the fault of its input, with the six keys of a held fault', async () => {
    fixture = await startFixture({ product: await sampleProductModel(), subsystems: [holdingUpdate()] })
    const result = await setColor(fixture.hub, '#b91c1c')
    expect(result).toStrictEqual({ ok: true, value: { ok: true, seq: 1, fault: heldAt(1) } })
  })

  it('gives the fault of an earlier input, with the seq of that input', async () => {
    fixture = await startFixture({ product: await sampleProductModel(), subsystems: [holdingUpdate()] })
    await setColor(fixture.hub, '#b91c1c')
    const result = await setColor(fixture.hub, '#000000')
    expect(result).toStrictEqual({ ok: true, value: { ok: true, seq: 2, fault: heldAt(1) } })
  })

  it('gives no key fault when the part update holds no fault', async () => {
    fixture = await startFixture({
      product: await sampleProductModel(),
      subsystems: [{ ...holdingUpdate(), inputs: [] }],
    })
    const result = await setColor(fixture.hub, '#b91c1c')
    expect(result).toStrictEqual({ ok: true, value: { ok: true, seq: 1 } })
  })

  it('gives no key fault when the hub has no part update', async () => {
    const { hub } = await start()
    const result = await setColor(hub, '#b91c1c')
    expect(result).toStrictEqual({ ok: true, value: { ok: true, seq: 1 } })
  })
})

describe('a change tool of a closed session', () => {
  it('gives the closed text and sends no input', async () => {
    const { hub } = await start()
    const context = { ...toolContext(hub), isOpen: () => false }
    const result = await setField(context, {
      target: 'product',
      component: COLOR_COMPONENT,
      field: COLOR_FIELD,
      value: '#b91c1c',
    })
    expect(result).toEqual({ ok: false, text: SESSION_CLOSED })
    expect(hub.record()).toEqual([])
  })
})

describe('a change tool that the store refuses', () => {
  it('gives the error result with the problem of the store and its path, and sends no input', async () => {
    const { hub } = await start()
    const result = await setField(toolContext(hub), {
      target: 'product',
      component: COUNT_COMPONENT,
      field: COUNT_FIELD,
      value: 'ten',
    })
    const message = `Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the value "ten" for the field "count" of "Counter", but the type of the field is "number"`
    const path = ['entities', 0, 'components', 0, 'fields', COUNT_FIELD]
    expect(result).toEqual({
      ok: false,
      text: `The store refused the change.\n- ${message} (at ${path.join('.')})`,
      value: { ok: false, reason: 'invalid', problems: [{ message, path }] },
    })
    expect(hub.record()).toEqual([])
  })
})

describe('a call after the hub stops', () => {
  it('gives the text of not-running', async () => {
    const { hub } = await start()
    const context = toolContext(hub)
    hub.stop()
    const result = await setField(context, {
      target: 'product',
      component: COLOR_COMPONENT,
      field: COLOR_FIELD,
      value: '#000000',
    })
    expect(result).toEqual({ ok: false, text: 'The workbench is stopping, so the change was not made.' })
  })
})

describe('arguments that the schema refuses', () => {
  it('gives an error result that names the argument type, and sends no input', async () => {
    const { hub, server } = await start()
    const connection = await connect(server.openSession(newWishId()))
    try {
      const result = await connection.client.callTool({
        name: 'addField',
        arguments: { target: 'product', componentType: 'ct_x', label: 'tint', type: 'color' },
      })
      expect(result.isError).toBe(true)
      expect(JSON.stringify(result.content)).toContain('type')
      expect(hub.record()).toEqual([])
    } finally {
      await connection.close()
    }
  })
})

describe('the target', () => {
  it('gives The workbench has no product. for a product that no store holds, and sends no input', async () => {
    fixture = await startFixture()
    const result = await setField(toolContext(fixture.hub), {
      target: 'product',
      component: COLOR_COMPONENT,
      field: COLOR_FIELD,
      value: 'x',
    })
    expect(result).toEqual({ ok: false, text: 'The workbench has no product.' })
    expect(fixture.hub.record()).toEqual([])
  })
})
