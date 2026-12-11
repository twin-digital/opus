import { describe, expect, it } from 'vitest'
import { USAGE } from './usage.js'

describe('USAGE', () => {
  const line = (command: string) => USAGE.split('\n').find((text) => text.includes(`wishem ${command} `)) ?? ''

  it('gives --product-scripts for wishem start and wishem build', () => {
    expect(line('start')).toContain('[--product-scripts <folder>]')
    expect(line('build')).toContain('[--product-scripts <folder>]')
  })

  it('gives six lines, one for each subcommand', () => {
    const lines = USAGE.split('\n')
    expect(lines).toHaveLength(6)
    const starts = [
      'usage: wishem new',
      '       wishem workbench',
      '       wishem start',
      '       wishem build',
      '       wishem test',
      '       wishem actions',
    ]
    starts.forEach((start, index) => {
      expect(lines[index]?.startsWith(start)).toBe(true)
    })
  })

  it('gives the options of wishem test', () => {
    expect(line('test')).toBe('       wishem test [<folder>]')
  })

  it('gives the options of wishem actions', () => {
    expect(line('actions')).toBe('       wishem actions [<folder>] [--session <id>] [--json]')
  })

  it('names no removed option', () => {
    expect(USAGE).not.toContain('--product-code')
  })
})
