import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf, pressKey } from '../test/secrets-dom.js'
import { RemoveSecretCheck } from './RemoveSecretCheck.js'

describe('RemoveSecretCheck', () => {
  const view = useRender()

  it('asks the question with the name', () => {
    view.draw(<RemoveSecretCheck name='fake-image' onCancel={vi.fn()} onRemove={vi.fn()} />)
    expect(view.container.textContent).toContain(
      'Remove the secret fake-image? A script that declares it shows Needs a key until you add it again.',
    )
  })

  it('names the danger button with the secret and calls the handlers', () => {
    const onCancel = vi.fn()
    const onRemove = vi.fn()
    view.draw(<RemoveSecretCheck name='fake-image' onCancel={onCancel} onRemove={onRemove} />)
    const remove = buttonOf(view.container, 'Remove the secret fake-image')
    expect(remove?.textContent).toBe('Remove')
    expect(remove?.className).toContain('bg-danger')
    pressElement(remove as HTMLElement)
    pressElement(buttonOf(view.container, 'Cancel') as HTMLElement)
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows the loading state while it removes', () => {
    view.draw(<RemoveSecretCheck name='fake-image' removing onCancel={vi.fn()} onRemove={vi.fn()} />)
    expect(buttonOf(view.container, 'Remove the secret fake-image')?.getAttribute('aria-busy')).toBe('true')
  })

  it('closes on Escape', () => {
    const onCancel = vi.fn()
    view.draw(<RemoveSecretCheck name='fake-image' onCancel={onCancel} onRemove={vi.fn()} />)
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows a refusal as an alert in plain text', () => {
    view.draw(
      <RemoveSecretCheck
        name='fake-image'
        error='<b>The secret store has no secret.</b>'
        onCancel={vi.fn()}
        onRemove={vi.fn()}
      />,
    )
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('<b>The secret store has no secret.</b>')
    expect(view.container.querySelector('b')).toBeNull()
  })

  it('moves no focus when it draws', () => {
    view.draw(<RemoveSecretCheck name='fake-image' onCancel={vi.fn()} onRemove={vi.fn()} />)
    expect(document.activeElement).toBe(document.body)
  })
})
