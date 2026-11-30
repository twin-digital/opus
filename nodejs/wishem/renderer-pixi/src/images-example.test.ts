import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Sprite, Texture } from 'pixi.js'
import { describe, expect, it } from 'vitest'
import { stubPixiViewTools } from './stub-tools.js'
import type { PixiViewTools } from './types.js'

const IMAGE_TYPE = 'ct_7d1e4a2b-3c58-4f90-8b16-2a9e0d5c7f31'
const IMAGE_BYTES_FIELD = 'fld_1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d'
const HASH = 'a'.repeat(64)

const read = (relative: string): string => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')

/**
 * The first fenced block of the given kind after the heading.
 */
const blockAfter = (text: string, heading: string, kind: string): string => {
  const rest = text.slice(text.indexOf(heading))
  const match = new RegExp('```' + kind + '\\n([\\s\\S]*?)\\n```').exec(rest)
  if (!match) {
    throw new Error(`No ${kind} block after ${heading}`)
  }
  return match[1]
}

const readmeSnippet = blockAfter(read('../README.md'), '## Images', 'ts')
const guideSnippet = blockAfter(read('../../agent/guide/renderers.md'), '### Images in a PixiJS view', 'text')

type Update = (sprite: Sprite, props: { image: string }, viewport: object, tools: PixiViewTools) => void

const makeUpdate = (): Update => {
  // The test runs the text of the README.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const make = new Function('Texture', 'IMAGE_TYPE', 'IMAGE_BYTES_FIELD', `return ({ ${readmeSnippet} }).update`) as (
    ...args: unknown[]
  ) => Update
  return make(Texture, IMAGE_TYPE, IMAGE_BYTES_FIELD)
}

const toolsWith = (state: ReturnType<PixiViewTools['texture']>): PixiViewTools =>
  stubPixiViewTools({
    assetComponent: (_asset, type) =>
      type === IMAGE_TYPE ? { id: 'c', type, enabled: true, fields: { [IMAGE_BYTES_FIELD]: HASH } } : undefined,
    texture: (hash) => (hash === HASH ? state : { status: 'failed' }),
  })

describe('the Images example of the README', () => {
  it('equals the example of the agent guide', () => {
    expect(guideSnippet).toBe(readmeSnippet)
  })

  it('draws a ready texture', () => {
    const sprite = new Sprite(Texture.EMPTY)
    const texture = Texture.WHITE
    makeUpdate()(sprite, { image: 'a' }, {}, toolsWith({ status: 'ready', texture }))
    expect(sprite.visible).toBe(true)
    expect(sprite.texture).toBe(texture)
  })

  it('hides the sprite on a first load, and keeps the picture on a later load', () => {
    const update = makeUpdate()
    const sprite = new Sprite(Texture.EMPTY)
    update(sprite, { image: 'a' }, {}, toolsWith({ status: 'loading' }))
    expect(sprite.visible).toBe(false)
    sprite.texture = Texture.WHITE
    update(sprite, { image: 'a' }, {}, toolsWith({ status: 'loading' }))
    expect(sprite.visible).toBe(true)
    expect(sprite.texture).toBe(Texture.WHITE)
  })

  it('hides the sprite when the texture failed', () => {
    const sprite = new Sprite(Texture.WHITE)
    makeUpdate()(sprite, { image: 'a' }, {}, toolsWith({ status: 'failed' }))
    expect(sprite.visible).toBe(false)
    expect(sprite.texture).toBe(Texture.EMPTY)
  })
})
