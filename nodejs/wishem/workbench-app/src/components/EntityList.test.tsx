import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EntityList, type EntityListItem, type EntityListProps } from './EntityList.js'

const items: EntityListItem[] = [
  { id: 'e_99969ed3-aaaa', name: 'Color, Counter', shortId: 'e_99969ed3', enabled: true },
  { id: 'e_5f0c1d2e-bbbb', name: 'Switch', shortId: 'e_5f0c1d2e', enabled: true },
]

describe('EntityList', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const draw = (props: Partial<EntityListProps> = {}) => {
    act(() => {
      root.render(<EntityList items={items} onSelect={() => undefined} {...props} />)
    })
  }
  const buttons = () => Array.from(container.querySelectorAll('button'))
  const leaves = (button?: Element) =>
    Array.from(button?.querySelectorAll('span') ?? []).filter((span) => span.children.length === 0)

  it('marks the label and the short ID of each item for the guide scripts, also for a disabled entity', () => {
    draw({ items: [items[0], { ...items[1], enabled: false }] })
    const marks = buttons().map((button) => [
      button.querySelector('[data-entity-name]')?.textContent,
      button.querySelector('[data-entity-id]')?.textContent,
    ])
    expect(marks).toEqual([
      ['Color, Counter', 'e_99969ed3'],
      ['Switch', 'e_5f0c1d2e'],
    ])
  })

  it('is a nav named Entities', () => {
    draw()
    expect(container.querySelector('nav')?.getAttribute('aria-label')).toBe('Entities')
  })

  it('shows the label Entities and the count as mono labels in fg-muted', () => {
    draw()
    const labels = Array.from(container.querySelectorAll('nav > div > span'))
    expect(labels.map((label) => label.textContent)).toEqual(['Entities', '2'])
    for (const label of labels) {
      expect(label.classList.contains('font-mono')).toBe(true)
      expect(label.classList.contains('text-fg-muted')).toBe(true)
    }
  })

  it('shows one button for each item, with the name and the short ID', () => {
    draw()
    expect(buttons().map((button) => leaves(button).map((span) => span.textContent))).toEqual([
      ['Color, Counter', 'e_99969ed3'],
      ['Switch', 'e_5f0c1d2e'],
    ])
    const [name, id] = leaves(buttons()[0])
    expect(name.classList.contains('text-fg')).toBe(true)
    expect(id.classList.contains('font-mono')).toBe(true)
    expect(id.classList.contains('text-fg-muted')).toBe(true)
  })

  it('marks only the selected item with aria-current and an accent name', () => {
    draw({ selected: 'e_5f0c1d2e-bbbb' })
    expect(buttons().map((button) => button.getAttribute('aria-current'))).toEqual([null, 'true'])
    expect(leaves(buttons()[1])[0]?.classList.contains('text-accent-text')).toBe(true)
    expect(leaves(buttons()[0])[0]?.classList.contains('text-accent-text')).toBe(false)
  })

  it('marks no item when nothing is selected', () => {
    draw()
    expect(buttons().every((button) => !button.hasAttribute('aria-current'))).toBe(true)
  })

  it('calls onSelect with the ID of a clicked item', () => {
    const onSelect = vi.fn()
    draw({ onSelect })
    act(() => {
      buttons()[1]?.click()
    })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('e_5f0c1d2e-bbbb')
  })

  it('selects with the click that Enter and Space make, and keeps the focus on the item', () => {
    const onSelect = vi.fn()
    draw({ onSelect })
    const button = buttons()[0]
    act(() => {
      button.focus()
    })
    // A button turns Enter and Space into a click.
    act(() => {
      button.click()
    })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('e_99969ed3-aaaa')
    expect(document.activeElement).toBe(button)
  })

  it('shows the badge Disabled after the name of a disabled entity, and in its accessible name', () => {
    draw({ items: [{ ...items[0], enabled: false }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual(['Color, Counter', 'Disabled', 'e_99969ed3'])
    expect(first.textContent).toContain('Disabled')
    expect(second.textContent).not.toContain('Disabled')
  })

  it('shows no badge for an enabled entity', () => {
    draw()
    expect(container.textContent).not.toContain('Disabled')
  })

  it('shows the zero state when there is no item', () => {
    draw({ items: [] })
    expect(container.querySelector('nav')?.getAttribute('aria-label')).toBe('Entities')
    expect(container.querySelectorAll('button')).toHaveLength(0)
    expect(container.textContent).toContain('No entities yet.')
  })

  it('shows the badge Script error after the name of an item with a script error, and in its accessible name', () => {
    draw({ items: [{ ...items[0], scriptError: true }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual(['Color, Counter', 'Script error', 'e_99969ed3'])
    expect(first.textContent).toContain('Script error')
    expect(leaves(first)[1].classList.contains('text-danger-text')).toBe(true)
    expect(second.textContent).not.toContain('Script error')
  })

  it('shows the badges Disabled and Script error together', () => {
    draw({ items: [{ ...items[0], enabled: false, scriptError: true }, items[1]] })
    expect(leaves(buttons()[0]).map((span) => span.textContent)).toEqual([
      'Color, Counter',
      'Disabled',
      'Script error',
      'e_99969ed3',
    ])
  })

  it('shows the badge Script error after the name of an item with a script error, and in its accessible name', () => {
    draw({ items: [{ ...items[0], scriptError: true }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual(['Color, Counter', 'Script error', 'e_99969ed3'])
    expect(first.textContent).toContain('Script error')
    expect(leaves(first)[1].classList.contains('text-danger-text')).toBe(true)
    expect(second.textContent).not.toContain('Script error')
  })

  it('shows the badges Disabled and Script error together', () => {
    draw({ items: [{ ...items[0], enabled: false, scriptError: true }, items[1]] })
    expect(leaves(buttons()[0]).map((span) => span.textContent)).toEqual([
      'Color, Counter',
      'Disabled',
      'Script error',
      'e_99969ed3',
    ])
  })

  it('shows the badge Script waits after the badge Script error, and in the accessible name', () => {
    draw({ items: [{ ...items[0], scriptError: true, scriptWaits: true }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual([
      'Color, Counter',
      'Script error',
      'Script waits',
      'e_99969ed3',
    ])
    expect(first.textContent).toContain('Script waits')
    expect(leaves(first)[2].classList.contains('text-warning-text')).toBe(true)
    expect(second.textContent).not.toContain('Script waits')
  })
})
