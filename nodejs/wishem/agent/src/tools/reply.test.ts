import { codeInputs, createStore } from '@thrashplay/wishem-core'
import { createHub, REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import {
  addTryType,
  connect,
  COUNT_TEN,
  heldAt,
  holdingUpdate,
  sampleProductModel,
  SET_COUNT,
  startFixture,
  TRY_TYPE,
  TRY_VIEW,
  toolContext,
  within,
} from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { isWishAnswer, TAG_OF } from '../wishes/answer.js'
import type { WishAnswer } from '../wishes/answer.js'
import { createSessionRegistry } from '../sessions.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import { SESSION_CLOSED } from './change.js'
import { addComponentType } from './definitions.js'
import { setField } from './entities.js'
import { removeScript, removeView } from './remove-code.js'
import { reply } from './reply.js'
import { replySchema } from './schemas.js'
import type { ToolContext } from './types.js'
import { rig } from './write-code-test-support.js'
import { writeScript, writeView } from './write-code.js'

let fixture: Fixture | undefined
const connections: Connection[] = []

afterEach(async () => {
  await Promise.all(connections.splice(0).map((connection) => connection.close()))
  await fixture?.stop()
  fixture = undefined
})

const start = async () => {
  fixture = await startFixture({ product: await sampleProductModel() })
  return fixture
}

const PRODUCT_CHANGE = { target: 'product', text: 'The count grows by 10.' } as const
const WORKBENCH_CHANGE = { target: 'workbench', text: 'The workbench has a type.' } as const

const answerOf = (changes: WishAnswer['changes'] = [PRODUCT_CHANGE]): WishAnswer => ({
  text: 'The count grows.',
  changes,
  assumptions: ['Ten at each tick.'],
})

/**
 * A context whose `setAnswer` keeps the answers in a list.
 */
const withAnswers = (hub: Fixture['hub']): { context: ToolContext; answers: WishAnswer[] } => {
  const answers: WishAnswer[] = []
  const context: ToolContext = {
    ...toolContext(hub),
    setAnswer: (answer) => {
      answers.push(answer)
    },
  }
  return { context, answers }
}

const send = (context: ToolContext, answer: WishAnswer) =>
  reply(context, { text: answer.text, changes: [...answer.changes], assumptions: [...answer.assumptions] })

const repeat = (length: number) => 'a'.repeat(length)
const EMPTY_ANSWER = { text: 'a', changes: [], assumptions: [] }
const TAGGED_ANSWER = { text: 'a', changes: [{ target: 'product', text: 'a' }], assumptions: [] }

interface LimitCase {
  name: string
  limit: number
  over: number
  build: (size: number) => Record<string, unknown>
}

/**
 * Each limit of an answer, with the value written out here and not read from `ANSWER_LIMITS`.
 */
const LIMIT_CASES: readonly LimitCase[] = [
  { name: 'the text', limit: 4000, over: 4001, build: (size) => ({ ...TAGGED_ANSWER, text: repeat(size) }) },
  {
    name: 'the number of changes',
    limit: 50,
    over: 51,
    build: (size) => ({
      ...TAGGED_ANSWER,
      changes: Array.from({ length: size }, () => ({ target: 'product', text: 'a' })),
    }),
  },
  {
    name: 'a change text',
    limit: 500,
    over: 501,
    build: (size) => ({ ...TAGGED_ANSWER, changes: [{ target: 'product', text: repeat(size) }] }),
  },
  {
    name: 'the number of assumptions',
    limit: 20,
    over: 21,
    build: (size) => ({ ...TAGGED_ANSWER, assumptions: Array.from({ length: size }, () => 'a') }),
  },
  {
    name: 'an assumption text',
    limit: 500,
    over: 501,
    build: (size) => ({ ...TAGGED_ANSWER, assumptions: [repeat(size)] }),
  },
]

const setCount = (context: ToolContext) => setField(context, SET_COUNT.arguments as never)
const addType = (context: ToolContext) => addComponentType(context, { target: 'workbench', label: 'Extra', fields: [] })

describe('reply', () => {
  it('keeps the answer of a wish that changed the product, and sends no input', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    await setCount(context)
    const before = hub.record().length
    const answer = answerOf()
    expect(await send(context, answer)).toEqual({ ok: true, value: { answer } })
    expect(answers).toEqual([answer])
    expect(hub.record()).toHaveLength(before)
  })

  it('accepts a wish with no change and a reply with no change', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    const answer = { text: 'Nothing to change.', changes: [], assumptions: [] }
    expect(await send(context, answer)).toEqual({ ok: true, value: { answer } })
    expect(answers).toEqual([answer])
  })

  it('refuses a tag of a target on which the wish made no change', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    await setCount(context)
    const result = await send(context, answerOf([PRODUCT_CHANGE, WORKBENCH_CHANGE]))
    expect(result).toEqual({
      ok: false,
      text: 'The reply tags a change "workbench", but the wish made no change of the target workbench.',
    })
    expect(answers).toEqual([])
  })

  it('refuses a target that has a change and no tag', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    await addType(context)
    await setCount(context)
    const result = await send(context, answerOf())
    expect(result).toEqual({
      ok: false,
      text: 'The wish changed the target workbench, but the reply tags no change "workbench".',
    })
    expect(answers).toEqual([])
  })

  it('uses the tag "game" for the product', async () => {
    const { hub } = await start()
    const { context } = withAnswers(hub)
    await setCount(context)
    expect(TAG_OF).toEqual({ product: 'game', workbench: 'workbench' })
    expect(await reply(context, { text: 'x', changes: [], assumptions: [] })).toEqual({
      ok: false,
      text: 'The wish changed the target product, but the reply tags no change "game".',
    })
  })

  it('does not count a change of another source', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    await setCount(toolContext(hub))
    const answer = { text: 'Nothing.', changes: [], assumptions: [] }
    expect(await send(context, answer)).toMatchObject({ ok: true })
    expect(answers).toEqual([answer])
    expect(await send(context, answerOf())).toMatchObject({ ok: false })
  })

  it('has no live input for a wish whose change a rewind removed', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    await setCount(context)
    const rewound = await context.port.submit({ type: REWIND_INPUT_TYPE, payload: { seq: 0 } })
    expect(rewound.ok).toBe(true)
    const result = await send(context, answerOf())
    expect(result).toEqual({
      ok: false,
      text: 'The reply tags a change "game", but the wish made no change of the target product.',
    })
    expect(answers).toEqual([])
  })

  it('gives the closed text and keeps no answer when the session is closed', async () => {
    const { hub } = await start()
    const { context, answers } = withAnswers(hub)
    const closed = { ...context, isOpen: () => false }
    expect(await reply(closed, { text: 'x', changes: [], assumptions: [] })).toEqual({
      ok: false,
      text: SESSION_CLOSED,
    })
    expect(answers).toEqual([])
  })
})

