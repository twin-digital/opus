import { describe, expect, it } from 'vitest'
import { fillProblem, readUntil, sameValue } from './page-controls.js'

describe('fillProblem', () => {
  it('says that no control has the name', () => {
    expect(fillProblem('Name', [])).toBe('no control has the name "Name"')
  })

  it('says how many controls have the name', () => {
    expect(fillProblem('Name', [{ disabled: false }, { disabled: true }])).toBe(
      '2 controls have the name "Name"; use --in',
    )
  })

  it('says that the one control is not enabled', () => {
    expect(fillProblem('Name', [{ disabled: true }])).toBe('the control "Name" is not enabled')
  })

  it('gives no problem for one enabled control', () => {
    expect(fillProblem('Name', [{ disabled: false }])).toBeUndefined()
  })
})

describe('sameValue', () => {
  it('compares text exactly', () => {
    expect(sameValue('text', 'a', 'a')).toBe(true)
    expect(sameValue('textarea', 'a', 'a ')).toBe(false)
  })

  it('compares a number or a slider by its number', () => {
    expect(sameValue('number', '5', '5.0')).toBe(true)
    expect(sameValue('slider', '10', '9')).toBe(false)
    expect(sameValue('number', 'abc', '')).toBe(false)
    expect(sameValue('number', '', '')).toBe(true)
  })

  it('compares a color without the case', () => {
    expect(sameValue('color', '#FF00aa', '#ff00aa')).toBe(true)
    expect(sameValue('color', '#ff00aa', '#ff00ab')).toBe(false)
  })
})

describe('readUntil', () => {
  it('reads again until the value is done', async () => {
    let reads = 0
    await expect(
      readUntil(
        () => Promise.resolve(++reads),
        (value) => value === 3,
      ),
    ).resolves.toBe(3)
    expect(reads).toBe(3)
  })

  // The limit of the read is 3 s.
  it('gives the last value when the limit ends', { timeout: 15_000 }, async () => {
    await expect(
      readUntil(
        () => Promise.resolve('old'),
        () => false,
      ),
    ).resolves.toBe('old')
  })
})
