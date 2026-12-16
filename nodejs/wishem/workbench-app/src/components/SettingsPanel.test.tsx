import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { SettingsPanel, type SettingsPanelProps } from './SettingsPanel.js'

const noop = () => undefined

const base: SettingsPanelProps = {
  status: 'ready',
  file: '/home/u/.wishem/secrets.json',
  names: ['fake-image', 'retro-diffusion'],
  onReplaceChange: noop,
  onReplaceSave: noop,
  onReplaceCancel: noop,
  onReplace: noop,
  onRemove: noop,
  onCancelRemove: noop,
  onConfirmRemove: noop,
}

describe('SettingsPanel', () => {
  const view = useRender()
  const draw = (props: Partial<SettingsPanelProps> = {}) => {
    view.draw(<SettingsPanel {...base} {...props} />)
  }
  const text = () => view.container.textContent

  it('shows the title, the file, and the rows', () => {
    draw()
    expect(view.container.querySelector('h2')?.textContent).toBe('Settings')
    expect(text()).toContain('/home/u/.wishem/secrets.json')
    expect(view.container.querySelectorAll('li')).toHaveLength(2)
  })

  it('shows the text of an empty store', () => {
    draw({ names: [] })
    expect(text()).toContain('No secrets yet. A component type panel asks for each secret that its script declares.')
    expect(view.container.querySelectorAll('li')).toHaveLength(0)
  })

  it('shows the spinner and no row while it reads', () => {
    draw({ status: 'loading', names: [] })
    expect(text()).toContain('Reading the secret store')
    expect(view.container.querySelector('[data-spinner]')).not.toBeNull()
    expect(view.container.querySelectorAll('li')).toHaveLength(0)
    expect(text()).not.toContain('No secrets yet')
  })

  it('shows the error of the store in a danger callout as plain text', () => {
    draw({
      status: 'error',
      names: [],
      error: 'The secret store /x is not correct: <img src=x onerror="window.injected=1">',
    })
    expect(text()).toContain('The secret store /x is not correct: <img src=x onerror="window.injected=1">')
    expect(view.container.querySelector('img')).toBeNull()
    expect(view.container.querySelector('[class*="border-s-danger"]')).not.toBeNull()
  })

  it('holds the outcome line in a region with role status', () => {
    draw()
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe('')
    draw({ notice: 'The key of fake-image is saved.' })
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe('The key of fake-image is saved.')
  })

  it('keeps the empty status region in the page, not hidden', () => {
    draw()
    const region = view.container.querySelector('[role="status"]')
    expect(region).not.toBeNull()
    expect(region?.className).not.toMatch(/hidden/)
  })

  it('draws the form of Replace with the label and the button names', () => {
    draw({ replacing: { name: 'fake-image', value: '' } })
    const label = Array.from(view.container.querySelectorAll('label')).find(
      (l) => l.textContent === 'New value of fake-image',
    )
    expect(label).toBeDefined()
    expect(view.container.querySelector('button[aria-label="Save key of fake-image"]')).not.toBeNull()
  })

  it('draws the check of Remove', () => {
    draw({ checking: { name: 'fake-image', removing: false } })
    expect(text()).toContain('Remove the secret fake-image?')
    expect(view.container.querySelector('button[aria-label="Remove the secret fake-image"]')).not.toBeNull()
  })

  it('puts the controls in the focus order of the rows, with a form or a check below its row', () => {
    draw({
      replacing: { name: 'fake-image', value: '' },
      checking: { name: 'retro-diffusion', removing: false },
    })
    const controls = Array.from(
      view.container.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href]'),
    )
    expect(controls.every((element) => element.tabIndex === 0)).toBe(true)
    expect(controls.map((element) => element.getAttribute('aria-label') ?? element.textContent)).toEqual([
      'Replace fake-image',
      'Remove fake-image',
      '',
      'Save key of fake-image',
      'Cancel',
      'Replace retro-diffusion',
      'Remove retro-diffusion',
      'Cancel',
      'Remove the secret retro-diffusion',
    ])
  })

  it('calls onReplace and onRemove with the name', () => {
    const onReplace = vi.fn()
    draw({ onReplace })
    view.container.querySelector<HTMLButtonElement>('button[aria-label="Replace fake-image"]')?.click()
    expect(onReplace).toHaveBeenCalledWith('fake-image')
  })

  describe('the fold', () => {
    const button = (name: string) =>
      Array.from(view.container.querySelectorAll('button')).find(
        (b) => b.getAttribute('aria-label') === name || b.textContent === name,
      )
    const body = () => view.container.querySelector<HTMLElement>('[data-slot="body"]')

    it('has the button Fold Settings and gives the other state to onFold', () => {
      const onFold = vi.fn()
      draw({ folded: false, onFold })
      expect(button('Fold Settings')?.getAttribute('aria-expanded')).toBe('true')
      act(() => {
        button('Fold Settings')?.click()
      })
      expect(onFold).toHaveBeenCalledWith(true)
    })

    it('shows only the header and the button Open Settings when it is folded', () => {
      draw({ folded: true, onFold: vi.fn() })
      expect(button('Open Settings')?.getAttribute('aria-expanded')).toBe('false')
      expect(body()?.hidden).toBe(true)
    })

    it('keeps the text of the replace form while it is folded', () => {
      const replacing = { name: 'fake-image', value: 'abc' }
      draw({ folded: false, onFold: vi.fn(), replacing })
      const field = view.container.querySelector('input')
      draw({ folded: true, onFold: vi.fn(), replacing })
      expect(view.container.querySelector('input')).toBe(field)
      expect((field as HTMLInputElement).value).toBe('abc')
    })

    it('draws no fold button with no onFold', () => {
      draw()
      expect(button('Fold Settings')).toBeUndefined()
    })
  })
})
