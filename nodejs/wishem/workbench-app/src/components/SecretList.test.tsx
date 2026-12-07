import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf } from '../test/secrets-dom.js'
import { SecretList, type SecretListProps } from './SecretList.js'

const noop = () => undefined

describe('SecretList', () => {
  const view = useRender()
  const base: SecretListProps = {
    names: ['fake-image', 'retro-diffusion'],
    onReplace: noop,
    onRemove: noop,
    renderForm: (name) => <input aria-label={`New value of ${name}`} />,
    renderCheck: () => <button type='button'>{`Cancel`}</button>,
  }
  const draw = (props: Partial<SecretListProps> = {}) => {
    view.draw(<SecretList {...base} {...props} />)
  }

  it('shows the heading Secrets and one row for each name with named buttons', () => {
    draw()
    expect(view.container.querySelector('h3')?.textContent).toBe('Secrets')
    const rows = Array.from(view.container.querySelectorAll('li')).map((li) => li.textContent)
    expect(rows).toEqual(['fake-imageReplaceRemove', 'retro-diffusionReplaceRemove'])
    expect(buttonOf(view.container, 'Replace fake-image')?.textContent).toBe('Replace')
    expect(buttonOf(view.container, 'Remove retro-diffusion')?.textContent).toBe('Remove')
  })

  it('calls the handlers with the name', () => {
    const onReplace = vi.fn()
    const onRemove = vi.fn()
    draw({ onReplace, onRemove })
    pressElement(buttonOf(view.container, 'Replace retro-diffusion') as HTMLElement)
    pressElement(buttonOf(view.container, 'Remove fake-image') as HTMLElement)
    expect(onReplace).toHaveBeenCalledWith('retro-diffusion')
    expect(onRemove).toHaveBeenCalledWith('fake-image')
  })

  it('shows names with markup as plain text', () => {
    draw({ names: ['<img src=x onerror="window.injected=1">'] })
    expect(view.container.querySelector('img')).toBeNull()
  })

  it('shows the form in the row and moves the focus to its field', () => {
    draw()
    draw({ replacing: 'fake-image' })
    const li = view.container.querySelector('li')
    expect(li?.querySelector('input')).not.toBeNull()
    expect(document.activeElement).toBe(li?.querySelector('input'))
  })

  it('moves the focus to Replace of the row when the form closes', () => {
    draw()
    draw({ replacing: 'fake-image' })
    draw({})
    expect(document.activeElement).toBe(buttonOf(view.container, 'Replace fake-image'))
  })

  it('moves the focus to Cancel of the check, then back to Remove of the row', () => {
    draw()
    draw({ checking: 'fake-image' })
    expect(document.activeElement).toBe(buttonOf(view.container, 'Cancel'))
    draw({})
    expect(document.activeElement).toBe(buttonOf(view.container, 'Remove fake-image'))
  })

  it('moves the focus to the heading when the row is gone', () => {
    draw()
    draw({ checking: 'fake-image' })
    draw({ names: ['retro-diffusion'] })
    expect(document.activeElement).toBe(view.container.querySelector('h3'))
  })

  it('moves no focus at the first draw with an open check', () => {
    draw({ checking: 'fake-image' })
    expect(document.activeElement).toBe(document.body)
  })

  it('disables the row buttons', () => {
    draw({ disabled: true })
    expect(buttonOf(view.container, 'Replace fake-image')?.disabled).toBe(true)
  })
})
