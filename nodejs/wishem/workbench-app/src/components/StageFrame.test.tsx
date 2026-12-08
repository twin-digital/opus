import { act } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { StageFrame, type StageFrameProps } from './StageFrame.js'

const render = (props: StageFrameProps) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<StageFrame {...props} />)
  return container
}

describe('StageFrame', () => {
  it('is a section named Stage on ground, with a line border', () => {
    const section = render({ message: 'x' }).querySelector('section')
    expect(section?.getAttribute('aria-label')).toBe('Stage')
    for (const name of ['bg-ground', 'border', 'border-line', 'rounded-sm', 'p-4', 'min-h-[212px]']) {
      expect(section?.classList.contains(name), name).toBe(true)
    }
  })

  it('scrolls in both directions and takes the height of the picture up to the free room', () => {
    const section = render({ message: 'x' }).querySelector('section')
    for (const name of ['overflow-auto', 'flex-initial', 'min-h-[212px]']) {
      expect(section?.classList.contains(name), name).toBe(true)
    }
  })

  it('does not stretch to the free room of the run area', () => {
    expect(render({ message: 'x' }).querySelector('section')?.classList.contains('flex-1')).toBe(false)
  })

  describe('keyboard stop', () => {
    const draw = (overflow: boolean, children: ReactNode) => {
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
      const spies = [
        vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(overflow ? 500 : 100),
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200),
      ]
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      act(() => {
        root.render(<StageFrame>{children}</StageFrame>)
      })
      const section = container.querySelector('section')
      const tabindex = section?.getAttribute('tabindex') ?? null
      act(() => {
        root.unmount()
      })
      container.remove()
      spies.forEach((spy) => {
        spy.mockRestore()
      })
      return tabindex
    }

    it('gets tabindex 0 when the picture overflows and has no focusable element', () => {
      expect(draw(true, <p>Game</p>)).toBe('0')
    })

    it('has no tabindex when the picture has a focusable element', () => {
      expect(draw(true, <div tabIndex={0}>Game</div>)).toBeNull()
    })

    it('has no tabindex when the picture does not overflow', () => {
      expect(draw(false, <p>Game</p>)).toBeNull()
    })
  })

  it('makes the picture the containing block and the stacking context of each positioned element', () => {
    const area = render({ children: <span id='picture' /> }).querySelector('#picture')?.parentElement
    for (const name of ['relative', 'isolate', '[translate:0]', 'min-h-[178px]']) {
      expect(area?.classList.contains(name), name).toBe(true)
    }
  })

  it('draws the note above the picture', () => {
    const note = render({ note: 'The link is down.' }).querySelector('p')
    expect(note?.classList.contains('relative')).toBe(true)
    expect(note?.classList.contains('z-10')).toBe(true)
  })

  it('gives the box the height of a positioned element that reaches past the layout of the picture', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const spies = [
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300),
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(100),
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(178),
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(600),
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 500 } as DOMRect),
    ]
    const container = document.createElement('div')
    const root = createRoot(container)
    act(() => {
      root.render(
        <StageFrame>
          <span id='picture' />
        </StageFrame>,
      )
    })
    const box = container.querySelector('#picture')?.parentElement?.parentElement
    expect(box?.style.height).toBe('300px')
    expect(box?.style.width).toBe('')
    act(() => {
      root.unmount()
    })
    spies.forEach((spy) => {
      spy.mockRestore()
    })
  })

  it('with a message, shows the zero state with the label Stage and the message', () => {
    const texts = Array.from(
      render({ message: 'Not running. Press Run to start the product.' }).querySelectorAll('p'),
    ).map((p) => p.textContent)
    expect(texts).toEqual(['Stage', 'Not running. Press Run to start the product.'])
  })

  it('with a message, shows no picture and no note', () => {
    const container = render({ message: 'm', note: 'The note.', children: <span id='picture' /> })
    expect(container.querySelector('#picture')).toBeNull()
    expect(container.textContent).not.toContain('The note.')
  })

  it('with a picture, shows the picture in an area that resets color and font', () => {
    const container = render({ children: <span id='picture'>Count 7</span> })
    const area = container.querySelector('#picture')?.parentElement
    expect(area?.textContent).toBe('Count 7')
    expect(area?.classList.contains('text-[initial]')).toBe(true)
    expect(area?.classList.contains('font-body')).toBe(true)
    expect(container.querySelector('p')).toBeNull()
  })

  it('with a note, shows the note in fg-muted below the picture', () => {
    const container = render({ note: 'The link is down.', children: <span id='picture' /> })
    const note = container.querySelector('p')
    expect(note?.textContent).toBe('The link is down.')
    expect(note?.classList.contains('text-fg-muted')).toBe(true)
    expect(container.querySelector('#picture')?.parentElement?.parentElement?.nextElementSibling).toBe(note)
  })
})
