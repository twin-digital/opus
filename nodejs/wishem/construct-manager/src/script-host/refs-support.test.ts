import { describe, expect, it } from 'vitest'
import { C_GENERATOR, C_SPRITE, PROMPT, TARGET, workbenchModel } from './refs-support.js'

const fieldsOf = (prompt?: string): Record<string, unknown> | undefined =>
  workbenchModel(C_SPRITE, prompt)
    .entities.flatMap((entity) => entity.components)
    .find((component) => component.id === C_GENERATOR)?.fields

describe('workbenchModel', () => {
  it('has the field prompt only when a prompt is given', () => {
    expect(fieldsOf()).toEqual({ [TARGET]: C_SPRITE })
    expect(fieldsOf('a')).toEqual({ [TARGET]: C_SPRITE, [PROMPT]: 'a' })
    expect(fieldsOf('')).toEqual({ [TARGET]: C_SPRITE, [PROMPT]: '' })
  })
})
