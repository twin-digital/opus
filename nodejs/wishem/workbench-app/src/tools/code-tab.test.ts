import { describe, expect, it } from 'vitest'
import { clearCodeTab, CODE_TAB_KEY, readCodeTab, writeCodeTab } from './code-tab.js'

const store = (): Storage => {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => {
      map.clear()
    },
    getItem: (key) => map.get(key) ?? null,
    key: (index) => Array.from(map.keys()).at(index) ?? null,
    removeItem: (key) => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('the key wishem.codeTab', () => {
  it('is named wishem.codeTab', () => {
    expect(CODE_TAB_KEY).toBe('wishem.codeTab')
  })

  it('writes and reads each member', () => {
    const storage = store()
    const value = {
      target: 'product',
      type: 'ct_1',
      file: 'views/Player.tsx',
      status: 'Made scripts/Player.ts.',
      pending: { kind: 'view', path: 'views/Player.tsx' },
    } as const
    writeCodeTab(storage, value)
    expect(readCodeTab(storage)).toEqual(value)
  })

  it('writes and reads the focus, and refuses a focus that is not text', () => {
    const storage = store()
    const value = { target: 'product', type: 'ct_1', file: 'views/Player.tsx', focus: 'views/Player.tsx' } as const
    writeCodeTab(storage, value)
    expect(readCodeTab(storage)).toEqual(value)
    storage.setItem(CODE_TAB_KEY, JSON.stringify({ ...value, focus: 5 }))
    expect(readCodeTab(storage)).toBeUndefined()
  })

  it('reads a pending prop map', () => {
    const storage = store()
    const value = {
      target: 'product',
      type: 'ct_1',
      pending: { kind: 'props', path: 'views/Player.view.json', fields: ['f_1'] },
    } as const
    writeCodeTab(storage, value)
    expect(readCodeTab(storage)).toEqual(value)
  })

  it('removes the key', () => {
    const storage = store()
    writeCodeTab(storage, { target: 'workbench', type: 'ct_1' })
    clearCodeTab(storage)
    expect(storage.getItem(CODE_TAB_KEY)).toBeNull()
    expect(readCodeTab(storage)).toBeUndefined()
  })

  it.each([
    ['text that is not JSON', 'x{'],
    ['a value that is not an object', '[]'],
    ['a wrong target', JSON.stringify({ target: 'other', type: 'a' })],
    ['a missing type', JSON.stringify({ target: 'product' })],
    ['a file that is not text', JSON.stringify({ target: 'product', type: 'a', file: 3 })],
    ['a pending of a wrong kind', JSON.stringify({ target: 'product', type: 'a', pending: { kind: 'x', path: 'p' } })],
    [
      'a props pending with no list of fields',
      JSON.stringify({ target: 'product', type: 'a', pending: { kind: 'props', path: 'p' } }),
    ],
  ])('reads nothing for %s', (_name, text) => {
    const storage = store()
    storage.setItem(CODE_TAB_KEY, text)
    expect(readCodeTab(storage)).toBeUndefined()
  })

  it('does not fail when the storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('no')
      },
      setItem: () => {
        throw new Error('no')
      },
      removeItem: () => {
        throw new Error('no')
      },
    } as unknown as Storage
    expect(readCodeTab(broken)).toBeUndefined()
    expect(() => {
      writeCodeTab(broken, { target: 'product', type: 'a' })
      clearCodeTab(broken)
    }).not.toThrow()
    expect(readCodeTab(undefined)).toBeUndefined()
  })
})