describe('the result of reply with a held fault', () => {
  const heldFault = { ...heldAt(1), script: 'ArtGenerator' }

  it('holds the answer and the fault, and keeps the answer', async () => {
    fixture = await startFixture({
      product: await sampleProductModel(),
      subsystems: [{ ...holdingUpdate(), initial: { fault: { ...heldFault, reference: 'target' } } }],
    })
    const { context, answers } = withAnswers(fixture.hub)
    await setCount(context)
    const answer = answerOf()
    expect(await send(context, answer)).toStrictEqual({ ok: true, value: { answer, fault: heldFault } })
    expect(answers).toEqual([answer])
  })

  it('holds no key fault when the part update holds no fault', async () => {
    fixture = await startFixture({ product: await sampleProductModel(), subsystems: [holdingUpdate()] })
    const { context } = withAnswers(fixture.hub)
    const answer = { text: 'Nothing to change.', changes: [], assumptions: [] }
    expect(await send(context, answer)).toStrictEqual({ ok: true, value: { answer } })
  })
})

describe('replySchema', () => {
  const accepts = (value: unknown) => replySchema.safeParse(value).success

  it.each([
    ['an empty text', { ...EMPTY_ANSWER, text: '' }],
    ['an empty change text', { ...EMPTY_ANSWER, changes: [{ target: 'product', text: '' }] }],
    ['a target that is not known', { ...EMPTY_ANSWER, changes: [{ target: 'game', text: 'a' }] }],
    ['an empty assumption', { ...EMPTY_ANSWER, assumptions: [''] }],
  ])('refuses %s', (_name, value) => {
    expect(accepts(value)).toBe(false)
  })

  it.each(LIMIT_CASES)('accepts $name at $limit and refuses it at $over', ({ name, limit, over, build }) => {
    expect(name).toBeTruthy()
    expect(accepts(build(limit))).toBe(true)
    expect(accepts(build(over))).toBe(false)
  })
})

