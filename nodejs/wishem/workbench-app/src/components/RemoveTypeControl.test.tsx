import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, flush, pressKey, press } from '../test/secrets-dom.js'
import type { ChangeOutcome } from './FieldRow.js'
import { RemoveTypeControl, type RemoveTypeControlProps } from './RemoveTypeControl.js'

const unused = { entities: 0, assets: 0 }

describe('RemoveTypeControl', () => {
  const view = useRender()
  const draw = (props: Partial<RemoveTypeControlProps> = {}) => {
    view.draw(
      <RemoveTypeControl
        label='Player'
        count={unused}
        disabled={false}
        onRemove={() => Promise.resolve({ saved: true })}
        {...props}
      />,
    )
  }
  const text = () => view.container.textContent

  it('shows the danger button and nothing else at first', () => {
    draw()
    const button = buttonOf(view.container, 'Remove component type')
    expect(button?.className).toContain('bg-danger')
    expect(text()).toBe('Remove component type')
  })

  it('refuses while a component has the type and sends no input', () => {
    const onRemove = vi.fn()
    draw({ count: { entities: 1, assets: 0 }, onRemove })
    press(view.container, 'Remove component type')
    expect(text()).toContain(
      'Player cannot be removed. 1 entity has a component of this type. Remove the components first.',
    )
    expect(buttonOf(view.container, 'Close')).toBeDefined()
    expect(buttonOf(view.container, 'Remove')).toBeUndefined()
    expect(onRemove).not.toHaveBeenCalled()
  })

  it('counts the entities and the assets in the refusal', () => {
    draw({ count: { entities: 2, assets: 1 } })
    press(view.container, 'Remove component type')
    expect(text()).toContain('Player cannot be removed. 2 entities and 1 asset have a component of this type.')
  })

  it('closes the refusal and gives the focus back to the button', () => {
    draw({ count: { entities: 1, assets: 0 } })
    press(view.container, 'Remove component type')
    press(view.container, 'Close')
    expect(text()).toBe('Remove component type')
    expect(document.activeElement).toBe(buttonOf(view.container, 'Remove component type'))
  })

  it('asks before it removes a type with no component', () => {
    const onRemove = vi.fn()
    draw({ onRemove })
    press(view.container, 'Remove component type')
    expect(text()).toContain('Remove the component type Player? Its definition file is removed.')
    expect(onRemove).not.toHaveBeenCalled()
    const remove = buttonOf(view.container, 'Remove the component type Player')
    expect(remove?.className).toContain('bg-danger')
  })

  it('sends one input when the danger button is pressed twice', async () => {
    const onRemove = vi.fn(() => new Promise<ChangeOutcome>(() => undefined))
    draw({ onRemove })
    press(view.container, 'Remove component type')
    press(view.container, 'Remove the component type Player')
    press(view.container, 'Remove the component type Player')
    await flush()
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('cancels with the button and with Escape, and gives the focus back', () => {
    draw()
    const open = buttonOf(view.container, 'Remove component type')
    press(view.container, 'Remove component type')
    press(view.container, 'Cancel')
    expect(text()).toBe('Remove component type')
    expect(document.activeElement).toBe(open)
    press(view.container, 'Remove component type')
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(text()).toBe('Remove component type')
    expect(document.activeElement).toBe(open)
  })

  it('shows the refusal text of the store and keeps the check', async () => {
    draw({ onRemove: () => Promise.resolve({ saved: false, reason: 'The store refused the input.' }) })
    press(view.container, 'Remove component type')
    press(view.container, 'Remove the component type Player')
    await flush()
    const alert = view.container.querySelector('[role="alert"]')
    expect(alert?.textContent).toBe('The store refused the input.')
    expect(alert?.closest('[class*="border-s-warning"]')).toBeNull()
    expect(buttonOf(view.container, 'Remove the component type Player')).toBeDefined()
  })

  it('shows the loading state of Remove while the input is in flight', async () => {
    draw({ onRemove: () => new Promise<ChangeOutcome>(() => undefined) })
    press(view.container, 'Remove component type')
    press(view.container, 'Remove the component type Player')
    await flush()
    expect(buttonOf(view.container, 'Remove the component type Player')?.getAttribute('aria-busy')).toBe('true')
  })

  it('shows a failure text for a rejected input', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    draw({ onRemove: () => Promise.reject(new Error('boom')) })
    press(view.container, 'Remove component type')
    press(view.container, 'Remove the component type Player')
    await flush()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe(
      'The workbench failed to apply the change.',
    )
    error.mockRestore()
  })

  it('is disabled with no input port', () => {
    draw({ disabled: true })
    expect(buttonOf(view.container, 'Remove component type')?.disabled).toBe(true)
  })

  it('starts open and loading for the style guide', () => {
    draw({ initial: { removing: true } })
    expect(buttonOf(view.container, 'Remove the component type Player')?.getAttribute('aria-busy')).toBe('true')
  })

  it('starts open with a refusal for the style guide', () => {
    draw({ initial: { error: 'The store refused the input.' } })
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('The store refused the input.')
  })
})
