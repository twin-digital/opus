import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { PackageList, type PackageListProps, type PackageRow } from './PackageList.js'

const NOISE: PackageRow = { name: 'noise', range: '^1.0.0', version: '1.0.0', dev: false }
const PNG: PackageRow = { name: 'png', range: '~2.1.0', dev: true }

describe('PackageList', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const button = (name: string) => view.container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
  const heading = () => view.container.querySelector('h3')

  const draw = (props: Partial<PackageListProps> = {}) => {
    const onRemove = vi.fn()
    const full: PackageListProps = { side: 'product', rows: [NOISE, PNG], onRemove, ...props }
    view.draw(<PackageList {...full} />)
    return { props: full, onRemove }
  }

  it('shows the side as a heading that a script can focus', () => {
    draw({ side: 'workbench' })
    expect(heading()?.textContent).toBe('Workbench')
    expect(heading()?.tabIndex).toBe(-1)
  })

  it('shows the name, the range, and the version of a row', () => {
    draw({ rows: [NOISE] })
    const row = view.container.querySelector('li')
    expect(row?.textContent).toContain('noise')
    expect(row?.textContent).toContain('^1.0.0')
    expect(row?.textContent).toContain('1.0.0')
    expect(row?.textContent).not.toContain('dev')
    expect(row?.textContent).not.toContain('Not installed')
  })

  it('shows `Not installed` and `dev` for a dev package with no version', () => {
    draw({ rows: [PNG] })
    const row = view.container.querySelector('li')
    expect(row?.textContent).toContain('Not installed')
    expect(row?.textContent).toContain('dev')
  })

  it('shows the kind and no Remove button for an optional or peer row', () => {
    draw({
      rows: [
        { name: 'opt', range: '^1.0.0', dev: false, kind: 'optional' },
        { name: 'peer', range: '^2.0.0', dev: false, kind: 'peer' },
      ],
    })
    const rows = Array.from(view.container.querySelectorAll('li'))
    expect(rows[0]?.textContent).toContain('optional')
    expect(rows[1]?.textContent).toContain('peer')
    expect(view.container.querySelector('button')).toBeNull()
    expect(text()).not.toContain('No packages.')
  })

  it('shows `No packages.` for an empty side', () => {
    draw({ rows: [] })
    expect(text()).toContain('No packages.')
    expect(view.container.querySelector('ul')).toBeNull()
  })

  it('shows the problem for a file that is not valid', () => {
    draw({ rows: 'not-valid', side: 'workbench' })
    expect(text()).toContain('workbench/package.json is not a JSON object. Correct the file.')
    expect(view.container.querySelector('li')).toBeNull()
    expect(text()).not.toContain('No packages.')
  })

  it('names each Remove button with the package', () => {
    draw()
    expect(button('Remove noise')?.textContent).toBe('Remove')
    expect(button('Remove png')?.textContent).toBe('Remove')
  })

  it('calls onRemove with the name', () => {
    const { onRemove } = draw()
    pressElement(button('Remove png') ?? view.container)
    expect(onRemove).toHaveBeenCalledExactlyOnceWith('png')
  })

  it('disables each Remove button when disabled', () => {
    const { onRemove } = draw({ disabled: true })
    expect(button('Remove noise')?.disabled).toBe(true)
    pressElement(button('Remove noise') ?? view.container)
    expect(onRemove).not.toHaveBeenCalled()
  })

  it('draws the check below the row of `checkFor` only', () => {
    draw({ check: <div data-testid='check'>Check</div>, checkFor: 'png' })
    const rows = Array.from(view.container.querySelectorAll('li'))
    expect(rows[0]?.querySelector('[data-testid="check"]')).toBeNull()
    expect(rows[1]?.querySelector('[data-testid="check"]')).not.toBeNull()
  })

  describe('focus', () => {
    const check = (
      <div>
        <button type='button'>Cancel</button>
        <button type='button'>Remove</button>
      </div>
    )

    it('draws an open check at the first draw with no focus move', () => {
      const other = document.createElement('button')
      document.body.append(other)
      other.focus()
      draw({ check, checkFor: 'noise' })
      expect(document.activeElement).toBe(other)
      other.remove()
    })

    it('moves focus to `Cancel` when the check opens', () => {
      const { props } = draw()
      view.draw(<PackageList {...props} check={check} checkFor='noise' />)
      expect(document.activeElement?.textContent).toBe('Cancel')
      expect(view.container.querySelector('li')?.contains(document.activeElement)).toBe(true)
    })

    it('moves focus to the Remove button of the row when the check closes', () => {
      const { props } = draw({ check, checkFor: 'png' })
      view.draw(<PackageList {...props} check={undefined} checkFor={undefined} />)
      expect(document.activeElement).toBe(button('Remove png'))
    })

    it('moves focus to the heading when the row is gone at the close', () => {
      const { props } = draw({ check, checkFor: 'png' })
      view.draw(<PackageList {...props} rows={[NOISE]} check={undefined} checkFor={undefined} />)
      expect(document.activeElement).toBe(heading())
    })

    it('moves focus to the heading when the Remove button is disabled at the close', () => {
      const { props } = draw({ check, checkFor: 'png' })
      view.draw(<PackageList {...props} disabled check={undefined} checkFor={undefined} />)
      expect(document.activeElement).toBe(heading())
    })

    it('moves no focus when the check stays open and the list redraws', () => {
      const { props } = draw({ check, checkFor: 'noise' })
      const other = document.createElement('button')
      document.body.append(other)
      act(() => {
        other.focus()
      })
      view.draw(<PackageList {...props} rows={[NOISE, PNG]} check={check} checkFor='noise' />)
      expect(document.activeElement).toBe(other)
      other.remove()
    })
  })
})