describe('isWishAnswer', () => {
  it('accepts an answer and refuses other values', () => {
    expect(isWishAnswer(answerOf())).toBe(true)
    expect(isWishAnswer({ ...answerOf(), text: '' })).toBe(false)
    expect(isWishAnswer({ ...answerOf(), changes: [{ target: 'x', text: 'a' }] })).toBe(false)
    expect(isWishAnswer({ ...answerOf(), assumptions: [1] })).toBe(false)
    expect(isWishAnswer(null)).toBe(false)
    expect(isWishAnswer('text')).toBe(false)
  })

  it.each(LIMIT_CASES)('accepts $name at $limit and refuses it at $over', ({ limit, over, build }) => {
    expect(isWishAnswer(build(limit))).toBe(true)
    expect(isWishAnswer(build(over))).toBe(false)
  })
})

describe('the answer of the session', () => {
  const call = (connection: Connection, name: string, args: Record<string, unknown>) =>
    connection.client.callTool({ name, arguments: args })

  const open = async (f: Fixture, wish: string) => {
    const session = f.server.openSession(wish)
    const connection = await connect(session)
    connections.push(connection)
    return { session, connection }
  }

  const WISH_A = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
  const WISH_B = 'wish-4c0a2e3f-7b5d-4f8c-9e16-3a2b0d7f5c84'
  const reply1 = { text: 'The count grows.', changes: [PRODUCT_CHANGE], assumptions: ['Ten at each tick.'] }

  it('keeps the answer from the call, and the call adds no input', async () => {
    const f = await start()
    const { session, connection } = await open(f, WISH_A)
    expect(session.answer()).toBeUndefined()
    await call(connection, 'setField', SET_COUNT.arguments)
    const before = f.hub.record().length
    const result = await call(connection, 'reply', reply1)
    expect(result.isError).toBeFalsy()
    expect(result.structuredContent).toEqual({ answer: reply1 })
    expect(session.answer()).toEqual(reply1)
    expect(f.hub.record()).toHaveLength(before)
  })

  it('removes the answer after a write, and a new call gives a new answer', async () => {
    const f = await start()
    const { session, connection } = await open(f, WISH_A)
    await call(connection, 'setField', SET_COUNT.arguments)
    await call(connection, 'reply', reply1)
    expect(session.answer()).toEqual(reply1)
    await call(connection, 'setField', { ...SET_COUNT.arguments, value: 6 })
    expect(session.answer()).toBeUndefined()
    await call(connection, 'reply', reply1)
    expect(session.answer()).toEqual(reply1)
  })

  it('gives no answer after a rewind that removes a tagged change', async () => {
    const f = await start()
    const { session, connection } = await open(f, WISH_A)
    await call(connection, 'setField', SET_COUNT.arguments)
    await call(connection, 'reply', reply1)
    expect(session.answer()).toEqual(reply1)
    const person = f.hub.attach({ id: 'person', kind: 'input' })
    expect((await person.submit({ type: REWIND_INPUT_TYPE, payload: { seq: 0 } })).ok).toBe(true)
    expect(session.answer()).toBeUndefined()
  })

  it('does not change the answer of the first session with a reply of a second session', async () => {
    const f = await start()
    const first = await open(f, WISH_A)
    const second = await open(f, WISH_B)
    await call(first.connection, 'setField', SET_COUNT.arguments)
    await call(first.connection, 'reply', reply1)
    const other = { text: 'Nothing changed.', changes: [], assumptions: [] }
    const result = await call(second.connection, 'reply', other)
    expect(result.isError).toBeFalsy()
    expect(second.session.answer()).toEqual(other)
    expect(first.session.answer()).toEqual(reply1)
  })

  it('refuses arguments that are not correct and keeps no answer', async () => {
    const f = await start()
    const { session, connection } = await open(f, WISH_A)
    const result = await call(connection, 'reply', { text: '', changes: [], assumptions: [] })
    expect(result.isError).toBe(true)
    expect(session.answer()).toBeUndefined()
  })
})

describe('the limits of the arguments of the tool reply', () => {
  const WISH = 'wish-5d1b3f40-8c6e-4a9d-9f27-4b3c1e8a6d95'

  it.each(LIMIT_CASES)('accepts $name at $limit and refuses it at $over', async ({ limit, over, build }) => {
    const f = await start()
    const session = f.server.openSession(WISH)
    const connection = await connect(session)
    connections.push(connection)
    await connection.client.callTool({ name: 'setField', arguments: SET_COUNT.arguments })
    const atLimit = await connection.client.callTool({ name: 'reply', arguments: build(limit) })
    expect(atLimit.isError).toBeFalsy()
    expect(session.answer()).toEqual(build(limit))
    const overLimit = await connection.client.callTool({ name: 'reply', arguments: build(over) })
    expect(overLimit.isError).toBe(true)
  })
})

