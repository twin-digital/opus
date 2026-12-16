// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { visualRunOptions } from './visual-runs.js'

describe('visualRunOptions', () => {
  it.each(['true', '1'])('gives no option when CI is %j', (ci) => {
    expect(visualRunOptions({ CI: ci })).toEqual({})
  })

  it.each([{}, { CI: '' }])('ignores the snapshots and the screenshot tests with %j', (env) => {
    const options = visualRunOptions(env)
    expect(options.ignoreSnapshots).toBe(true)
    expect(options.grepInvert).toBeInstanceOf(RegExp)
  })

  it('skips a screenshot test and keeps an accessibility test', () => {
    const grepInvert = visualRunOptions({}).grepInvert
    expect(grepInvert?.test('components-forms-light: screenshot')).toBe(true)
    expect(grepInvert?.test('components-forms-light: accessibility')).toBe(false)
  })
})
