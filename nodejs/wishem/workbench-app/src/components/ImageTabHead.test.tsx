import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { hashOf } from '../test/pipeline.js'
import { ImageTabHead, type ImageTabHeadProps } from './ImageTabHead.js'

const ASSET = 'a_3f9c21d0-1111-4222-8333-444444444444'

describe('ImageTabHead', () => {
  const screen = useRender()

  const draw = (props: Partial<ImageTabHeadProps> = {}) => {
    screen.draw(
      <ImageTabHead
        label='ship'
        id={ASSET}
        hash={hashOf(1)}
        bytesUrl={(hash) => `/bytes/${hash}`}
        entry={{ mediaType: 'image/png', size: 790, width: 32, height: 32 }}
        uses={2}
        {...props}
      />,
    )
  }
  const text = () => screen.container.textContent
  const button = () => screen.container.querySelector<HTMLButtonElement>('button[aria-expanded]')

  it('shows the picture, the label, the ID, the media type, the size, and the uses', () => {
    draw()
    expect(screen.container.querySelector('img')?.getAttribute('src')).toBe(`/bytes/${hashOf(1)}`)
    expect(screen.container.querySelector('h2')?.textContent).toBe('ship')
    expect(text()).toContain('a_3f9c21d0')
    expect(text()).toContain('image/png · 32 × 32 px · 2 uses')
  })

  it('shows unknown facts while the byte index has no entry', () => {
    draw({ entry: undefined, uses: 1 })
    expect(text()).toContain('unknown · unknown · 1 use')
  })

  it('shows no image with no picture', () => {
    draw({ hash: undefined, entry: undefined, uses: 0 })
    expect(screen.container.querySelector('img')).toBeNull()
    expect(text()).toContain('no image')
    expect(text()).toContain('none · none · 0 uses')
  })

  it('shows the cost of a pipeline with a cost above zero', () => {
    draw({ cost: 0.4 })
    expect(text()).toContain('Cost $0.40')
  })

  it.each([0, undefined])('shows no Cost with the cost %s', (cost) => {
    draw({ cost })
    expect(text()).not.toContain('Cost')
  })

  it('lets the keyboard scroll the enlarged view', () => {
    draw({ initialEnlarged: true })
    const enlarged = screen.container.querySelector<HTMLElement>('[data-enlarged]')
    expect(enlarged?.getAttribute('role')).toBe('region')
    expect(enlarged?.getAttribute('aria-label')).toBe('Enlarged view')
    expect(enlarged?.tabIndex).toBe(0)
  })

  it('shows the enlarged picture from the button, and hides it again', () => {
    draw()
    expect(button()?.textContent).toBe('Enlarged view')
    expect(button()?.getAttribute('aria-expanded')).toBe('false')
    expect(screen.container.querySelector('[data-enlarged]')).toBeNull()
    act(() => {
      button()?.click()
    })
    expect(button()?.getAttribute('aria-expanded')).toBe('true')
    const enlarged = screen.container.querySelector('[data-enlarged]')
    expect(enlarged?.querySelector('img')?.getAttribute('src')).toBe(`/bytes/${hashOf(1)}`)
    expect(button()?.getAttribute('aria-controls')).toBe(enlarged?.id)
    act(() => {
      button()?.click()
    })
    expect(screen.container.querySelector('[data-enlarged]')).toBeNull()
  })
})
