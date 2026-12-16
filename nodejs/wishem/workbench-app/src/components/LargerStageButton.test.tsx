import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { LargerStageButton } from './LargerStageButton.js'

describe('LargerStageButton', () => {
  const view = useRender()
  const button = () => view.container.querySelector('button')

  it('has the text Larger stage and aria-pressed false when it is not pressed', () => {
    view.draw(<LargerStageButton pressed={false} onPress={vi.fn()} />)
    expect(button()?.textContent).toBe('Larger stage')
    expect(button()?.getAttribute('aria-pressed')).toBe('false')
  })

  it('has aria-pressed true when it is pressed', () => {
    view.draw(<LargerStageButton pressed onPress={vi.fn()} />)
    expect(button()?.getAttribute('aria-pressed')).toBe('true')
  })

  it('gives the other state to onPress', () => {
    const onPress = vi.fn()
    view.draw(<LargerStageButton pressed={false} onPress={onPress} />)
    act(() => {
      button()?.click()
    })
    expect(onPress).toHaveBeenCalledWith(true)
    view.draw(<LargerStageButton pressed onPress={onPress} />)
    act(() => {
      button()?.click()
    })
    expect(onPress).toHaveBeenLastCalledWith(false)
  })
})
