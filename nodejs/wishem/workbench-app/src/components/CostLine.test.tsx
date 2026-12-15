// The waits: none.
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { CostLine } from './CostLine.js'

describe('CostLine', () => {
  const screen = useRender()

  it.each([
    [0, 'Cost $0.00'],
    [0.4, 'Cost $0.40'],
    [1.916, 'Cost $1.92'],
  ])('shows the label and the cost %f with two decimal places', (cost, text) => {
    screen.draw(<CostLine label='Cost' cost={cost} />)
    expect(screen.container.textContent).toBe(text)
  })

  it('shows nothing with no cost', () => {
    screen.draw(<CostLine label='Cost' cost={undefined} />)
    expect(screen.container.innerHTML).toBe('')
  })
})
