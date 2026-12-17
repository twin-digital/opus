import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { StageControls } from './StageControls.js'

describe('StageControls', () => {
  const view = useRender()
  const buttons = () => Array.from(view.container.querySelectorAll('button'))
  const toggle = () => buttons().find((button) => button.textContent.includes('Selection outline'))

  it('draws Larger stage, the toggle, and the hint in one wrapping row when it gets larger', () => {
    view.draw(<StageControls larger={{ pressed: false, onPress: vi.fn() }} outline onOutline={vi.fn()} />)
    expect(buttons().map((button) => button.textContent.replace('✓', ''))).toEqual([
      'Larger stage',
      'Selection outline',
    ])
    expect(view.container.querySelector('p')?.textContent).toBe('Alt+click selects an entity.')
    const row = view.container.firstElementChild
    expect(row?.className).toContain('flex-wrap')
    expect(view.container.querySelector('p')?.className).toContain('text-small')
    expect(view.container.querySelector('p')?.className).toContain('text-fg-muted')
  })

  it('draws no Larger stage with no larger', () => {
    view.draw(<StageControls outline onOutline={vi.fn()} />)
    expect(buttons()).toHaveLength(1)
    expect(toggle()).toBeDefined()
    expect(view.container.querySelector('p')?.textContent).toBe('Alt+click selects an entity.')
  })

  it('sets aria-pressed of the toggle from outline', () => {
    view.draw(<StageControls outline onOutline={vi.fn()} />)
    expect(toggle()?.getAttribute('aria-pressed')).toBe('true')
    view.draw(<StageControls outline={false} onOutline={vi.fn()} />)
    expect(toggle()?.getAttribute('aria-pressed')).toBe('false')
  })

  it('reports the other state of the toggle', () => {
    const onOutline = vi.fn()
    view.draw(<StageControls outline onOutline={onOutline} />)
    act(() => {
      toggle()?.click()
    })
    expect(onOutline).toHaveBeenLastCalledWith(false)
    view.draw(<StageControls outline={false} onOutline={onOutline} />)
    act(() => {
      toggle()?.click()
    })
    expect(onOutline).toHaveBeenLastCalledWith(true)
  })

  it('reports the other state of Larger stage', () => {
    const onPress = vi.fn()
    view.draw(<StageControls larger={{ pressed: false, onPress }} outline onOutline={vi.fn()} />)
    act(() => {
      buttons()[0]?.click()
    })
    expect(onPress).toHaveBeenCalledWith(true)
  })
})
