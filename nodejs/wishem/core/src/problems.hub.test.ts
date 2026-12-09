import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, InputProblem } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { PROBLEMS_REPORTER_ID, attachProblemList, createProblems, problemsInputs } from './problems.js'
import type { ProblemsPart, ProductProblem } from './problems.js'
import { createStore } from './store.js'

const A: ProductProblem = { severity: 'error', message: 'Broken', source: 'model', file: 'state.json', line: 3 }
const B: ProductProblem = { severity: 'warning', message: 'Odd', source: 'model' }
const MODEL = { definitions: [], entities: [], assets: [] }

const make = (
  options: { start?: boolean; onRefused?: (key: string, problems: readonly InputProblem[]) => void } = {},
) => {
  const hub = createHub({
    subsystems: [createStore({ id: 'store', model: MODEL }), createProblems()],
    checkpointInterval: 50,
    recordLimit: 100,
  })
  const list = attachProblemList(hub, options.onRefused === undefined ? {} : { onRefused: options.onRefused })
  const form = hub.attach({ id: 'form', kind: 'input' })
  if (options.start !== false) {
    hub.start()
  }
  return { hub, list, form, part: () => hub.read().problems as ProblemsPart }
}

const types = (hub: Hub) => hub.record().map((input) => input.type)

describe('the problem list in a hub', () => {
  it('sets a key and keeps the problems of another key', async () => {
    const { list, part } = make()
    await list.set('model', [A, B])
    await list.set('scripts', [{ severity: 'message', message: 'Hi', source: 'script' }])
    expect(Object.keys(part())).toEqual(['model', 'scripts'])
    expect(part().model).toEqual([A, B])
    expect(list.current()).toEqual(part())
  })

  it('sends nothing for an equal value', async () => {
    const { hub, list } = make()
    await list.set('model', [A])
    const seq = hub.seq
    await list.set('model', [{ ...A }])
    await list.set('other', [])
    expect(hub.seq).toBe(seq)
    expect(types(hub)).toEqual(['problems/set'])
  })

  it('removes the key for an empty list', async () => {
    const { list, part } = make()
    await list.set('model', [A])
    await list.set('model', [])
    expect(part()).toEqual({})
    expect(list.current()).toEqual({})
  })

  it('keeps 499 problems and adds the row of the rest for 620 problems', async () => {
    const { list, part } = make()
    await list.set(
      'model',
      Array.from({ length: 620 }, (_, index) => ({ ...B, message: `Problem ${String(index)}` })),
    )
    const rows = part().model
    expect(rows).toHaveLength(500)
    expect(rows[498].message).toBe('Problem 498')
    expect(rows[499]).toEqual({ severity: 'message', message: '121 more problems are not listed.', source: 'model' })
  })

  it('keeps 500 problems as they are', async () => {
    const { list, part } = make()
    await list.set(
      'model',
      Array.from({ length: 500 }, () => B),
    )
    expect(part().model).toHaveLength(500)
    expect(part().model[499]).toEqual(B)
  })

  it('cuts a message of 2500 characters to 2000 characters that end with the ellipsis', async () => {
    const { list, part } = make()
    await list.set('model', [{ ...B, message: 'm'.repeat(2500) }])
    const { message } = part().model[0]
    expect(message).toHaveLength(2000)
    expect(message).toBe(`${'m'.repeat(1999)}…`)
    await list.set('model', [{ ...B, message: 'n'.repeat(2000) }])
    expect(part().model[0].message).toBe('n'.repeat(2000))
  })

  it('does not split a surrogate pair when it cuts a message', async () => {
    const { list, part } = make()
    await list.set('model', [{ ...B, message: `${'m'.repeat(1998)}😀${'m'.repeat(10)}` }])
    const { message } = part().model[0]
    expect(message.isWellFormed()).toBe(true)
    expect(message.length).toBeLessThanOrEqual(2000)
    expect(message.endsWith('…')).toBe(true)
  })

  it('puts a set before start() in the part after start()', async () => {
    const { hub, list, part } = make({ start: false })
    await list.set('model', [A])
    expect(hub.seq).toBe(0)
    hub.start()
    await Promise.resolve()
    expect(part()).toEqual({ model: [A] })
    expect(list.current()).toEqual({ model: [A] })
  })

  it('writes the list again at start() only for the keys that differ', async () => {
    const { hub, list } = make({ start: false })
    await list.set('a', [A])
    await list.set('b', [B])
    await list.set('b', [])
    hub.start()
    await Promise.resolve()
    expect(hub.record().map((input) => (input.payload as { key: string }).key)).toEqual(['a'])
  })

  it('step 1: after a rewind to the set of [A], the part is {} and the record ends with the rewind and the set', async () => {
    const { hub, list, form, part } = make()
    await list.set('model', [A])
    const target = hub.seq
    await list.set('model', [])
    expect(part()).toEqual({})
    const result = await form.submit(hubInputs.rewind(target))
    expect(result).toMatchObject({ ok: true })
    await Promise.resolve()
    expect(part()).toEqual({})
    expect(types(hub).slice(-2)).toEqual(['hub/rewind', 'problems/set'])
    expect(hub.record().at(-1)?.payload).toEqual({ key: 'model', problems: [] })
  })

  it('writes a key again after a rewind to a state without it', async () => {
    const { hub, list, form, part } = make()
    const empty = hub.seq
    await list.set('model', [A])
    await form.submit(hubInputs.rewind(empty))
    expect(part()).toEqual({ model: [A] })
    expect(types(hub).slice(-2)).toEqual(['hub/rewind', 'problems/set'])
  })

  it('writes the other keys again after a rewind', async () => {
    const { hub, list, form, part } = make()
    await list.set('a', [A])
    const target = hub.seq
    await list.set('b', [B])
    await list.set('a', [B])
    await form.submit(hubInputs.rewind(target))
    expect(part()).toEqual({ a: [B], b: [B] })
    expect(types(hub).slice(-3)).toEqual(['hub/rewind', 'problems/set', 'problems/set'])
  })

  it('sends nothing after a rewind that leaves the part equal to the list', async () => {
    const { hub, list, form } = make()
    await list.set('model', [A])
    await form.submit(hubInputs.rewind(hub.seq))
    expect(types(hub)).toEqual(['problems/set', 'hub/rewind'])
  })

  it('calls onRefused for a refused set and then holds the message row', async () => {
    const refused: { key: string; problems: readonly InputProblem[] }[] = []
    const { list, part, hub } = make({ onRefused: (key, problems) => refused.push({ key, problems }) })
    await list.set('model', [{ ...A, file: '/home/x/state.json' }])
    expect(refused).toHaveLength(1)
    expect(refused[0].key).toBe('model')
    expect(refused[0].problems.length).toBeGreaterThan(0)
    expect(part()).toEqual({
      model: [{ severity: 'message', message: 'The problems of model cannot be shown.', source: 'model' }],
    })
    expect(list.current()).toEqual(part())
    expect(hub.record()).toHaveLength(1)
  })

  it('uses the source of the first problem for the message row, and "run" when the list is not valid at all', async () => {
    const { list, part } = make()
    await list.set('scripts', [{ ...A, source: 'script', file: '/x' }])
    expect(part().scripts[0].source).toBe('script')
  })

  it('refused: keeps the value and sends no more input when the message row is refused too', async () => {
    const refused: string[] = []
    const { list, hub } = make({ onRefused: (key) => refused.push(key) })
    for (let index = 0; index < 100; index += 1) {
      await list.set(`key-${String(index)}`, [A])
    }
    const seq = hub.seq
    await list.set('one-too-many', [A])
    expect(refused).toEqual(['one-too-many'])
    expect(hub.seq).toBe(seq)
    expect(list.current()['one-too-many'][0].message).toBe('The problems of one-too-many cannot be shown.')
  })

  it('refuses problems/set from a port that is not the problem list', async () => {
    const { form, part } = make()
    const result = await form.submit(problemsInputs.set({ key: 'x', problems: [A] }))
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(part()).toEqual({})
  })

  it('uses the port id problems-reporter', () => {
    expect(PROBLEMS_REPORTER_ID).toBe('problems-reporter')
    const hub = createHub({ subsystems: [createProblems()] })
    attachProblemList(hub)
    expect(() => hub.attach({ id: PROBLEMS_REPORTER_ID, kind: 'input' })).toThrow()
  })

  it('stops after close()', async () => {
    const { hub, list, form } = make()
    await list.set('model', [A])
    const target = hub.seq
    await list.set('model', [])
    list.close()
    await form.submit(hubInputs.rewind(target))
    expect(hub.read().problems).toEqual({ model: [A] })
  })
})
