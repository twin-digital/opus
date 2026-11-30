import type { PixiViewTools } from './types.js'

/**
 * Makes tools for a test that calls `update` of a view.
 * The default `assetComponent` gives no value. The default `texture` gives `failed`.
 * A function in `images` replaces the default. The stub records no call.
 */
export const stubPixiViewTools = (images: Partial<PixiViewTools> = {}): PixiViewTools => ({
  assetComponent: images.assetComponent ?? (() => undefined),
  texture: images.texture ?? (() => ({ status: 'failed' })),
})
