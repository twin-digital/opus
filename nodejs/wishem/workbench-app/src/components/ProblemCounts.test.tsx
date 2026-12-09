import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { ProblemCounts } from './ProblemCounts.js'

describe('ProblemCounts', () => {
  const view = useRender()
  const badges = () => Array.from(view.container.querySelectorAll('span'))

  it('shows the plural at 0 and at 2, and the singular at 1', () => {
    view.draw(<ProblemCounts errors={0} warnings={2} />)
    expect(badges().map((badge) => badge.textContent)).toEqual(['0 errors', '2 warnings'])
    view.draw(<ProblemCounts errors={1} warnings={1} />)
    expect(badges().map((badge) => badge.textContent)).toEqual(['1 error', '1 warning'])
  })

  it('uses the neutral role at 0', () => {
    view.draw(<ProblemCounts errors={0} warnings={0} />)
    for (const badge of badges()) {
      expect(badge.className).toContain('text-fg-muted')
      expect(badge.className).not.toMatch(/danger|warning/)
    }
  })

  it('uses the danger role and the warning role above 0', () => {
    view.draw(<ProblemCounts errors={3} warnings={4} />)
    const [errors, warnings] = badges()
    expect(errors.className).toContain('text-danger-text')
    expect(warnings.className).toContain('text-warning-text')
  })

  it('colors each count on its own', () => {
    view.draw(<ProblemCounts errors={0} warnings={4} />)
    const [errors, warnings] = badges()
    expect(errors.className).toContain('text-fg-muted')
    expect(warnings.className).toContain('text-warning-text')
  })
})
