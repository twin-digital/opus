import { describe, expect, it } from 'vitest'
import { useRender } from '../../../test/render.js'
import { StructureSpecimens } from './StructureSpecimens.js'

describe('StructureSpecimens, rename', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const box = (name: string) => specimen(name).querySelector<HTMLInputElement>('input[aria-label^="Name of"]')

  it('shows a text box named "Name of ..." in each of the five states', () => {
    view.draw(<StructureSpecimens />)
    const drafts: Record<string, string> = {
      'Entity list, rename empty': '',
      'Entity list, rename with name': 'Gold coin',
      'Entity list, rename saving': 'Gold coin',
      'Entity list, rename refused': 'Gold coin',
      'Entity list, rename narrow': 'Gold coin',
    }
    for (const [name, draft] of Object.entries(drafts)) {
      const input = box(name)
      expect(input, name).not.toBeNull()
      expect(input?.value, name).toBe(draft)
    }
    expect(specimen('Entity list, rename saving').textContent).toContain('Saving')
    expect(specimen('Entity list, rename refused').querySelector('[role="alert"]')).not.toBeNull()
    expect(specimen('Entity list, rename narrow').querySelector('.w-\\[390px\\]')).not.toBeNull()
  })
})
