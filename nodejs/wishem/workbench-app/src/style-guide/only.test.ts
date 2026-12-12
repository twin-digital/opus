import { describe, expect, it } from 'vitest'
import { parseOnly, shows } from './only.js'

describe('parseOnly', () => {
  it('gives no entry when the address has no parameter only', () => {
    expect(parseOnly('')).toEqual([])
    expect(parseOnly('?only=')).toEqual([])
    expect(parseOnly('?other=tokens')).toEqual([])
  })

  it('reads each ID, with its theme when the ID has one', () => {
    expect(parseOnly('?only=tokens, components-long-lists-dark,principles-light')).toEqual([
      { name: 'tokens' },
      { name: 'components-long-lists', theme: 'dark' },
      { name: 'principles', theme: 'light' },
    ])
  })
})

describe('shows', () => {
  it('draws each scope when the list is empty', () => {
    expect(shows([], 'tokens', 'light')).toBe(true)
    expect(shows([], 'components-forms', 'dark')).toBe(true)
  })

  it('draws a named section in each theme, and no other section', () => {
    const only = parseOnly('?only=tokens')
    expect(shows(only, 'tokens', 'light')).toBe(true)
    expect(shows(only, 'tokens', 'dark')).toBe(true)
    expect(shows(only, 'typography', 'light')).toBe(false)
    expect(shows(only, 'components', 'light')).toBe(false)
    expect(shows(only, 'components-forms', 'light')).toBe(false)
  })

  it('draws only the named theme of an entry with a theme', () => {
    const only = parseOnly('?only=tokens-dark')
    expect(shows(only, 'tokens', 'dark')).toBe(true)
    expect(shows(only, 'tokens', 'light')).toBe(false)
  })

  it('draws the section of a named group, and no other group', () => {
    const only = parseOnly('?only=components-forms-dark')
    expect(shows(only, 'components', 'dark')).toBe(true)
    expect(shows(only, 'components', 'light')).toBe(false)
    expect(shows(only, 'components-forms', 'dark')).toBe(true)
    expect(shows(only, 'components-forms', 'light')).toBe(false)
    expect(shows(only, 'components-panels', 'dark')).toBe(false)
  })

  it('draws each group of a named section', () => {
    const only = parseOnly('?only=components-light')
    expect(shows(only, 'components-forms', 'light')).toBe(true)
    expect(shows(only, 'components-views', 'light')).toBe(true)
    expect(shows(only, 'components-views', 'dark')).toBe(false)
  })

  it('does not draw a group whose name only starts with the text of the entry', () => {
    expect(shows(parseOnly('?only=components-form'), 'components-forms', 'light')).toBe(false)
    expect(shows(parseOnly('?only=component'), 'components', 'light')).toBe(false)
  })

  it('does not draw a group whose ID starts with the ID of the group of the entry', () => {
    const menu = parseOnly('?only=components-menu')
    expect(shows(menu, 'components-menu', 'light')).toBe(true)
    expect(shows(menu, 'components-menu-button', 'light')).toBe(false)
    const button = parseOnly('?only=components-menu-button-dark')
    expect(shows(button, 'components-menu-button', 'dark')).toBe(true)
    expect(shows(button, 'components-menu', 'dark')).toBe(false)
    expect(shows(button, 'components', 'dark')).toBe(true)
  })
})
