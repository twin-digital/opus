import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf, pressKey } from '../test/secrets-dom.js'
import { RemoveCheck, type RemoveCheckProps } from './RemoveCheck.js'
import type { RemovalHolder } from './removal.js'

const holder = (patch: Partial<RemovalHolder> = {}): RemovalHolder => ({
  store: 'product',
  ownerKind: 'entity',
  owner: 'e_00000000-0000-4000-8000-000000000102',
  ownerText: 'Link · e_00000000',
  component: 'c_00000000-0000-4000-8000-000000000302',
  field: 'fld_00000000-0000-4000-8000-000000000002',
  fieldLabel: 'to',
  ...patch,
})

const props = (patch: Partial<RemoveCheckProps> = {}): RemoveCheckProps => ({
  kind: 'entity',
  name: 'Counter, Color',
  shortId: 'e_99969ED3',
  impact: { values: 2, blocking: [], broken: [] },
  store: 'product',
  onCancel: vi.fn(),
  onRemove: vi.fn(),
  onSelectHolder: vi.fn(),
  ...patch,
})

describe('RemoveCheck', () => {
  const view = useRender()
  const draw = (patch: Partial<RemoveCheckProps> = {}) => {
    const value = props(patch)
    view.draw(<RemoveCheck {...value} />)
    return value
  }
  const text = () => view.container.textContent

  it('asks the question of an entity with the values in plural', () => {
    draw()
    expect(text()).toContain('Remove the entity Counter, Color · e_99969ED3?')
    expect(text()).toContain('It loses 2 values.')
  })

  it('asks the question of a component with one value', () => {
    draw({ kind: 'component', name: 'Counter', shortId: 'c_3B9F1D2E', impact: { values: 1, blocking: [], broken: [] } })
    expect(text()).toContain('Remove the component Counter · c_3B9F1D2E?')
    expect(text()).toContain('It loses 1 value.')
    expect(text()).not.toContain('1 values')
  })

  it('shows no line of values when the removal drops none', () => {
    draw({ impact: { values: 0, blocking: [], broken: [] } })
    expect(text()).not.toContain('It loses')
  })

  it('shows Cancel and the danger button Remove, and each calls its handler', () => {
    const value = draw()
    const remove = buttonOf(view.container, 'Remove')
    expect(remove?.className).toContain('bg-danger')
    pressElement(remove as HTMLElement)
    pressElement(buttonOf(view.container, 'Cancel') as HTMLElement)
    expect(value.onRemove).toHaveBeenCalledTimes(1)
    expect(value.onCancel).toHaveBeenCalledTimes(1)
  })

  it('puts the focus on Cancel when it opens', () => {
    draw()
    expect(document.activeElement).toBe(buttonOf(view.container, 'Cancel'))
  })

  it('calls onCancel on Escape', () => {
    const value = draw()
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(value.onCancel).toHaveBeenCalledTimes(1)
    expect(value.onRemove).not.toHaveBeenCalled()
  })

  it('lists the fields that the removal breaks, with the model name of another store', () => {
    draw({
      impact: {
        values: 2,
        blocking: [],
        broken: [
          holder({ store: 'store', fieldLabel: 'target', ownerText: 'Generator · e_0F1E2D3C' }),
          holder({ store: 'product', fieldLabel: 'link', ownerText: 'Other · e_11111111' }),
        ],
      },
    })
    expect(text()).toContain('These fields name a component that the removal removes. They show as not valid after it:')
    expect(text()).toContain('target of Generator · e_0F1E2D3C (Workbench)')
    expect(text()).toMatch(/link of Other · e_11111111(?! \()/)
    expect(buttonOf(view.container, 'Remove')).toBeDefined()
  })

  it('names the Product model for a field of the product when the panel shows the workbench', () => {
    draw({
      store: 'store',
      impact: {
        values: 0,
        blocking: [],
        broken: [holder({ store: 'product', fieldLabel: 'x', ownerText: 'A · e_1' })],
      },
    })
    expect(text()).toContain('x of A · e_1 (Product)')
  })

  it('shows a blocking field as a quiet button with the accessible name, and no Remove', () => {
    const value = draw({ impact: { values: 2, blocking: [holder()], broken: [] } })
    expect(text()).toContain('These fields name the entity. Clear each one first:')
    const select = buttonOf(view.container, 'Select Link · e_00000000')
    expect(select?.textContent).toBe('to of Link · e_00000000')
    expect(select?.className).not.toContain('bg-danger')
    pressElement(select as HTMLElement)
    expect(value.onSelectHolder).toHaveBeenCalledWith(holder())
    expect(buttonOf(view.container, 'Cancel')).toBeDefined()
    expect(buttonOf(view.container, 'Remove')).toBeUndefined()
  })

  it('shows a blocking holder in an asset as a line with no button', () => {
    draw({
      impact: {
        values: 0,
        blocking: [holder({ ownerKind: 'asset', ownerText: 'ring · a_5f0e1d2c' })],
        broken: [],
      },
    })
    expect(text()).toContain('to of ring · a_5f0e1d2c')
    expect(view.container.querySelectorAll('button')).toHaveLength(1)
  })

  it('shows the loading state of Remove', () => {
    draw({ removing: true })
    expect(buttonOf(view.container, 'Remove')?.getAttribute('aria-busy')).toBe('true')
  })

  it('shows a refusal as an alert in plain text above the buttons', () => {
    draw({ error: '<b>No entity has the ID "e_0"</b>' })
    const alert = view.container.querySelector('[role="alert"]')
    expect(alert?.textContent).toBe('<b>No entity has the ID "e_0"</b>')
    expect(alert?.className).toContain('text-danger-text')
    expect(view.container.querySelector('b')).toBeNull()
    const cancel = buttonOf(view.container, 'Cancel') as HTMLElement
    expect(alert?.compareDocumentPosition(cancel) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows no alert without a refusal', () => {
    draw()
    expect(view.container.querySelector('[role="alert"]')).toBeNull()
  })
})
