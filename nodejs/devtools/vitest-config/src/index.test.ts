import { describe, expect, it } from 'vitest'

import { defineTestConfig, wishemTimeouts } from './index.js'

const configUrl = (path: string): string => `file:///repo/${path}/vitest.config.ts`

describe('defineTestConfig', () => {
  it('gives a Wishem package the Wishem limits', async () => {
    const config = await defineTestConfig(configUrl('nodejs/wishem/hub'))
    expect(config.test).toMatchObject(wishemTimeouts)
  })

  it('leaves a package outside nodejs/wishem with the Vitest limits', async () => {
    const config = await defineTestConfig(configUrl('nodejs/core/logging'))
    expect(config.test?.testTimeout).toBeUndefined()
    expect(config.test?.hookTimeout).toBeUndefined()
  })

  it('sets a test limit above 3 times the slowest CI time of a default-limit test (6.3 s)', () => {
    expect(wishemTimeouts.testTimeout).toBeGreaterThanOrEqual(3 * 6300)
  })
})
