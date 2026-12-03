import { describe, expect, it } from 'vitest'
import { ViewCollectionError as FromCollectViews } from './collect-views.js'
import { PIXI_KIND, ViewCollectionError } from './index.js'

describe('the exports of the package', () => {
  it('exports the kind of a PixiJS sidecar', () => {
    expect(PIXI_KIND).toBe('pixi')
  })

  it('exports the error of the view collection with its name and its files', () => {
    const error = new ViewCollectionError('bad views', ['A.view.json'])

    expect(ViewCollectionError).toBe(FromCollectViews)
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('ViewCollectionError')
    expect(error.message).toBe('bad views')
    expect(error.files).toEqual(['A.view.json'])
  })
})
