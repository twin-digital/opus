import { Sprite as PixiSprite, Texture, TextureSource } from 'pixi.js'
import type { Component, FieldValue } from '@thrashplay/wishem-core'
import { stubPixiViewTools } from '@thrashplay/wishem-renderer-pixi'
import type { PixiViewTools, TextureState } from '@thrashplay/wishem-renderer-pixi'
import { describe, expect, it } from 'vitest'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE, SPRITE_IMAGE_FIELD, SPRITE_TYPE } from '../../src/index.js'
import sidecar from './Sprite.view.json' with { type: 'json' }
import view from './Sprite.js'
import source from './Sprite.ts?raw'

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const viewport = { width: 640, height: 360 }

const textureOf = (width: number, height: number) => new Texture({ source: new TextureSource({ width, height }) })

/**
 * The asset `a_1` has an `Image` component with the hash `H1`, and the asset `a_2` has `H2`. Other values give none.
 */
const components: Record<string, Component> = {
  a_1: { id: 'c_1', type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: H1 } },
  a_2: { id: 'c_2', type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: H2 } },
  a_empty: { id: 'c_3', type: IMAGE_TYPE, enabled: true, fields: {} },
}

const toolsOf = (states: Record<string, TextureState>, asks: string[] = []): PixiViewTools =>
  stubPixiViewTools({
    assetComponent: (asset: FieldValue | undefined, type: string) =>
      typeof asset === 'string' && type === IMAGE_TYPE ? components[asset] : undefined,
    texture: (hash) => {
      const key = hash as string
      asks.push(key)
      return states[key] ?? { status: 'failed' }
    },
  })

const draw = (sprite: PixiSprite, image: FieldValue | undefined, tools: PixiViewTools, size = viewport) => {
  view.update(sprite, { image }, size, tools)
}

describe('The PixiJS view Sprite draws the image of an asset', () => {
  it('makes a sprite that is not visible after the first update with no image', () => {
    const sprite = view.create()
    expect(sprite).toBeInstanceOf(PixiSprite)
    draw(sprite, undefined, toolsOf({}))
    expect(sprite.visible).toBe(false)
  })

  it('An image that is ready', () => {
    const texture = textureOf(2, 2)
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture } }))
    expect(sprite.visible).toBe(true)
    expect(sprite.texture).toBe(texture)
    expect([sprite.x, sprite.y]).toEqual([0, 0])
    expect([sprite.width, sprite.height]).toEqual([2, 2])
  })

  it('A large image', () => {
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: textureOf(1280, 360) } }))
    expect([sprite.width, sprite.height]).toEqual([640, 180])
    expect([sprite.x, sprite.y]).toEqual([0, 0])
  })

  it('fits a tall image to the height, and an image that fits has the scale 1', () => {
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: textureOf(100, 720) } }))
    expect([sprite.width, sprite.height]).toEqual([50, 360])
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: textureOf(640, 360) } }))
    expect([sprite.width, sprite.height]).toEqual([640, 360])
  })

  it('sets the size again for a new texture of a different size, and for a new viewport', () => {
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: textureOf(2, 2) } }))
    draw(sprite, 'a_2', toolsOf({ [H2]: { status: 'ready', texture: textureOf(3, 1) } }))
    expect([sprite.width, sprite.height]).toEqual([3, 1])
    draw(sprite, 'a_2', toolsOf({ [H2]: { status: 'ready', texture: textureOf(3, 1) } }), { width: 1, height: 1 })
    expect(sprite.width).toBeCloseTo(1)
    expect(sprite.height).toBeCloseTo(1 / 3)
  })

  it('asks for the texture of the hash of the asset in each update', () => {
    const asks: string[] = []
    const sprite = view.create()
    const tools = toolsOf({ [H1]: { status: 'loading' } }, asks)
    draw(sprite, 'a_1', tools)
    draw(sprite, 'a_1', tools)
    expect(asks).toEqual([H1, H1])
  })

  it('A new image that loads', () => {
    const first = textureOf(2, 2)
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: first } }))
    draw(sprite, 'a_2', toolsOf({ [H1]: { status: 'ready', texture: first }, [H2]: { status: 'loading' } }))
    expect(sprite.visible).toBe(true)
    expect(sprite.texture).toBe(first)
    expect([sprite.width, sprite.height]).toEqual([2, 2])
  })

  it('A texture that failed', () => {
    const first = textureOf(2, 2)
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: first } }))
    draw(sprite, 'a_2', toolsOf({ [H2]: { status: 'failed' } }))
    expect(sprite.visible).toBe(false)
    expect(sprite.texture).toBe(Texture.EMPTY)
  })

  it('draws nothing while it loads after a failed texture', () => {
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'failed' } }))
    draw(sprite, 'a_2', toolsOf({ [H2]: { status: 'loading' } }))
    expect(sprite.visible).toBe(false)
    expect(sprite.texture).toBe(Texture.EMPTY)
  })

  it('hides an object that the renderer made visible while it has no texture', () => {
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'loading' } }))
    sprite.visible = true
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'loading' } }))
    expect(sprite.visible).toBe(false)
  })

  it.each([
    ['no image', undefined],
    ['an asset that is not in the model', 'a_missing'],
    ['a value that is not an asset', 42],
    ['an asset with no hash', 'a_empty'],
  ] as [string, FieldValue | undefined][])('draws nothing for %s', (_name, image) => {
    const sprite = view.create()
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture: textureOf(2, 2) } }))
    draw(sprite, image, toolsOf({ [H1]: { status: 'ready', texture: textureOf(2, 2) } }))
    expect(sprite.visible).toBe(false)
    expect(sprite.texture).toBe(Texture.EMPTY)
  })

  it('draws the image again after nothing', () => {
    const sprite = view.create()
    const texture = textureOf(2, 2)
    draw(sprite, undefined, toolsOf({}))
    draw(sprite, 'a_1', toolsOf({ [H1]: { status: 'ready', texture } }))
    expect(sprite.visible).toBe(true)
    expect(sprite.texture).toBe(texture)
  })
})

describe('the sidecar and the source', () => {
  it('The sidecar', () => {
    expect(sidecar).toEqual({ kind: 'pixi', componentType: SPRITE_TYPE, props: { image: SPRITE_IMAGE_FIELD } })
  })

  it('has the IDs of ids.ts as literals', () => {
    expect(source).toContain(`'${IMAGE_TYPE}'`)
    expect(source).toContain(`'${IMAGE_BYTES_FIELD}'`)
  })

  it('imports only PixiJS and types', () => {
    const specifiers = [...source.matchAll(/^import\s+(type\s+)?[^'"]*from\s+['"]([^'"]+)['"]/gm)]
    expect(specifiers.length).toBeGreaterThan(0)
    for (const [, isType, specifier] of specifiers) {
      if (!isType) {
        expect(specifier).toBe('pixi.js')
      }
    }
  })
})
