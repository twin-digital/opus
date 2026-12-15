// The waits: none.
import { describe, expect, it } from 'vitest'
import { useRender } from '../../../test/render.js'
import { StagePanelSpecimens } from './StagePanelSpecimens.js'

describe('StagePanelSpecimens', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const text = (name: string) => specimen(name).textContent
  const all = (name: string, selector: string) => Array.from(specimen(name).querySelectorAll(selector))
  const buttons = (name: string) => all(name, 'button').map((button) => button.textContent)
  const checked = (name: string) =>
    (all(name, 'input[type="checkbox"]') as HTMLInputElement[]).map((box) => box.checked)

  it('shows each body of the panel', () => {
    view.draw(<StagePanelSpecimens />)
    expect(all('Stage panel, with a view', '[data-specimen-view]')).toHaveLength(1)
    expect(all('Stage panel, setting rows', 'input[inputmode="decimal"], input[type="number"]')).not.toHaveLength(0)
    expect(text('Stage panel, setting rows')).toContain('factor')
    expect(text('Stage panel, a view and a setting row')).toContain('factor')
    expect(text('Stage panel, a view and a setting row')).not.toContain('axis')
    expect(all('Stage panel, a view and a setting row', '[data-specimen-view]')).toHaveLength(1)
    expect(text('Stage panel, zero state')).toContain('This stage has no settings.')
    expect(text('Stage panel, view error')).toContain('The view Flip.tsx cannot be drawn.')
  })

  it('shows each state of the run', () => {
    view.draw(<StagePanelSpecimens />)
    expect(buttons('Stage panel, working with progress')).toContain('Stop')
    expect(text('Stage panel, working with progress')).toContain('1 of 1')
    expect(buttons('Stage panel, costs money')).toContain('Generate · about $0.02')
    expect(text('Stage panel, costs money')).toContain('costs money')
    expect(buttons('Stage panel, failed')).toContain('Run again')
    expect(text('Stage panel, failed')).toContain('The picture is not a PNG file.')
    expect(buttons('Stage panel, stopped')).toContain('Run again')
    expect(text('Stage panel, problem')).toContain('2 pictures failed.')
    expect(text('Stage panel, stage type changed')).toContain('The stage type changed after the last run.')
    expect(buttons('Stage panel, stage type changed')).toContain('Keep the output')
  })

  it('shows the pictures in each state', () => {
    view.draw(<StagePanelSpecimens />)
    expect(text('Stage pictures, empty')).toContain('No pictures yet.')
    expect(all('Stage pictures, one picture', '[data-picture]')).toHaveLength(1)
    expect(all('Stage pictures, twelve pictures', '[data-picture]')).toHaveLength(8)
    expect(buttons('Stage pictures, twelve pictures')).toContain('Show all 12')
    expect(checked('Stage pictures, all in the output')).toEqual([true, true, true])
    expect(checked('Stage pictures, none in the output')).toEqual([false, false, false])
    expect(text('Stage pictures, saving')).toContain('Saving')
    expect(all('Stage pictures, saving', 'input:disabled')).toHaveLength(3)
    expect(text('Stage pictures, not saved')).toContain('Not saved.')
  })
})
