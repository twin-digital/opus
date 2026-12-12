import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkRequest } from './check.js'
import { run, useWorlds } from './test-world.js'

useWorlds()

const piece_b = ['ott', 'orr']
const base = { start: { piece_b }, before: {}, after: {} }
const messages = (result: { failures: { message: string }[] }) => result.failures.map((f) => f.message).join('\n')

describe('checkRequest', () => {
  it('fails with a message for a rule that is not known', () => {
    const result = run(base, [{ rule: 'sparkle', piece: 'piece_b' }])
    expect(result.pass).toBe(false)
    expect(result.failures).toEqual([{ rule: 'sparkle', message: 'the rule sparkle is not known' }])
  })

  it('fails with a message for a rule name of the object prototype', () => {
    expect(run(base, [{ rule: 'constructor' }]).failures[0]?.message).toContain('not known')
  })

  it('fails with a message for a missing value', () => {
    const result = run(base, [{ rule: 'mirror', piece: 'piece_b' }])
    expect(messages(result)).toContain('"half"')
  })

  it('fails with a message for a piece name that is a path', () => {
    const result = run(base, [{ rule: 'equals', piece: '../piece_b', state: 'start' }])
    expect(messages(result)).toContain('"piece"')
  })

  it('fails with a message for a missing file', () => {
    const result = run(base, [{ rule: 'equals', piece: 'piece_c', state: 'start' }])
    expect(result.pass).toBe(false)
    expect(messages(result)).toContain('piece_c is missing')
  })

  it('fails with a message for a file that is not a PNG', () => {
    const text = new TextEncoder().encode('not a picture')
    const result = run({ ...base, after: { piece_b: text } }, [{ rule: 'equals', piece: 'piece_b', state: 'start' }])
    expect(result.pass).toBe(false)
    expect(messages(result)).toContain('not a PNG file')
  })

  it('fails with a message for an empty file', () => {
    const result = run({ ...base, after: { piece_b: new Uint8Array() } }, [
      { rule: 'equals', piece: 'piece_b', state: 'start' },
    ])
    expect(messages(result)).toContain('not a PNG file')
  })

  it('fails with a message when a folder does not exist', () => {
    const result = checkRequest({
      startDir: '/nonexistent-a',
      beforeDir: '/nonexistent-b',
      afterDir: '/nonexistent-c',
      request: { rules: [{ rule: 'general', palette: ['#222222'] }] },
    })
    expect(result.pass).toBe(false)
    expect(messages(result)).toContain('cannot be read')
    expect(existsSync('/nonexistent-a')).toBe(false)
  })

  it('fails with a message when the request has no rules', () => {
    const result = checkRequest({ startDir: '', beforeDir: '', afterDir: '', request: { rules: [] } })
    expect(result).toEqual({
      pass: false,
      damage: false,
      failures: [{ rule: 'request', message: 'the request has no list of rules' }],
    })
    const wrong = checkRequest({ startDir: '', beforeDir: '', afterDir: '', request: {} as never })
    expect(wrong.pass).toBe(false)
  })

  it('gathers the failures of all rules, and the damage of any rule', () => {
    const rules = [
      { rule: 'mirror', piece: 'piece_b', half: 'left' },
      { rule: 'equals', piece: 'piece_b', state: 'start' },
    ]
    const result = run({ ...base, after: { piece_b: ['ovv', 'orr'] } }, rules)
    expect(result.failures.map((f) => f.rule)).toEqual(['mirror', 'mirror', 'equals'])
    expect(result.damage).toBe(true)
  })

  it('passes when each rule passes', () => {
    const rules = [{ rule: 'equals', piece: 'piece_b', state: 'start' }]
    expect(run(base, rules)).toEqual({ pass: true, damage: false, failures: [] })
  })
})
