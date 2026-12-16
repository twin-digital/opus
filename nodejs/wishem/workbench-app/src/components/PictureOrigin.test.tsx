// The waits: none.
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { PictureOrigin } from './PictureOrigin.js'

describe('PictureOrigin', () => {
  const screen = useRender()
  const text = () => screen.container.textContent

  it('shows the prompt', () => {
    screen.draw(<PictureOrigin notes={{ run: 1, number: 1, prompt: 'a small red ship' }} />)
    expect(text()).toBe('"a small red ship"')
  })

  it('shows the prompt, the pictures of the refine, the references, and the price', () => {
    screen.draw(
      <PictureOrigin notes={{ prompt: 'longer wings', from: 'Generate 1.2', references: 'hero', price: 0.08 }} />,
    )
    expect(text()).toBe('"longer wings" · from Generate 1.2 · references hero · $0.08')
  })

  it('shows nothing with no note of the origin', () => {
    screen.draw(<PictureOrigin notes={{ run: 1, number: 1 }} />)
    expect(screen.container.innerHTML).toBe('')
  })
})
