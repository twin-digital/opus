import { describe, expect, it } from 'vitest'
import { sharedParts } from './shared-parts.js'

const file = 'guide.md'

describe('sharedParts', () => {
  it('returns each part with the line of its start marker and the text between the markers', () => {
    const text = [
      '# Title',
      '',
      '<!-- shared: ids -->',
      'First line.',
      '',
      'Second line.',
      '<!-- /shared -->',
      'Outside.',
      '<!-- shared: field-types -->',
      'Only line.',
      '<!-- /shared -->',
    ].join('\n')
    const parts = sharedParts(text, file)
    expect([...parts.keys()]).toEqual(['ids', 'field-types'])
    expect(parts.get('ids')).toEqual({ line: 3, text: 'First line.\n\nSecond line.' })
    expect(parts.get('field-types')).toEqual({ line: 9, text: 'Only line.' })
  })

  it('returns an empty map for a text with no marker', () => {
    expect(sharedParts('# Title\n\nText.\n', file).size).toBe(0)
  })

  it('reads a text with CRLF line ends', () => {
    const parts = sharedParts('<!-- shared: ids -->\r\nA\r\nB\r\n<!-- /shared -->\r\n', file)
    expect(parts.get('ids')?.text).toBe('A\nB')
  })

  it('throws for a start marker with no end marker, and names the file and the line', () => {
    expect(() => sharedParts('Text.\n<!-- shared: ids -->\nA\n', file)).toThrow(
      'guide.md:2: the shared part ids has no end marker',
    )
  })

  it('throws for an end marker with no start marker, and names the file and the line', () => {
    expect(() => sharedParts('A\n<!-- /shared -->\n', file)).toThrow('guide.md:2: the end marker has no start marker')
  })

  it('throws for a start marker inside a part, and names both lines', () => {
    const text = '<!-- shared: ids -->\nA\n<!-- shared: field-types -->\nB\n<!-- /shared -->\n<!-- /shared -->\n'
    expect(() => sharedParts(text, file)).toThrow(
      'guide.md:3: the shared part field-types starts inside the shared part ids of line 1',
    )
  })

  it('throws for a name that two parts have, and names both lines', () => {
    const text = '<!-- shared: ids -->\nA\n<!-- /shared -->\n<!-- shared: ids -->\nB\n<!-- /shared -->\n'
    expect(() => sharedParts(text, file)).toThrow('guide.md:4: the shared part ids is also in line 1')
  })

  it.each(['Ids', 'ids_two', '-ids', 'ids-', 'ids--two', 'ids two', ''])(
    'throws for the name "%s" that does not match the name rule',
    (name) => {
      expect(() => sharedParts(`<!-- shared: ${name} -->\nA\n<!-- /shared -->\n`, file)).toThrow(
        /guide\.md:1: the name of a shared part must match/,
      )
    },
  )

  it('takes a marker only when it is the whole line', () => {
    const parts = sharedParts('Text <!-- shared: ids --> text\n`<!-- /shared -->`\n', file)
    expect(parts.size).toBe(0)
  })
})
