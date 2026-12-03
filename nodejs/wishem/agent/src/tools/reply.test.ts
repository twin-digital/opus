import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { connect, sampleProductModel, SET_COUNT, startFixture, toolContext } from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { ANSWER_LIMITS, isWishAnswer, TAG_OF } from '../wishes/answer.js'
import type { WishAnswer } from '../wishes/answer.js'
import { SESSION_CLOSED } from './change.js'
import { addComponentType } from './definitions.js'
import { setField } from './entities.js'
import { reply } from './reply.js'
import { replySchema } from './schemas.js'
import type { ToolContext } from './types.js'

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

/** A context whose `setAnswer` keeps the answers in a list. */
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

describe('replySchema', () => {
  const ok = { text: 'a', changes: [], assumptions: [] }
  const repeat = (length: number) => 'a'.repeat(length)
  const accepts = (value: unknown) => replySchema.safeParse(value).success

  it('accepts each value at its limit', () => {
    expect(
      accepts({
        text: repeat(ANSWER_LIMITS.text),
        changes: Array.from({ length: ANSWER_LIMITS.changes }, () => ({
          target: 'product',
          text: repeat(ANSWER_LIMITS.changeText),
        })),
        assumptions: Array.from({ length: ANSWER_LIMITS.assumptions }, () => repeat(ANSWER_LIMITS.assumptionText)),
      }),
    ).toBe(true)
  })

  it.each([
    ['an empty text', { ...ok, text: '' }],
    ['a text over the limit', { ...ok, text: repeat(ANSWER_LIMITS.text + 1) }],
    [
      'too many changes',
      { ...ok, changes: Array.from({ length: ANSWER_LIMITS.changes + 1 }, () => ({ target: 'product', text: 'a' })) },
    ],
    ['an empty change text', { ...ok, changes: [{ target: 'product', text: '' }] }],
    [
      'a change text over the limit',
      { ...ok, changes: [{ target: 'product', text: repeat(ANSWER_LIMITS.changeText + 1) }] },
    ],
    ['a target that is not known', { ...ok, changes: [{ target: 'game', text: 'a' }] }],
    ['21 assumptions', { ...ok, assumptions: Array.from({ length: ANSWER_LIMITS.assumptions + 1 }, () => 'a') }],
    ['an empty assumption', { ...ok, assumptions: [''] }],
    ['an assumption over the limit', { ...ok, assumptions: [repeat(ANSWER_LIMITS.assumptionText + 1)] }],
  ])('refuses %s', (_name, value) => {
    expect(accepts(value)).toBe(false)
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
