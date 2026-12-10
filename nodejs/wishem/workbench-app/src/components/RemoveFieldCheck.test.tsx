import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf, pressKey } from '../test/secrets-dom.js'
import { RemoveFieldCheck } from './RemoveFieldCheck.js'

describe('RemoveFieldCheck', () => {
  const view = useRender()

  it('asks the question with the label and the count', () => {
    view.draw(<RemoveFieldCheck label='x' count={{ entities: 2, assets: 0 }} onCancel={vi.fn()} onRemove={vi.fn()} />)
    expect(view.container.textContent).toContain('Remove the field x? 2 entities have a value. The values are lost.')
  })

  it('uses the count text for an entity and an asset', () => {
    view.draw(<RemoveFieldCheck label='x' count={{ entities: 2, assets: 1 }} onCancel={vi.fn()} onRemove={vi.fn()} />)
    expect(view.container.textContent).toContain('2 entities and 1 asset have a value.')
  })

  it('names the danger button with the field and calls the handlers', () => {
    const onCancel = vi.fn()
    const onRemove = vi.fn()
    view.draw(<RemoveFieldCheck label='x' count={{ entities: 1, assets: 0 }} onCancel={onCancel} onRemove={onRemove} />)
    const remove = buttonOf(view.container, 'Remove the field x')
    expect(remove?.textContent).toBe('Remove')
    expect(remove?.className).toContain('bg-danger')
    pressElement(remove as HTMLElement)
    pressElement(buttonOf(view.container, 'Cancel') as HTMLElement)
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows the warning callout', () => {
    view.draw(<RemoveFieldCheck label='x' count={{ entities: 1, assets: 0 }} onCancel={vi.fn()} onRemove={vi.fn()} />)
    expect(view.container.querySelector('[data-variant="warning"], .bg-warning, [class*="warning"]')).not.toBeNull()
  })

  it('shows the loading state while it removes', () => {
    view.draw(
      <RemoveFieldCheck label='x' count={{ entities: 1, assets: 0 }} removing onCancel={vi.fn()} onRemove={vi.fn()} />,
    )
    expect(buttonOf(view.container, 'Remove the field x')?.getAttribute('aria-busy')).toBe('true')
  })

  it('calls onCancel on Escape', () => {
    const onCancel = vi.fn()
    view.draw(<RemoveFieldCheck label='x' count={{ entities: 1, assets: 0 }} onCancel={onCancel} onRemove={vi.fn()} />)
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows a refusal as an alert in plain text', () => {
    view.draw(
      <RemoveFieldCheck
        label='x'
        count={{ entities: 1, assets: 0 }}
        error='<b>No.</b>'
        onCancel={vi.fn()}
        onRemove={vi.fn()}
      />,
    )
    const alert = view.container.querySelector('[role="alert"]')
    expect(alert?.textContent).toBe('<b>No.</b>')
    expect(alert?.querySelector('b')).toBeNull()
    expect(alert?.closest('[class*="border-s-warning"]')).toBeNull()
  })
})