describe('a reply after a real session closed', () => {
  const WISH = 'wish-6e2c4a51-9d7f-4bae-8a38-5c4d2f9b7ea6'

  it('refuses the call of a closed session and keeps no answer', async () => {
    const f = await start()
    const session = f.server.openSession(WISH)
    const connection = await connect(session)
    connections.push(connection)
    await session.close()
    const result = await connection.client
      .callTool({ name: 'reply', arguments: EMPTY_ANSWER })
      .catch((error: unknown) => error)
    expect(result).toBeInstanceOf(Error)
    expect(session.answer()).toBeUndefined()
  })

  it('gives SESSION_CLOSED from the open state of the registry session', async () => {
    const f = await start()
    const registry = createSessionRegistry(f.hub, () => f.server.url, {
      stores: { workbench: 'store', product: 'product' },
      codeParts: { workbench: 'code', product: 'product-code' },
      folders: {},
    })
    const session = registry.open(WISH)
    const open = registry.get(WISH)
    expect(open).toBeDefined()
    const context: ToolContext = {
      ...toolContext(f.hub),
      wish: WISH,
      isOpen: () => open?.isOpen() ?? false,
      setAnswer: (answer) => {
        open?.setAnswer(answer, f.hub.record().at(-1)?.seq ?? 0)
      },
    }
    await session.close()
    expect(await reply(context, EMPTY_ANSWER)).toEqual({ ok: false, text: SESSION_CLOSED })
    expect(session.answer()).toBeUndefined()
  })
})

describe('the package inputs in the check of a reply', () => {
  const PACKAGE = { name: 'noise', range: '^1.0.0' }

  const packageHub = (): Hub => {
    const hub = createHub({
      subsystems: [
        createStore(),
        createStore({ id: 'product' }),
        createWishList(),
        { id: 'packages', inputs: ['packages/add', 'packages/remove'], initial: {}, apply: (part: unknown) => part },
      ],
    })
    hub.start()
    return hub
  }

  const NONE = { text: 'x', changes: [], assumptions: [] }

  it('counts a packages/add of the product as a change of the product', async () => {
    const context = toolContext(packageHub())
    await context.port.submit({ type: 'packages/add', payload: { ...PACKAGE, side: 'product' } })
    expect(await send(context, answerOf())).toMatchObject({ ok: true })
  })

  it('counts a packages/remove of the workbench as a change of the workbench', async () => {
    const context = toolContext(packageHub())
    await context.port.submit({ type: 'packages/remove', payload: { name: 'noise', side: 'workbench' } })
    expect(await send(context, answerOf([WORKBENCH_CHANGE]))).toMatchObject({ ok: true })
    expect(await send(context, answerOf([PRODUCT_CHANGE]))).toMatchObject({ ok: false })
  })

  it('refuses a reply with no tag for the side of a package', async () => {
    const context = toolContext(packageHub())
    await context.port.submit({ type: 'packages/add', payload: { ...PACKAGE, name: 'png', side: 'workbench' } })
    expect(await send(context, NONE)).toEqual({
      ok: false,
      text: 'The wish changed the target workbench, but the reply tags no change "workbench".',
    })
  })

  it('refuses a tag of the side that the package did not change', async () => {
    const context = toolContext(packageHub())
    await context.port.submit({ type: 'packages/add', payload: { ...PACKAGE, side: 'product' } })
    expect(await send(context, answerOf([WORKBENCH_CHANGE]))).toEqual({
      ok: false,
      text: 'The reply tags a change "workbench", but the wish made no change of the target workbench.',
    })
  })

  it('does not count an agent/ask and an agent/approve of the wish', async () => {
    const hub = packageHub()
    const context = toolContext(hub)
    const page = hub.attach({ id: 'page', kind: 'input' })
    await page.submit(agentInputs.wish({ wish: context.wish, text: 'a' }))
    const asked = await context.port.submit(
      agentInputs.ask({
        wish: context.wish,
        ...PACKAGE,
        side: 'product',
        version: '1.0.0',
        size: null,
        dependencies: 0,
        installScript: false,
      }),
    )
    expect(asked.ok).toBe(true)
    await page.submit(agentInputs.approve({ wish: context.wish, seq: asked.ok ? asked.seq : 0, answer: 'deny' }))
    expect(await send(context, NONE)).toMatchObject({ ok: true })
  })

  it('keeps the answer of the session after an agent/ask of the wish', async () => {
    const hub = packageHub()
    const registry = createSessionRegistry(hub, () => 'http://127.0.0.1:1/mcp', {
      stores: { workbench: 'store', product: 'product' },
      codeParts: { workbench: 'code', product: 'product-code' },
      folders: {},
    })
    const wish = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
    const session = registry.open(wish)
    const open = registry.get(wish)
    const page = hub.attach({ id: 'page', kind: 'input' })
    await page.submit(agentInputs.wish({ wish, text: 'a' }))
    open?.setAnswer(NONE, hub.seq)
    expect(session.answer()).toEqual(NONE)
    const asked = await open?.port.submit(
      agentInputs.ask({
        wish,
        ...PACKAGE,
        side: 'product',
        version: '1.0.0',
        size: null,
        dependencies: 0,
        installScript: false,
      }),
    )
    expect(asked?.ok).toBe(true)
    expect(session.answer()).toEqual(NONE)
    await registry.closeAll()
  })
})

