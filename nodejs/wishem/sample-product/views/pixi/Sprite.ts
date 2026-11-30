import { Sprite, Texture } from 'pixi.js'
import type { PixiView, ViewProps } from '@thrashplay/wishem-renderer-pixi'

/**
 * Draws the image of the asset that the prop `image` names at the point (0, 0) of the viewport.
 * The image has its own size, made smaller in proportion when it does not fit.
 * While a texture loads, the view keeps the picture that it drew. It draws nothing for a texture that failed.
 */
const view: PixiView<ViewProps, Sprite> = {
  create: () => new Sprite(Texture.EMPTY),
  update: (sprite, props, viewport, tools) => {
    const component = tools.assetComponent(props.image, 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2')
    if (component === undefined) {
      sprite.texture = Texture.EMPTY
      sprite.visible = false
      return
    }
    const state = tools.texture(component.fields['fld_88820135-b958-4773-8066-73a2691fafa5'])
    if (state.status === 'ready') {
      const { texture } = state
      sprite.texture = texture
      sprite.position.set(0, 0)
      sprite.scale.set(Math.min(1, viewport.width / texture.width, viewport.height / texture.height))
    } else if (state.status === 'failed') {
      sprite.texture = Texture.EMPTY
    }
    sprite.visible = sprite.texture !== Texture.EMPTY
  },
}

export default view
