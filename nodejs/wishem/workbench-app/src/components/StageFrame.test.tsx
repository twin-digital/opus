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

  it('marks the picture element with data-stage-picture', () => {
    const picture = render({ children: <i /> }).querySelector('[data-stage-picture]')
    expect(picture?.firstElementChild?.tagName).toBe('I')
    expect(picture?.classList.contains('isolate')).toBe(true)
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

  it('draws the notes above the picture', () => {
    const notes = render({ notes: ['The link is down.'] }).querySelector('p')?.parentElement
    for (const name of ['relative', 'z-10', 'bg-ground']) {
      expect(notes?.classList.contains(name), name).toBe(true)
    }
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

  it('scopes the style elements of the picture in the layout effect', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const rules = [{ cssText: 'a { x: y; }' }]
    const sheet = {
      cssRules: rules,
      deleteRule: (index: number) => rules.splice(index, 1),
      insertRule: (text: string, index: number) => rules.splice(index, 0, { cssText: text }).length,
    }
    const spy = vi.spyOn(HTMLStyleElement.prototype, 'sheet', 'get').mockReturnValue(sheet as unknown as CSSStyleSheet)
    const container = document.createElement('div')
    const root = createRoot(container)
    act(() => {
      root.render(
        <StageFrame>
          <style>{'a { x: y; }'}</style>
        </StageFrame>,
      )
    })
    expect(rules.map((rule) => rule.cssText)).toEqual(['@scope ([data-stage-picture] > *) { a { x: y; } }'])
    act(() => {
      root.unmount()
    })
    spy.mockRestore()
  })

  it('with a message, shows the zero state with the label Stage and the message', () => {
    const texts = Array.from(render({ message: 'Stopped. Press Run to start the product.' }).querySelectorAll('p')).map(
      (p) => p.textContent,
    )
    expect(texts).toEqual(['Stage', 'Stopped. Press Run to start the product.'])
  })

  it('with a message, shows no picture and no note', () => {
    const container = render({ message: 'm', notes: ['The note.'], children: <span id='picture' /> })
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

  it('with two notes, shows the two lines in order in one element in fg-muted below the picture', () => {
    const container = render({ notes: ['The link is down.', 'The map is wrong.'], children: <span id='picture' /> })
    const notes = container.querySelector('#picture')?.parentElement?.parentElement?.nextElementSibling
    expect(Array.from(notes?.children ?? [], (line) => line.textContent)).toEqual([
      'The link is down.',
      'The map is wrong.',
    ])
    expect(notes?.classList.contains('text-fg-muted')).toBe(true)
    expect(notes?.nextElementSibling).toBeNull()
  })

  it('with an empty list of notes, shows no element below the picture', () => {
    const container = render({ notes: [], children: <span id='picture' /> })
    expect(container.querySelector('#picture')?.parentElement?.parentElement?.nextElementSibling).toBeNull()
  })

  describe('that takes the keys', () => {
    const FOCUS = ['st-focus:border-maker-text', 'st-focus:shadow-[inset_0_0_0_1px_var(--maker-text)]']

    it('has tabindex 0 with no overflow, and the focus look of a text control', () => {
      const section = render({ takesKeys: true, children: <p>Game</p> }).querySelector('section')
      expect(section?.getAttribute('tabindex')).toBe('0')
      for (const name of [...FOCUS, 'st-focus:outline-0']) {
        expect(section?.classList.contains(name), name).toBe(true)
      }
    })

    it('has no tabindex and no focus look when it does not take the keys', () => {
      const section = render({ children: <p>Game</p> }).querySelector('section')
      expect(section?.hasAttribute('tabindex')).toBe(false)
      expect(FOCUS.filter((name) => section?.classList.contains(name))).toEqual([])
    })

    it('gives its element to frameRef, and null when frameRef goes', () => {
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
      const frameRef = vi.fn<(element: HTMLElement | null) => void>()
      const container = document.createElement('div')
      const root = createRoot(container)
      act(() => {
        root.render(<StageFrame frameRef={frameRef}>Game</StageFrame>)
      })
      expect(frameRef.mock.lastCall?.[0]).toBe(container.querySelector('section'))
      act(() => {
        root.render(<StageFrame message='m' />)
      })
      expect(frameRef.mock.lastCall?.[0]).toBeNull()
      act(() => {
        root.unmount()
      })
    })
  })
})
