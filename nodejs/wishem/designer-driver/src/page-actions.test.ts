import { describe, expect, it } from 'vitest'
import {
  clickProblem,
  countShownErrors,
  createWaitClock,
  replyResult,
  scopeProblem,
  scopeSelector,
} from './page-actions.js'

describe('replyResult', () => {
  const base = { text: 'Describe it', reply: 'One sentence.', now: new Date('2026-12-11T10:00:00.000Z') }

  it('prints the reply and the seconds, exit code 0, and gives the wish log line', () => {
    const { result, line } = replyResult({ ...base, seconds: 12, waitedSeconds: 0, limit: 900, timedOut: false })
    expect(result).toEqual({ exitCode: 0, out: 'One sentence.\nwait-reply: 12 s\n' })
    expect(line).toEqual({
      at: '2026-12-11T10:00:00.000Z',
      text: 'Describe it',
      seconds: 12,
      waitedSeconds: 0,
      timedOut: false,
      reply: 'One sentence.',
    })
  })

  it('prints the limit, exit code 2, and timedOut: true at the limit', () => {
    const { result, line } = replyResult({ ...base, seconds: 5, waitedSeconds: 0, limit: 5, timedOut: true })
    expect(result).toEqual({ exitCode: 2, out: 'One sentence.\nwait-reply: limit 5 s\n' })
    expect(line.timedOut).toBe(true)
    expect(line.seconds).toBe(5)
  })

  it('gives an empty text when no wish was sent in the session', () => {
    expect(
      replyResult({ ...base, text: undefined, seconds: 1, waitedSeconds: 0, limit: 9, timedOut: false }).line.text,
    ).toBe('')
  })
})

describe('clickProblem', () => {
  it('says that no control has the name', () => {
    expect(clickProblem('Run', [])).toBe('click: no control has the name "Run"')
  })

  it('says how many controls have the name', () => {
    expect(clickProblem('Save', [{ enabled: true }, { enabled: true }, { enabled: false }])).toBe(
      'click: 3 controls have the name "Save"; use --in',
    )
    expect(clickProblem('Save', [{ enabled: true }, { enabled: true }])).toBe(
      'click: 2 controls have the name "Save"; use --in',
    )
  })

  it('says that the one control is not enabled', () => {
    expect(clickProblem('Run', [{ enabled: false }])).toBe('click: the control "Run" is not enabled')
  })

  it('gives no problem for one enabled control', () => {
    expect(clickProblem('Run', [{ enabled: true }])).toBeUndefined()
  })
})

describe('countShownErrors', () => {
  const root = (visible: boolean[]) => ({
    querySelectorAll: (selector: string) =>
      selector === 'aside [data-shown-error]' ? visible.map((v) => ({ checkVisibility: () => v })) : [],
  })

  it('counts only the visible elements', () => {
    expect(countShownErrors({ dockSelector: 'aside', root: root([false, true, true]) })).toBe(2)
  })

  it('counts 0 when each element is hidden', () => {
    expect(countShownErrors({ dockSelector: 'aside', root: root([false]) })).toBe(0)
  })
})

describe('scopeSelector', () => {
  it('escapes the double quote and the backslash', () => {
    expect(scopeSelector('a"b\\c')).toBe('[aria-label="a\\"b\\\\c"]')
  })
})

describe('scopeProblem', () => {
  it('says how many elements have the name', () => {
    expect(scopeProblem('Panel', 2)).toBe('click: 2 elements have the name "Panel"')
  })

  it('gives no problem for 0 or 1 element', () => {
    expect(scopeProblem('Panel', 0)).toBeUndefined()
    expect(scopeProblem('Panel', 1)).toBeUndefined()
  })
})

describe('createWaitClock', () => {
  it('counts only the time of the polls that see a question wait', () => {
    const clock = createWaitClock(0)
    clock.tick(1000, false)
    clock.tick(2000, true)
    clock.tick(5000, true)
    clock.tick(6000, false)
    expect(clock.waitedMs()).toBe(4000)
  })

  it('counts nothing when no poll sees a question', () => {
    const clock = createWaitClock(0)
    clock.tick(3000, false)
    expect(clock.waitedMs()).toBe(0)
  })
})

describe('replyResult with a wait', () => {
  it('records the seconds of work and the seconds of the wait in separate fields', () => {
    const { result, line } = replyResult({
      text: 'add noise',
      reply: 'Done.',
      seconds: 20,
      waitedSeconds: 40,
      limit: 900,
      timedOut: false,
      now: new Date('2026-12-11T10:00:00.000Z'),
    })
    expect(line.seconds).toBe(20)
    expect(line.waitedSeconds).toBe(40)
    expect(result.out).toBe('Done.\nwait-reply: 20 s\n')
  })
})
