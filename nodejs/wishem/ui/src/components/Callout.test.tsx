import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { Callout, type Status } from './Callout.js'

const variants: Status[] = ['success', 'warning', 'danger', 'info']

describe('Callout', () => {
  const view = useRender()
  const root = () => view.container.firstElementChild
  const title = () => view.container.querySelector('[data-slot="title"]')

  it('gives each variant a different class set', () => {
    const sets = variants.map((variant) => {
      view.draw(<Callout variant={variant}>Text</Callout>)
      return root()?.className
    })
    expect(new Set(sets).size).toBe(variants.length)
  })

  it('marks only a danger callout as a shown error', () => {
    const marked = variants.filter((variant) => {
      view.draw(<Callout variant={variant}>Text</Callout>)
      return root()?.hasAttribute('data-shown-error')
    })
    expect(marked).toEqual(['danger'])
  })

  it('shows the title before the content', () => {
    view.draw(
      <Callout variant='warning' title='Check this.'>
        Two runs got stuck in room 3.
      </Callout>,
    )
    expect(title()?.textContent).toBe('Check this.')
    expect(root()?.textContent).toBe('Check this.Two runs got stuck in room 3.')
    expect(root()?.firstElementChild).toBe(title())
  })

  it('draws no title element for an empty title', () => {
    view.draw(
      <Callout variant='info' title=''>
        Text
      </Callout>,
    )
    expect(title()).toBeNull()
  })

  it('draws no title element with no title', () => {
    view.draw(<Callout variant='info'>Text</Callout>)
    expect(title()).toBeNull()
  })

  it('accepts a string and an element as children', () => {
    view.draw(<Callout variant='info'>Text</Callout>)
    expect(root()?.textContent).toBe('Text')
    view.draw(
      <Callout variant='info'>
        <em>Text</em>
      </Callout>,
    )
    expect(root()?.querySelector('em')?.textContent).toBe('Text')
  })

  it('lets the content shrink and scroll in a flex column with `fill`', () => {
    view.draw(
      <Callout variant='info' fill>
        Text
      </Callout>,
    )
    expect(root()?.className).toContain('flex min-h-0 flex-col')
    expect(root()?.lastElementChild?.className).toBe('flex min-h-0 flex-1 flex-col')
  })

  it('draws no flex column without `fill`', () => {
    view.draw(<Callout variant='info'>Text</Callout>)
    expect(root()?.className).not.toContain('flex')
    expect(root()?.lastElementChild?.className).toBe('')
  })
})
