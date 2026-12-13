import { describe, expect, it, vi } from 'vitest'
import { nextSeenTools, readSeenTools, SEEN_TOOLS_KEY, writeSeenTools } from './seen-tools.js'

const tool = (id: string) => ({ id, label: id })

describe('nextSeenTools', () => {
  it('sees each entity of the model at the first load and selects no tab', () => {
    expect(nextSeenTools([tool('e_a')], undefined, ['e_bar', 'e_a', 'e_late'])).toEqual({
      seen: ['e_bar', 'e_a', 'e_late'],
      select: undefined,
    })
  })

  it('selects a new tab and adds its ID', () => {
    expect(nextSeenTools([tool('e_a'), tool('e_b')], ['e_a'], ['e_a', 'e_b'])).toEqual({
      seen: ['e_a', 'e_b'],
      select: 'e_b',
    })
  })

  it('selects the last of two new tabs in the order of the tabs', () => {
    expect(nextSeenTools([tool('e_c'), tool('e_a'), tool('e_b')], ['e_a'], ['e_a', 'e_b', 'e_c'])).toEqual({
      seen: ['e_a', 'e_c', 'e_b'],
      select: 'e_b',
    })
  })

  it('drops an ID that left the model', () => {
    expect(nextSeenTools([], ['e_a', 'e_gone'], ['e_a'])).toEqual({ seen: ['e_a'], select: undefined })
  })

  it('selects a tab whose ID left and came back', () => {
    const left = nextSeenTools([], ['e_a', 'e_b'], ['e_a'])
    expect(nextSeenTools([tool('e_b')], left.seen, ['e_a', 'e_b'])).toEqual({
      seen: ['e_a', 'e_b'],
      select: 'e_b',
    })
  })

  it('does not select an entity of the first load that gets a view later', () => {
    const first = nextSeenTools([], undefined, ['e_a'])
    expect(nextSeenTools([tool('e_a')], first.seen, ['e_a'])).toEqual({ seen: ['e_a'], select: undefined })
  })

  it('keeps a seen ID that is not a tab yet', () => {
    expect(nextSeenTools([], ['e_a'], ['e_a'])).toEqual({ seen: ['e_a'], select: undefined })
  })
})

describe('readSeenTools and writeSeenTools', () => {
  it('writes the JSON array under the key and reads it back', () => {
    const items = new Map<string, string>()
    writeSeenTools({ setItem: (key, value) => void items.set(key, value) }, ['e_a', 'e_b'])
    expect(items.get('wishem.workbench.tools')).toBe('["e_a","e_b"]')
    expect(SEEN_TOOLS_KEY).toBe('wishem.workbench.tools')
    expect(readSeenTools({ getItem: (key) => items.get(key) ?? null })).toEqual(['e_a', 'e_b'])
  })

  it('gives undefined for no record', () => {
    expect(readSeenTools({ getItem: () => null })).toBeUndefined()
    expect(readSeenTools(undefined)).toBeUndefined()
  })

  it.each(['not json', '{}', '"e_a"', '7', 'null', '[1]', '["e_a",null]'])(
    'gives undefined for the value %j, which is not an array of strings',
    (text) => {
      expect(readSeenTools({ getItem: () => text })).toBeUndefined()
    },
  )

  it('does not throw for a storage that throws', () => {
    const fail = vi.fn(() => {
      throw new Error('denied')
    })
    expect(readSeenTools({ getItem: fail })).toBeUndefined()
    expect(() => {
      writeSeenTools({ setItem: fail }, ['e_a'])
    }).not.toThrow()
    expect(() => {
      writeSeenTools(undefined, ['e_a'])
    }).not.toThrow()
    expect(fail).toHaveBeenCalledTimes(2)
  })
})
