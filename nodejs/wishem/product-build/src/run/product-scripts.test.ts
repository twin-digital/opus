import { describe, expect, it, vi } from 'vitest'
import { load } from './product-scripts.js'

describe('load', () => {
  it('gives no sources and runs no import', async () => {
    const run = vi.fn()

    await expect(load(run)).resolves.toEqual([])
    expect(run).not.toHaveBeenCalled()
  })
})
