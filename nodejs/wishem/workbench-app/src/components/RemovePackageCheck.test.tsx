import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { RemovePackageCheck, type RemovePackageCheckProps } from './RemovePackageCheck.js'

describe('RemovePackageCheck', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === name)

  const draw = (props: Partial<RemovePackageCheckProps> = {}) => {
    const onCancel = vi.fn()
    const onRemove = vi.fn()
    view.draw(
      <RemovePackageCheck
        name='noise'
        side='product'
        scripts={['scripts/Count.ts', 'scripts/Color.ts']}
        onCancel={onCancel}
        onRemove={onRemove}
        {...props}
      />,
    )
    return { onCancel, onRemove }
  }

  it('shows the title with the name and the side', () => {
    draw()
    expect(text()).toContain('Remove noise from the product?')
    draw({ name: '@scope/pkg', side: 'workbench' })
    expect(text()).toContain('Remove @scope/pkg from the workbench?')
  })

  it('shows the warning and the scripts in a list', () => {
    draw()
    expect(text()).toContain(
      'These scripts import noise. They fail to load after Stop and Run, or after a restart of the workbench.',
    )
    expect(Array.from(view.container.querySelectorAll('li')).map((item) => item.textContent)).toEqual([
      'scripts/Count.ts',
      'scripts/Color.ts',
    ])
  })

  it('shows `No script imports <name>.` with no script', () => {
    draw({ scripts: [] })
    expect(text()).toContain('No script imports noise.')
    expect(text()).not.toContain('These scripts import')
    expect(view.container.querySelector('ul')).toBeNull()
  })

  it('calls onCancel and onRemove', () => {
    const { onCancel, onRemove } = draw()
    pressElement(button('Cancel') ?? view.container)
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onRemove).not.toHaveBeenCalled()
    pressElement(button('Remove') ?? view.container)
    expect(onRemove).toHaveBeenCalledOnce()
  })

  it('shows the loading state of `Remove` and ignores a press while removing', () => {
    const { onRemove } = draw({ removing: true })
    const remove = button('Remove')
    expect(remove?.getAttribute('aria-busy')).toBe('true')
    pressElement(remove ?? view.container)
    expect(onRemove).not.toHaveBeenCalled()
  })

  it('uses the warning callout and the danger button', () => {
    draw()
    expect(view.container.querySelector('[data-slot="title"]')?.className).toContain('text-warning-text')
    expect(button('Remove')?.className).toContain('bg-danger')
  })
})
