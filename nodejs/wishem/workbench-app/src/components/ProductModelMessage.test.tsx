import { describe, expect, it, vi } from 'vitest'
import { ProductModelMessage } from './ProductModelMessage.js'
import { useRender } from '../test/render.js'
import { pressElement } from '../test/press.js'

describe('ProductModelMessage', () => {
  const view = useRender()
  const region = () => view.container.querySelector<HTMLElement>('section[aria-label="Product model"]')
  const button = () => view.container.querySelector<HTMLButtonElement>('button')

  it('is the region Product model', () => {
    view.draw(<ProductModelMessage />)
    expect(region()).not.toBeNull()
    expect(region()?.className).toContain('px-4')
    expect(region()?.className).toContain('py-3')
  })

  it('shows the callout of the variant danger with the title and the text', () => {
    view.draw(<ProductModelMessage />)
    const callout = region()?.querySelector<HTMLElement>('[data-shown-error]')
    expect(callout?.querySelector('[data-slot="title"]')?.textContent).toBe('The model on the disk is not correct')
    expect(region()?.textContent).toContain('The model on the disk is not correct')
    expect(region()?.textContent).toContain(
      'The product is empty until its files are correct. The problems panel names each fault.',
    )
    expect(callout).not.toBeNull()
  })

  it('shows the button Show problems that calls onShowProblems', () => {
    const onShowProblems = vi.fn()
    view.draw(<ProductModelMessage onShowProblems={onShowProblems} />)
    expect(button()?.textContent).toBe('Show problems')
    pressElement(button() as HTMLButtonElement)
    expect(onShowProblems).toHaveBeenCalledOnce()
  })

  it('shows the button after the callout', () => {
    view.draw(<ProductModelMessage onShowProblems={() => undefined} />)
    const callout = region()?.firstElementChild as HTMLElement
    expect(callout.contains(button())).toBe(false)
    expect(callout.compareDocumentPosition(button() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows no button with no onShowProblems', () => {
    view.draw(<ProductModelMessage />)
    expect(button()).toBeNull()
  })
})
