// The waits: none.
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { heldRun, keyDown, loseFocus, typeInto } from '../test/drive.js'
import { AssetSize, type AssetSizeProps } from './AssetSize.js'

describe('AssetSize', () => {
  const screen = useRender()
  const onCommit = vi.fn((_size: unknown): Promise<string | undefined> => Promise.resolve(undefined))

  beforeEach(() => {
    onCommit.mockReset()
  })

  const draw = (props: Partial<AssetSizeProps> = {}) => {
    screen.draw(<AssetSize width={32} height={16} disabled={false} onCommit={onCommit} {...props} />)
  }
  const field = (label: string) =>
    Array.from(screen.container.querySelectorAll('input')).find(
      (input) => input.labels?.[0]?.textContent === label,
    ) as HTMLInputElement
  const problem = () => screen.container.querySelector('[data-shown-error]')?.textContent
  const commit = async (width: string, height: string) => {
    typeInto(field('Width'), width)
    typeInto(field('Height'), height)
    await act(async () => {
      keyDown(field('Height'), 'Enter')
      await Promise.resolve()
    })
  }

  it('shows the size, or two empty fields', () => {
    draw()
    expect([field('Width').value, field('Height').value]).toEqual(['32', '16'])
    draw({ width: undefined, height: undefined })
    expect([field('Width').value, field('Height').value]).toEqual(['', ''])
  })

  it('gives the two values at Enter', async () => {
    draw()
    await commit('8', '8')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ width: 8, height: 8 })
  })

  it('clears the size with two empty fields', async () => {
    draw()
    await commit('', '')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ width: null, height: null })
  })

  it.each([
    ['0', '8'],
    ['1025', '8'],
    ['1.5', '8'],
    ['x', '8'],
    ['8', ''],
    ['', '8'],
  ])('shows From 1 to 1024 for %o and %o, and gives nothing', async (width, height) => {
    draw()
    await commit(width, height)
    expect(problem()).toBe('From 1 to 1024')
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('takes 1 and 1024', async () => {
    draw()
    await commit('1', '1024')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ width: 1, height: 1024 })
  })

  it('gives nothing with no change', async () => {
    draw()
    await commit('32', '16')
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('commits when the focus leaves the two fields, and not between them', async () => {
    draw()
    act(() => {
      field('Width').focus()
    })
    typeInto(field('Width'), '8')
    act(() => {
      field('Height').focus()
    })
    expect(onCommit).not.toHaveBeenCalled()
    await act(async () => {
      field('Height').blur()
      await Promise.resolve()
    })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ width: 8, height: 16 })
  })

  it('disables the fields while the plan runs, and shows the problem of a refusal', async () => {
    const held = heldRun()
    draw({ onCommit: held.run })
    act(() => {
      field('Height').focus()
    })
    await commit('8', '8')
    expect([field('Width').disabled, field('Height').disabled]).toEqual([true, true])
    expect(screen.container.textContent).toContain('Saving')
    loseFocus()
    expect(document.activeElement).toBe(document.body)
    await held.end('The size is refused.')
    expect([field('Width').disabled, field('Height').disabled]).toEqual([false, false])
    expect(document.activeElement).toBe(field('Height'))
    expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. The size is refused.')
    expect(field('Width').value).toBe('8')
  })

  it('disables the fields with no input port', () => {
    draw({ disabled: true })
    expect([field('Width').disabled, field('Height').disabled]).toEqual([true, true])
  })

  it('draws a first text that is not valid, for the style guide', () => {
    draw({ initial: { width: '0', height: '16', state: 'invalid' } })
    expect(problem()).toBe('From 1 to 1024')
  })

  it('draws a first state saving, for the style guide', () => {
    draw({ initial: { state: 'saving' } })
    expect(field('Width').disabled).toBe(true)
  })
})
