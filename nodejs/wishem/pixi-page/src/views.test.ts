import { describe, expect, it } from 'vitest'
import { COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import { views } from './views.js'

const SPRITE_TYPE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'

describe('the views of the page', () => {
  it('holds the ClearColor view and the Sprite view, and no other view', () => {
    expect([...views.values()].map((view) => [view.componentType, view.sidecar]).sort()).toEqual(
      [
        [COLOR_TYPE, 'ClearColor.view.json'],
        [SPRITE_TYPE, 'Sprite.view.json'],
      ].sort(),
    )
  })

  it('gives each view a create function and an update function', () => {
    for (const { view } of views.values()) {
      expect(typeof view.create).toBe('function')
      expect(typeof view.update).toBe('function')
    }
  })
})
