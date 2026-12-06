import { describe, expect, it } from 'vitest'
import { checkBody } from './check-body.js'

const valid = { description: 'a green slime', image_size: { width: 64, height: 64 } }
const check = (body: unknown) => checkBody(JSON.stringify(body))
const withSize = (width: unknown, height: unknown, extra: Record<string, unknown> = {}) =>
  check({ ...valid, image_size: { width, height }, ...extra })

const invalid = (loc: string[]) => ({ loc, msg: 'Not a valid value.', type: 'value_error' })

describe('checkBody', () => {
  it('accepts a valid body and returns the parsed value', () => {
    expect(check(valid)).toEqual({ body: valid, problem: null })
  })

  it('accepts no_background and seed, also seed null', () => {
    expect(check({ ...valid, no_background: true, seed: 5 }).problem).toBeNull()
    expect(check({ ...valid, no_background: false, seed: null }).problem).toBeNull()
  })

  it('refuses text that is not JSON and returns the text', () => {
    expect(checkBody('not json')).toEqual({
      body: 'not json',
      problem: { loc: ['body'], msg: 'Body is not JSON.', type: 'json_invalid' },
    })
  })

  it.each([[[]], ['text'], [5], [null]])('refuses JSON that is not an object: %j', (value) => {
    expect(check(value).problem).toEqual({
      loc: ['body'],
      msg: 'Body is not an object.',
      type: 'model_attributes_type',
    })
  })

  it('reports a missing description before a missing image_size', () => {
    expect(check({}).problem).toEqual({ loc: ['body', 'description'], msg: 'Field required', type: 'missing' })
  })

  it('reports a missing image_size', () => {
    expect(check({ description: 'x' }).problem).toEqual({
      loc: ['body', 'image_size'],
      msg: 'Field required',
      type: 'missing',
    })
  })

  it('reports a missing description before an unknown key', () => {
    expect(check({ image_size: valid.image_size, style: 'x' }).problem?.loc).toEqual(['body', 'description'])
    expect(check({ style: 'x' }).problem?.type).toBe('missing')
  })

  it.each([[''], [5], [null]])('refuses a description that is not a string with a character: %j', (description) => {
    expect(check({ ...valid, description }).problem).toEqual(invalid(['body', 'description']))
  })

  it.each([[null], ['x'], [[]], [5]])('refuses an image_size that is not an object: %j', (image_size) => {
    expect(check({ ...valid, image_size }).problem).toEqual(invalid(['body', 'image_size']))
  })

  it('refuses an image_size with a missing or an extra key', () => {
    expect(check({ ...valid, image_size: { width: 64 } }).problem).toEqual(invalid(['body', 'image_size']))
    expect(check({ ...valid, image_size: { width: 64, height: 64, depth: 4 } }).problem).toEqual(
      invalid(['body', 'image_size']),
    )
  })

  it.each([[1000], [62], [12], [772], [64.5], ['64'], [null]])('refuses the width %j', (width) => {
    expect(withSize(width, 64).problem).toEqual(invalid(['body', 'image_size', 'width']))
  })

  it.each([[1000], [62], [12], [772], [64.5], ['64'], [null]])('refuses the height %j', (height) => {
    expect(withSize(64, height).problem).toEqual(invalid(['body', 'image_size', 'height']))
  })

  it('reports width before height', () => {
    expect(withSize(1000, 1000).problem?.loc).toEqual(['body', 'image_size', 'width'])
  })

  it('accepts the side limits 16 and 768 when the area fits', () => {
    expect(withSize(16, 16).problem).toBeNull()
    expect(withSize(768, 340).problem).toBeNull()
    expect(withSize(340, 768).problem).toBeNull()
  })

  it('refuses an area over 512 by 512, accepts 512 by 512', () => {
    expect(withSize(512, 512).problem).toBeNull()
    expect(withSize(516, 512).problem).toEqual(invalid(['body', 'image_size']))
  })

  it('needs width equal to height when a side is below 32', () => {
    expect(withSize(16, 32).problem).toEqual(invalid(['body', 'image_size']))
    expect(withSize(32, 28).problem).toEqual(invalid(['body', 'image_size']))
    expect(withSize(28, 28).problem).toBeNull()
  })

  it('applies the area limits to 31 by 33 (refused) and 32 by 32 (accepted)', () => {
    // 31 and 33 are not multiples of 4, so 28 by 36 stands for a side below 32 with a different other side.
    expect(withSize(31, 33).problem).toEqual(invalid(['body', 'image_size', 'width']))
    expect(withSize(28, 36).problem).toEqual(invalid(['body', 'image_size']))
    expect(withSize(32, 32).problem).toBeNull()
  })

  it('refuses no_background that is not a boolean', () => {
    expect(check({ ...valid, no_background: 'yes' }).problem).toEqual(invalid(['body', 'no_background']))
  })

  it('needs an area of at most 65536 for no_background true', () => {
    expect(withSize(256, 256, { no_background: true }).problem).toBeNull()
    expect(withSize(300, 300, { no_background: true }).problem).toEqual(invalid(['body', 'no_background']))
    expect(withSize(300, 300, { no_background: false }).problem).toBeNull()
  })

  it.each([[1.5], ['5'], [true]])('refuses a seed that is not an integer or null: %j', (seed) => {
    expect(check({ ...valid, seed }).problem).toEqual(invalid(['body', 'seed']))
  })

  it('refuses an unknown key', () => {
    expect(check({ ...valid, style: 'x' }).problem).toEqual({
      loc: ['body', 'style'],
      msg: 'Extra inputs are not permitted',
      type: 'extra_forbidden',
    })
  })

  it('reports a value problem before an unknown key', () => {
    expect(check({ ...valid, seed: 'a', style: 'x' }).problem?.loc).toEqual(['body', 'seed'])
  })

  it('returns the first problem only', () => {
    const { problem } = withSize(1000, 1000, { seed: 'a', style: 'x' })
    expect(problem).toEqual(invalid(['body', 'image_size', 'width']))
  })
})
