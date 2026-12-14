// The waits: none.
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { pressAndSettle } from '../test/drive.js'
import { hashOf } from '../test/pipeline.js'
import { StagePictures } from './StagePictures.js'

const runs = Array.from({ length: 12 }, (_, index) => ({
  image: hashOf(index % 10),
  label: `Flip 1.${index + 1}`,
  notes: {},
}))

describe('StagePictures', () => {
  const screen = useRender()
  const draw = (count: number) => {
    screen.draw(<StagePictures runs={runs.slice(0, count)} bytesUrl={(hash) => `bytes/${hash}`} />)
  }
  const listed = () => Array.from(screen.container.querySelectorAll('[data-picture]')).map((row) => row.textContent)
  const more = () => screen.container.querySelector('button')

  it('shows No pictures yet. with none', () => {
    draw(0)
    expect(screen.container.textContent).toContain('No pictures yet.')
  })

  it('shows eight pictures with no button', () => {
    draw(8)
    expect(listed()).toHaveLength(8)
    expect(more()).toBeNull()
  })

  it('shows the eight newest of twelve, and each after Show all 12', async () => {
    draw(12)
    expect(listed()).toHaveLength(8)
    expect(listed()[0]).toBe('Flip 1.12')
    expect(more()?.textContent).toBe('Show all 12')
    await pressAndSettle(more() as HTMLButtonElement)
    expect(listed()).toHaveLength(12)
    expect(listed()[11]).toBe('Flip 1.1')
  })
})
