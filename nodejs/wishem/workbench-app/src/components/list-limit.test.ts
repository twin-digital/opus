// @vitest-environment node
import { readGuideTopic } from '@thrashplay/wishem-agent'
import { describe, expect, it } from 'vitest'
import { LIST_LIMIT, shownItems } from './list-limit.js'

const numbers = (count: number) => Array.from({ length: count }, (_, index) => index + 1)

describe('list-limit', () => {
  it('has the limit 8', () => {
    expect(LIST_LIMIT).toBe(8)
  })

  describe('shownItems', () => {
    it('shows no item of an empty list', () => {
      expect(shownItems([], false)).toEqual({ shown: [], first: 0, long: false })
      expect(shownItems([], true)).toEqual({ shown: [], first: 0, long: false })
    })

    it('shows each item of a list of 8 items, closed and open', () => {
      expect(shownItems(numbers(8), false)).toEqual({ shown: numbers(8), first: 0, long: false })
      expect(shownItems(numbers(8), true)).toEqual({ shown: numbers(8), first: 0, long: false })
    })

    it('shows the last 8 items of a list of 9 items when closed', () => {
      expect(shownItems(numbers(9), false)).toEqual({ shown: [2, 3, 4, 5, 6, 7, 8, 9], first: 1, long: true })
    })

    it('shows each item of a list of 9 items when open', () => {
      expect(shownItems(numbers(9), true)).toEqual({ shown: numbers(9), first: 0, long: true })
    })

    it('shows the items 13 to 20 of a list of 20 items when closed', () => {
      const { shown, first, long } = shownItems(numbers(20), false)
      expect(shown).toEqual([13, 14, 15, 16, 17, 18, 19, 20])
      expect(first).toBe(12)
      expect(long).toBe(true)
    })

    it('shows each item of a list of 20 items when open', () => {
      expect(shownItems(numbers(20), true)).toEqual({ shown: numbers(20), first: 0, long: true })
    })
  })

  it('has the limit in the line of the guide topic view-api', async () => {
    const topic = await readGuideTopic('view-api')
    const rules = topic.split(/^## /m).find((part) => part.startsWith('The rules of a view')) ?? ''
    const line = rules.split('\n').find((text) => text.includes('`image-list`') && text.includes('`asset-list`'))
    expect(line).toContain(`the last ${LIST_LIMIT} items`)
    expect(line).toContain(`\`${LIST_LIMIT} of <count> shown\``)
    expect(line).toContain(`\`Show the last ${LIST_LIMIT}\``)
  })
})
