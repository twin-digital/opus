import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { STAGE_REFUSAL_TEXT, StageRefusal } from './StageRefusal.js'

const render = (props: Parameters<typeof StageRefusal>[0]) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<StageRefusal {...props} />)
  return container
}

describe('StageRefusal', () => {
  it('is a polite live region named Stage message', () => {
    const region = render({ shown: false }).firstElementChild
    expect(region?.getAttribute('role')).toBe('status')
    expect(region?.getAttribute('aria-label')).toBe('Stage message')
  })

  it('is empty before a refusal', () => {
    expect(render({ shown: false }).firstElementChild?.children).toHaveLength(0)
  })

  it('names the rule and what to ask the agent in a warning callout', () => {
    const region = render({ shown: true }).firstElementChild
    expect(region?.children).toHaveLength(1)
    expect(region?.textContent).toBe(STAGE_REFUSAL_TEXT)
    expect(STAGE_REFUSAL_TEXT).toBe(
      'The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.',
    )
    expect(region?.firstElementChild?.className).toContain('border-s-warning')
  })

  it('takes no focus: it holds no control and no tab stop', () => {
    expect(render({ shown: true }).querySelector('button, a, input, [tabindex]')).toBeNull()
  })
})
