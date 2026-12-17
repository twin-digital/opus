import { describe, expect, it } from 'vitest'
import { scrubNote } from './scrub-notes.js'

const CRITERIA = 'fake private alpha beta gamma delta epsilon'

describe('scrubNote', () => {
  it('replaces a run of 5 words of the criteria and keeps the rest', () => {
    expect(scrubNote('Good edge. Fake, PRIVATE alpha beta gamma here.', CRITERIA)).toBe('Good edge. [removed] here.')
  })
  it('keeps a 4-word overlap', () => {
    const note = 'The fake private alpha beta shows.'
    expect(scrubNote(note, CRITERIA)).toBe(note)
  })
  it('keeps a clean note', () => {
    expect(scrubNote('The ship is clear.', CRITERIA)).toBe('The ship is clear.')
  })
  it('joins overlapping runs into one mark', () => {
    expect(scrubNote('x alpha beta gamma delta epsilon y', CRITERIA)).toBe('x [removed] y')
  })
})
