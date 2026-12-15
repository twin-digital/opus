import { describe, expect, it } from 'vitest'
import { fitTabs } from './tabs-fit.js'

const ids = ['game', 'one', 'two', 'three', 'settings']
const widthsOf = (width: number) => new Map(ids.map((id) => [id, width]))
const fit = (available: number, keep: string[], widths = widthsOf(100), moreWidth = 50) =>
  fitTabs({ ids, widths, moreWidth, available, keep: new Set(keep) })

describe('fitTabs', () => {
  it('gives each tab when all fit, with no room for the button', () => {
    expect(fit(500, ['game', 'settings'])).toEqual(ids)
  })

  it('keeps the kept tabs and the selected tab at the end, and fills with the others in their order', () => {
    expect(fit(460, ['game', 'three', 'settings'])).toEqual(['game', 'one', 'three', 'settings'])
  })

  it('counts the width of the button', () => {
    expect(fit(449, ['game', 'settings'])).toEqual(['game', 'one', 'settings'])
    expect(fit(450, ['game', 'settings'])).toEqual(['game', 'one', 'two', 'settings'])
  })

  it('takes the others from the first one, and stops at the first that does not fit', () => {
    const widths = new Map([...widthsOf(100), ['two', 300]])
    expect(fit(460, ['settings'], widths)).toEqual(['game', 'one', 'settings'])
  })

  it('gives no other tab when the button does not fit with the kept tabs', () => {
    const widths = new Map([...widthsOf(100), ['one', 10]])
    expect(fit(240, ['game', 'settings'], widths)).toEqual(['game', 'settings'])
  })

  it('gives each tab for widths of 0', () => {
    expect(fit(0, ['game'], widthsOf(0), 0)).toEqual(ids)
  })
})
