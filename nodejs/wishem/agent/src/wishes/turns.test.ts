import { describe, expect, it } from 'vitest'
import { TURN_COUNT, TURN_TEXT_LIMIT, lastTurns, turnReply } from './turns.js'
import type { AgentPart, WishEntry } from './index.js'

const entry = (n: number, extra: Partial<WishEntry> = {}): WishEntry => ({
  wish: `wish-${String(n)}`,
  text: `text ${String(n)}`,
  place: { kind: 'wish-box' },
  seq: n,
  status: 'done',
  tools: [],
  changes: 0,
  ...extra,
})

const part = (wishes: WishEntry[]): AgentPart => ({ wishes, used: [] })

describe('the constants', () => {
  it('gives 6 turns of 2000 characters', () => {
    expect(TURN_COUNT).toBe(6)
    expect(TURN_TEXT_LIMIT).toBe(2000)
  })
})

describe('lastTurns', () => {
  it('gives no turn for a part with no wish', () => {
    expect(lastTurns(part([]))).toEqual([])
  })

  it('gives the entries 3 to 8 of 8 ended entries, oldest first', () => {
    const wishes = Array.from({ length: 8 }, (_, i) => entry(i + 1, { reply: `reply ${String(i + 1)}` }))
    expect(lastTurns(part(wishes))).toEqual(
      [3, 4, 5, 6, 7, 8].map((n) => ({ wish: `text ${String(n)}`, reply: `reply ${String(n)}` })),
    )
  })

  it('skips an entry that runs or stops', () => {
    const wishes = [
      entry(1, { reply: 'a' }),
      entry(2, { status: 'stopping' }),
      entry(3, { status: 'running' }),
      entry(4, { status: 'failed', problem: { code: 'failed', message: 'Broken.' } }),
    ]
    expect(lastTurns(part(wishes))).toEqual([
      { wish: 'text 1', reply: 'a' },
      { wish: 'text 4', reply: 'The wish failed: Broken.' },
    ])
  })

  it('cuts a long text of the wish to 1999 characters and an ellipsis', () => {
    const turns = lastTurns(part([entry(1, { text: 'a'.repeat(2500), reply: 'r' })]))
    expect(turns[0]?.wish).toBe(`${'a'.repeat(1999)}…`)
  })

  it('cuts a long reply', () => {
    const turns = lastTurns(part([entry(1, { reply: 'b'.repeat(2001) })]))
    expect(turns[0]?.reply).toBe(`${'b'.repeat(1999)}…`)
  })

  it('keeps a text of exactly 2000 characters', () => {
    const text = 'a'.repeat(2000)
    expect(lastTurns(part([entry(1, { text, reply: text })]))).toEqual([{ wish: text, reply: text }])
  })

  it('does not split a surrogate pair at the cut', () => {
    const text = `${'a'.repeat(1998)}😀${'b'.repeat(10)}`
    const turns = lastTurns(part([entry(1, { text, reply: 'r' })]))
    expect(turns[0]?.wish).toBe(`${'a'.repeat(1998)}…`)
  })
})

describe('turnReply', () => {
  const answer = (extra: Partial<NonNullable<WishEntry['answer']>> = {}) => ({
    text: 'The color fill flickers.',
    changes: [{ target: 'product' as const, text: 'Color flickers.' }],
    assumptions: [],
    ...extra,
  })

  it('gives the text, a tagged line for each change, and the note of an undo', () => {
    expect(turnReply(entry(1, { answer: answer(), reply: 'ignored', undone: 5 }))).toBe(
      'The color fill flickers.\n[game] Color flickers.\nThe designer undid this wish.',
    )
  })

  it('tags a change of the workbench', () => {
    const changes = [
      { target: 'product' as const, text: 'a' },
      { target: 'workbench' as const, text: 'b' },
    ]
    expect(turnReply(entry(1, { answer: answer({ changes }) }))).toBe(
      'The color fill flickers.\n[game] a\n[workbench] b',
    )
  })

  it('gives a line of assumptions', () => {
    expect(
      turnReply(entry(1, { answer: answer({ changes: [], assumptions: ['Two times a second.', 'Warm.'] }) })),
    ).toBe('The color fill flickers.\nAssumptions: Two times a second.; Warm.')
  })

  it('gives the reply when there is no answer', () => {
    expect(turnReply(entry(1, { reply: 'Done.' }))).toBe('Done.')
  })

  it('gives the problem of a failed entry with no reply', () => {
    const problem = { code: 'not-logged-in' as const, message: 'The Claude command is not logged in.' }
    expect(turnReply(entry(1, { status: 'failed', problem }))).toBe(
      'The wish failed: The Claude command is not logged in.',
    )
  })

  it('gives the problem of a stopped entry with the problem of the time limit', () => {
    const problem = { code: 'time' as const, message: 'The wish ran too long.' }
    expect(turnReply(entry(1, { status: 'stopped', problem }))).toBe('The wish stopped: The wish ran too long.')
  })

  it('adds the line of the designer to a stopped entry with no problem', () => {
    expect(turnReply(entry(1, { status: 'stopped', reply: 'Partly.' }))).toBe(
      'Partly.\nThe designer stopped this wish.',
    )
    expect(turnReply(entry(1, { status: 'stopped' }))).toBe('The designer stopped this wish.')
  })

  it('gives an empty text for an entry with no reply and no problem', () => {
    expect(turnReply(entry(1))).toBe('')
  })

  it('gives an empty text for an entry that runs', () => {
    expect(turnReply(entry(1, { status: 'running' }))).toBe('')
  })

  it('gives the note of an undo with no other text', () => {
    expect(turnReply(entry(1, { undone: 3 }))).toBe('The designer undid this wish.')
  })
})
