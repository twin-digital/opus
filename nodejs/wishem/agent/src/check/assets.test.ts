import { describe, expect, it } from 'vitest'
import { AMBIENT_VIEW, ASSET_ENDINGS, isAssetPath } from './assets.js'

describe('assets', () => {
  it('lists the endings of the assets of a view', () => {
    expect(ASSET_ENDINGS).toEqual([
      '.css',
      '.svg',
      '.png',
      '.jpg',
      '.jpeg',
      '.gif',
      '.webp',
      '.avif',
      '.woff',
      '.woff2',
    ])
  })

  it('tells an asset from other files', () => {
    expect(isAssetPath('a/b.PNG')).toBe(false)
    expect(isAssetPath('a/b.png')).toBe(true)
    expect(isAssetPath('b.module.css')).toBe(true)
    expect(isAssetPath('b.ts')).toBe(false)
    expect(isAssetPath('css')).toBe(false)
  })

  it('declares a module for each ending, with the style record first', () => {
    for (const ending of ASSET_ENDINGS) {
      expect(AMBIENT_VIEW).toContain(`declare module '*${ending}'`)
    }
    expect(AMBIENT_VIEW.indexOf("'*.module.css'")).toBeGreaterThanOrEqual(0)
    expect(AMBIENT_VIEW.indexOf("'*.module.css'")).toBeLessThan(AMBIENT_VIEW.indexOf("'*.css'"))
    expect(AMBIENT_VIEW).toContain('Readonly<Record<string, string>>')
  })
})
