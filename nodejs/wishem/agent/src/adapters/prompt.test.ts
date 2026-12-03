import { describe, expect, it } from 'vitest'
import { wishPrompt } from './prompt.js'
import type { WishRequest } from './types.js'

const request = (extra: Partial<WishRequest> = {}): WishRequest => ({
  wish: 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73',
  text: 'make the count faster',
  place: { kind: 'wish-box' },
  selection: [],
  turns: [],
  tools: { url: 'http://127.0.0.1:1/mcp', token: 'token' },
  systemPromptFile: '/prompt/system.md',
  ...extra,
})

describe('wishPrompt', () => {
  it('writes the place and the wish when nothing else has a value', () => {
    expect(wishPrompt(request())).toBe('The place of the wish: the wish box.\nThe wish:\nmake the count faster')
  })

  it('writes the selection as a list of IDs', () => {
    const prompt = wishPrompt(request({ selection: ['e_7c1d…', 'c_5d1f…'] }))
    expect(prompt).toContain('The selection: e_7c1d…, c_5d1f….\n')
  })

  it('writes no selection line for an empty selection', () => {
    expect(wishPrompt(request())).not.toContain('The selection')
  })

  it('writes each turn with its wish and its reply', () => {
    const prompt = wishPrompt(
      request({
        turns: [
          { wish: 'make the count faster', reply: 'The count adds 10 at each tick. [game]' },
          { wish: 'now slower', reply: 'Done.' },
        ],
      }),
    )
    expect(prompt).toContain(
      'The last turns:\n- Wish: make the count faster\n  Reply: The count adds 10 at each tick. [game]\n- Wish: now slower\n  Reply: Done.\n',
    )
  })

  it('writes no line of turns for no turns', () => {
    expect(wishPrompt(request())).not.toContain('The last turns')
  })

  it('names the panel of a component type of the product', () => {
    const prompt = wishPrompt(
      request({ place: { kind: 'component-type', target: 'product', componentType: 'ct_6af38bd9' } }),
    )
    expect(prompt.split('\n')[0]).toBe(
      'The place of the wish: the panel of the component type ct_6af38bd9 of the product.',
    )
  })

  it('names the panel of a component type of the workbench', () => {
    const prompt = wishPrompt(
      request({ place: { kind: 'component-type', target: 'workbench', componentType: 'ct_a' } }),
    )
    expect(prompt.split('\n')[0]).toBe('The place of the wish: the panel of the component type ct_a of the workbench.')
  })

  it('writes the lines in the order place, selection, turns, wish', () => {
    const prompt = wishPrompt(
      request({ selection: ['e_1'], turns: [{ wish: 'a', reply: 'b' }], text: 'line one\nline two' }),
    )
    expect(prompt).toBe(
      [
        'The place of the wish: the wish box.',
        'The selection: e_1.',
        'The last turns:',
        '- Wish: a',
        '  Reply: b',
        'The wish:',
        'line one\nline two',
      ].join('\n'),
    )
  })
})
