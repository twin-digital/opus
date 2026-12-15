// The waits: none.
import { describe, expect, it } from 'vitest'
import { useRender } from '../../../test/render.js'
import { GenerateSpecimens } from './GenerateSpecimens.js'

describe('GenerateSpecimens', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const text = (name: string) => specimen(name).textContent
  const all = (name: string, selector: string) => Array.from(specimen(name).querySelectorAll<HTMLElement>(selector))
  const button = (name: string, label: string) =>
    all(name, 'button').find(
      (each) => (each.getAttribute('aria-label') ?? each.textContent) === label,
    ) as HTMLButtonElement
  const field = (name: string, label: string) =>
    (all(name, 'input') as HTMLInputElement[]).find(
      (input) => (input.getAttribute('aria-label') ?? input.labels?.[0]?.textContent) === label,
    ) as HTMLInputElement

  it('shows each state of the reference list', () => {
    view.draw(<GenerateSpecimens />)
    expect(text('Reference list, empty')).toContain('No reference pictures.')
    expect(all('Reference list, two kinds', 'li')).toHaveLength(2)
    expect(text('Reference list, two kinds')).toContain('assets/hero.png')
    expect(text('Reference list, two kinds')).toContain('Generate 1.2 (fixed)')
    expect(text('Reference list, name not unique')).toContain('The name "hero" is used two times.')
    expect(text('Reference list, asset gone')).toContain('an asset that is gone')
    expect(all('Reference list, four references', 'li')).toHaveLength(4)
    expect(button('Reference list, four references', 'Add a reference▾').disabled).toBe(true)
    expect(text('Reference list, saving')).toContain('Saving')
    expect(text('Reference list, not saved')).toContain('Not saved.')
    expect(button('Reference list, disabled', 'Add a reference▾').disabled).toBe(true)
  })

  it('shows each state of the reference picker', () => {
    view.draw(<GenerateSpecimens />)
    expect(text('Reference picker, image assets')).toContain('hero')
    expect(all('Reference picker, pictures of this pipeline', '[role="group"]')).toHaveLength(2)
    expect(text('Reference picker, no other asset')).toContain('No other image asset.')
    expect(all('Reference picker, a loop', '[aria-disabled="true"]')).toHaveLength(1)
    expect(text('Reference picker, a loop')).toContain('makes a loop')
    expect(view.container.querySelectorAll('dialog[open]')).toHaveLength(4)
  })

  it('shows each state of the origin of a picture and of a cost', () => {
    view.draw(<GenerateSpecimens />)
    expect(text('Picture origin, prompt only')).toContain('"a small red ship"')
    expect(text('Picture origin, all')).toContain('"longer wings" · from Generate 1.2 · references hero · $0.08')
    expect(specimen('Picture origin, no note').querySelector('p')).toBeNull()
    expect(text('Cost line, zero')).toContain('Cost $0.00')
    expect(text('Cost line, a value')).toContain('Cost of all images: $1.92')
    expect(specimen('Cost line, no pipeline that costs money').querySelector('p')).toBeNull()
  })

  it('shows each state of the view Generate', () => {
    view.draw(<GenerateSpecimens />)
    expect(field('Generate view, empty prompt', 'Prompt').value).toBe('')
    expect(text('Generate view, empty prompt')).toContain('Write a prompt.')
    expect(specimen('Generate view, no key').querySelector('textarea')?.value).toBe('https://api.pixellab.ai/v2')
    expect(text('Generate view, ready with a price')).toContain('About $0.03 for 4 pictures')
    expect(text('Generate view, price not known')).toContain('The price is not known.')
    expect(text('Generate view, no key')).toContain('Generate needs the key pixellab. Add it in Settings.')
    expect(button('Generate view, no key', 'Generate').disabled).toBe(true)
    expect(button('Generate view, working', 'Generate more').disabled).toBe(true)
    expect(field('Generate view, refine with a selection', 'Refine from Generate 1.1').checked).toBe(true)
    expect(button('Generate view, refine with a selection', 'Refine').disabled).toBe(false)
    expect(button('Generate view, refine with no selection', 'Refine').disabled).toBe(true)
  })
})
