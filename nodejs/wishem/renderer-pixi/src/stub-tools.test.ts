import { Container, Texture } from 'pixi.js'
import { describe, expect, it } from 'vitest'
import type { Component } from '@thrashplay/wishem-core'
import { stubPixiViewTools } from './index.js'
import type { PixiView, TextureState } from './index.js'

const HASH = `sha256-${'1'.repeat(64)}`

describe('stubPixiViewTools', () => {
  it('gives no component and the state failed by default', () => {
    const tools = stubPixiViewTools()

    expect(tools.assetComponent('a_x', 'ct_x')).toBeUndefined()
    expect(tools.texture(HASH)).toEqual({ status: 'failed' })
  })

  it('uses the functions that the test gives, and keeps the default of the other function', () => {
    const component: Component = { id: 'c_x', type: 'ct_x', enabled: true, fields: {} }
    const state: TextureState = { status: 'ready', texture: Texture.EMPTY }

    const onlyTexture = stubPixiViewTools({ texture: () => state })
    const onlyAsset = stubPixiViewTools({ assetComponent: () => component })

    expect(onlyTexture.texture(HASH)).toBe(state)
    expect(onlyTexture.assetComponent('a_x', 'ct_x')).toBeUndefined()
    expect(onlyAsset.assetComponent('a_x', 'ct_x')).toBe(component)
    expect(onlyAsset.texture(HASH)).toEqual({ status: 'failed' })
  })
})

describe('the type of PixiView', () => {
  it('accepts a view whose update has three parameters, and a view that uses the tools', () => {
    const three: PixiView = { create: () => new Container(), update: (_display, _props, _viewport) => undefined }
    const four: PixiView = {
      create: () => new Container(),
      update: (display, _props, _viewport, tools) => {
        display.visible = tools.texture(HASH).status === 'ready'
      },
    }

    const threeDisplay = three.create()
    const fourDisplay = four.create()
    const ready = stubPixiViewTools({ texture: () => ({ status: 'ready', texture: Texture.EMPTY }) })

    three.update(threeDisplay, {}, { width: 1, height: 1 }, stubPixiViewTools())
    four.update(fourDisplay, {}, { width: 1, height: 1 }, stubPixiViewTools())
    expect(fourDisplay.visible).toBe(false)
    four.update(fourDisplay, {}, { width: 1, height: 1 }, ready)
    expect(fourDisplay.visible).toBe(true)
    expect(threeDisplay.visible).toBe(true)
  })
})
