import { describe, expect, it } from 'vitest'
import { USAGE } from './usage.js'

describe('USAGE', () => {
  const line = (command: string) => USAGE.split('\n').find((text) => text.includes(`wishem ${command} `)) ?? ''

  it('gives --product-scripts for wishem start and wishem build', () => {
    expect(line('start')).toContain('[--product-scripts <folder>]')
    expect(line('build')).toContain('[--product-scripts <folder>]')
  })

  it('names no removed option', () => {
    expect(USAGE).not.toContain('--product-code')
  })
})