describe('a try file in the check of a reply', () => {
  const CALL_MS = 30_000
  const TRY_TEST_MS = 150_000
  const OLD = { ...TRY_VIEW, name: 'Old', code: 'const Old = () => <p>old</p>\n\nexport default Old\n' } as const
  const NO_CHANGE = { text: 'x', changes: [], assumptions: [] }
  const WORKBENCH_NOT_TAGGED = {
    ok: false,
    text: 'The wish changed the target workbench, but the reply tags no change "workbench".',
  }

  const prepare = async (before: Record<string, string> = {}) => {
    const r = await rig()
    const page = r.hub.attach({ id: 'page', kind: 'input' })
    await addTryType(page)
    if (Object.keys(before).length > 0) {
      expect(await page.submit(codeInputs('code').setFiles(before))).toMatchObject({ ok: true })
    }
    return r
  }

  const oldView = {
    'views/Old.tsx': OLD.code,
    'views/Old.view.json': JSON.stringify({ kind: 'react', componentType: TRY_TYPE, props: {} }),
  }

  const ok = async (call: Promise<unknown>) => {
    expect(await within(call, CALL_MS)).toMatchObject({ ok: true })
  }

  it(
    'counts no change of the workbench for a view that the wish wrote and removed',
    async () => {
      const r = await prepare()
      await ok(writeView(r.context, TRY_VIEW))
      await ok(removeView(r.context, { target: 'workbench', name: 'TryCompare' }))
      await ok(writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN }))
      expect(await send(r.context, answerOf())).toMatchObject({ ok: true })
      expect(await send(r.context, answerOf([PRODUCT_CHANGE, WORKBENCH_CHANGE]))).toEqual({
        ok: false,
        text: 'The reply tags a change "workbench", but the wish made no change of the target workbench.',
      })
    },
    TRY_TEST_MS,
  )

  it(
    'counts the removal of a view that was there before the wish',
    async () => {
      const r = await prepare(oldView)
      await ok(removeView(r.context, { target: 'workbench', name: 'Old' }))
      expect(await send(r.context, NO_CHANGE)).toEqual(WORKBENCH_NOT_TAGGED)
    },
    TRY_TEST_MS,
  )

  it(
    'counts a view that was there before the wish and was removed two times',
    async () => {
      const r = await prepare(oldView)
      await ok(removeView(r.context, { target: 'workbench', name: 'Old' }))
      await ok(writeView(r.context, OLD))
      await ok(removeView(r.context, { target: 'workbench', name: 'Old' }))
      expect(await send(r.context, NO_CHANGE)).toEqual(WORKBENCH_NOT_TAGGED)
    },
    TRY_TEST_MS,
  )

  it(
    'counts a script that was there before the wish, was written, and was removed',
    async () => {
      const r = await prepare()
      const before = r.productCode()
      await ok(writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN, wish: 'Count by ten.' }))
      // The write sets both files, so the removal input holds only paths that the session set before.
      for (const path of ['scripts/Count.ts', 'scripts/Count.script.json']) {
        expect(r.productCode()[path]).not.toBe(before[path])
      }
      await ok(removeScript(r.context, { target: 'product', name: 'Count' }))
      expect(await send(r.context, NO_CHANGE)).toEqual({
        ok: false,
        text: 'The wish changed the target product, but the reply tags no change "game".',
      })
    },
    TRY_TEST_MS,
  )

  it(
    'counts a try view that the wish wrote again after the removal',
    async () => {
      const r = await prepare()
      await ok(writeView(r.context, TRY_VIEW))
      await ok(removeView(r.context, { target: 'workbench', name: 'TryCompare' }))
      await ok(writeView(r.context, TRY_VIEW))
      expect(await send(r.context, NO_CHANGE)).toEqual(WORKBENCH_NOT_TAGGED)
    },
    TRY_TEST_MS,
  )
})
