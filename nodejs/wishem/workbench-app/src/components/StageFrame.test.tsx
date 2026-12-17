import { act } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { Profiler } from 'react'
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { KEYLESS_NOTE, StageFrame, type StageFrameProps } from './StageFrame.js'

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
    const draw = (overflow: boolean, children: ReactNode, takesKeys = false, message?: string) => {
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
      const spies = [
        vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(overflow ? 500 : 100),
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200),
      ]
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      act(() => {
        root.render(
          <StageFrame takesKeys={takesKeys} message={message}>
            {children}
          </StageFrame>,
        )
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

    it('has no tabindex when the picture does not overflow and has a focusable element', () => {
      expect(draw(false, <button>Go</button>)).toBeNull()
    })

    it('gets tabindex -1 when the picture does not overflow and has no focusable element', () => {
      expect(draw(false, <p>Game</p>)).toBe('-1')
    })

    it('gets tabindex 0 with takesKeys and no overflow', () => {
      expect(draw(false, <p>Game</p>, true)).toBe('0')
    })

    it('has no tabindex with a message', () => {
      expect(draw(false, null, false, 'm')).toBeNull()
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

    it('has no tabindex when it does not take the keys', () => {
      const section = render({ children: <p>Game</p> }).querySelector('section')
      expect(section?.hasAttribute('tabindex')).toBe(false)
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
  describe('the focus look', () => {
    const WITHIN = [
      'st-focus-within:border-maker-text',
      'st-focus-within:shadow-[inset_0_0_0_1px_var(--maker-text)]',
      'st-focus-within:outline-0',
      'st-focus-within:outline-transparent',
    ]
    const FOCUS = [
      'st-focus:border-maker-text',
      'st-focus:shadow-[inset_0_0_0_1px_var(--maker-text)]',
      'st-focus:outline-0',
      'st-focus:outline-transparent',
    ]
    const cases: [string, StageFrameProps][] = [
      ['a picture with takesKeys', { takesKeys: true, children: <p>Game</p> }],
      ['a picture with no takesKeys', { children: <p>Game</p> }],
      ['a message with takesKeys', { takesKeys: true, message: 'm' }],
      ['a message with no takesKeys', { message: 'm' }],
    ]
    it.each(cases)('has the classes of focus and focus-within with %s', (_name, props) => {
      const section = render(props).querySelector('section')
      for (const name of [...FOCUS, ...WITHIN]) {
        expect(section?.classList.contains(name), name).toBe(true)
      }
    })
  })

  describe('a click with no input map', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const mounted: (() => void)[] = []
    afterEach(() => {
      mounted.splice(0).forEach((undo) => {
        undo()
      })
      vi.restoreAllMocks()
    })
    const mount = (element: (children: ReactNode) => ReactNode, children: ReactNode) => {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      act(() => {
        root.render(element(children))
      })
      mounted.push(() => {
        act(() => {
          root.unmount()
        })
        container.remove()
      })
      return {
        frame: container.querySelector('section') as HTMLElement,
        container,
        draw: (next: ReactNode) => {
          act(() => {
            root.render(element(next))
          })
        },
      }
    }
    const plain = (children: ReactNode) => <StageFrame>{children}</StageFrame>
    const down = (target: Element) => {
      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      act(() => {
        target.dispatchEvent(event)
      })
      return event
    }
    const free = (frame: HTMLElement) => frame.querySelector('[data-free]') as HTMLElement
    const note = (frame: HTMLElement) => frame.textContent.includes(KEYLESS_NOTE)

    it('prevents the default of a mousedown on a free place and focuses the button of the picture', () => {
      const { frame } = mount(
        plain,
        <div data-free>
          <button id='a'>A</button>
        </div>,
      )
      const event = down(free(frame))
      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement?.id).toBe('a')
      expect(note(frame)).toBe(false)
    })

    it('focuses the element that had the focus last', () => {
      const outside = document.createElement('button')
      document.body.append(outside)
      mounted.push(() => {
        outside.remove()
      })
      const { frame } = mount(
        plain,
        <div data-free>
          <button id='a'>A</button>
          <button id='b'>B</button>
        </div>,
      )
      act(() => {
        frame.querySelector<HTMLElement>('#b')?.focus()
      })
      act(() => {
        outside.focus()
      })
      expect(document.activeElement).toBe(outside)
      down(free(frame))
      expect(document.activeElement?.id).toBe('b')
    })

    it('focuses the first element when the last one is gone', () => {
      const { frame, draw } = mount(
        plain,
        <div data-free>
          <button id='a'>A</button>
          <button id='b'>B</button>
        </div>,
      )
      act(() => {
        frame.querySelector<HTMLElement>('#b')?.focus()
      })
      draw(
        <div data-free>
          <button id='a'>A</button>
        </div>,
      )
      act(() => {
        ;(document.activeElement as HTMLElement).blur()
      })
      down(free(frame))
      expect(document.activeElement?.id).toBe('a')
    })

    it('keeps the behavior of a button and of a text box', () => {
      const { frame } = mount(
        plain,
        <div data-free>
          <button id='a'>A</button>
          <input id='t' />
        </div>,
      )
      for (const id of ['a', 't']) {
        expect(down(frame.querySelector(`#${id}`) as Element).defaultPrevented, id).toBe(false)
      }
    })

    it('keeps the behavior of an element with tabindex -1', () => {
      const { frame } = mount(
        plain,
        <div data-free>
          <button>A</button>
          <div id='m' tabIndex={-1}>
            <span id='in'>x</span>
          </div>
        </div>,
      )
      expect(down(frame.querySelector('#m') as Element).defaultPrevented).toBe(false)
      expect(down(frame.querySelector('#in') as Element).defaultPrevented).toBe(false)
    })

    it('records an element with tabindex -1 as the last focus', () => {
      const outside = document.createElement('button')
      document.body.append(outside)
      mounted.push(() => {
        outside.remove()
      })
      const { frame } = mount(
        plain,
        <div data-free>
          <button id='a'>A</button>
          <div id='m' tabIndex={-1}>
            m
          </div>
        </div>,
      )
      act(() => {
        frame.querySelector<HTMLElement>('#m')?.focus()
      })
      act(() => {
        outside.focus()
      })
      down(free(frame))
      expect(document.activeElement?.id).toBe('m')
    })

    it('moves the focus into the picture when the view prevents the mousedown and the focus is outside', () => {
      const outside = document.createElement('button')
      document.body.append(outside)
      mounted.push(() => {
        outside.remove()
      })
      const { frame } = mount(
        plain,
        <div
          data-free
          onMouseDown={(event) => {
            event.preventDefault()
          }}
        >
          <button id='a'>A</button>
        </div>,
      )
      outside.focus()
      down(free(frame))
      expect(document.activeElement?.id).toBe('a')
    })

    it('keeps the focus when the view prevents the mousedown and the focus is in the frame', () => {
      const { frame } = mount(
        plain,
        <div
          data-free
          onMouseDown={(event) => {
            event.preventDefault()
          }}
        >
          <button id='a'>A</button>
          <button id='b'>B</button>
        </div>,
      )
      act(() => {
        frame.querySelector<HTMLElement>('#b')?.focus()
      })
      down(free(frame))
      expect(document.activeElement?.id).toBe('b')
    })

    it('focuses the frame and shows the note when the picture has no focusable element', () => {
      const { frame } = mount(plain, <p data-free>Game</p>)
      expect(note(frame)).toBe(false)
      expect(down(free(frame)).defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(frame)
      expect(note(frame)).toBe(true)
    })

    it('puts the note after the other notes and removes it when the picture gets a focusable element', () => {
      const element = (children: ReactNode) => <StageFrame notes={['Down.']}>{children}</StageFrame>
      const { frame, draw } = mount(element, <p data-free>Game</p>)
      down(free(frame))
      expect(Array.from(frame.querySelectorAll('p'), (line) => line.textContent)).toEqual([
        'Game',
        'Down.',
        KEYLESS_NOTE,
      ])
      draw(<button>Go</button>)
      expect(note(frame)).toBe(false)
    })

    it('keeps the note after the next update when the picture overflows with no control', () => {
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(500)
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
      const { frame, draw } = mount(plain, <p data-free>Game</p>)
      expect(frame.getAttribute('tabindex')).toBe('0')
      down(free(frame))
      expect(document.activeElement).toBe(frame)
      expect(note(frame)).toBe(true)
      draw(<p data-free>Game 2</p>)
      expect(note(frame)).toBe(true)
    })

    it('adds no click rule and no note with takesKeys', () => {
      const { frame } = mount((children) => <StageFrame takesKeys>{children}</StageFrame>, <p data-free>Game</p>)
      expect(down(free(frame)).defaultPrevented).toBe(false)
      expect(note(frame)).toBe(false)
    })

    it('does nothing while the frame shows a message', () => {
      const { frame } = mount(() => <StageFrame message='m' />, null)
      expect(down(frame).defaultPrevented).toBe(false)
    })
  })

  describe('an Alt+click', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const mounted: (() => void)[] = []
    afterEach(() => {
      mounted.splice(0).forEach((undo) => {
        undo()
      })
      vi.restoreAllMocks()
    })

    class PointerLike extends MouseEvent {
      readonly isPrimary: boolean
      constructor(type: string, init: MouseEventInit & { isPrimary?: boolean }) {
        super(type, init)
        this.isPrimary = init.isPrimary ?? true
      }
    }

    const mount = (element: (children: ReactNode) => ReactNode, children: ReactNode) => {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      act(() => {
        root.render(element(children))
      })
      let open = true
      const unmount = () => {
        if (open) {
          open = false
          act(() => {
            root.unmount()
          })
        }
      }
      mounted.push(() => {
        unmount()
        container.remove()
      })
      return {
        frame: container.querySelector('section') as HTMLElement,
        unmount,
        draw: (next: ReactNode) => {
          act(() => {
            root.render(element(next))
          })
        },
      }
    }

    const at = (frame: HTMLElement, selector: string) => frame.querySelector(selector) as HTMLElement

    // Sends the events of one press and gives each event by type.
    const press = (target: Element, init: MouseEventInit & { isPrimary?: boolean } = { altKey: true }) => {
      const sent = new Map<string, Event>()
      const base = { bubbles: true, cancelable: true, button: 0, ...init }
      const events: [string, Event][] = [
        ['pointerdown', new PointerLike('pointerdown', base)],
        ['mousedown', new MouseEvent('mousedown', base)],
        ['pointerup', new PointerLike('pointerup', base)],
        ['mouseup', new MouseEvent('mouseup', base)],
        ['click', new MouseEvent('click', base)],
      ]
      for (const [type, event] of events) {
        sent.set(type, event)
        act(() => {
          target.dispatchEvent(event)
        })
      }
      return sent
    }

    const withPick = (onPick: (entity: string) => void) => (children: ReactNode) => (
      <StageFrame onPick={onPick}>{children}</StageFrame>
    )

    const TYPES = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']

    const view = (
      <div data-wishem-entity='e_player' style={{ display: 'contents' }}>
        <button id='jump'>Jump</button>
        <div data-wishem-entity='e_held' style={{ display: 'contents' }}>
          <span id='held'>held</span>
        </div>
        <div role='alert' id='error'>
          The view threw.
        </div>
      </div>
    )

    it('gives the entity of the wrapper, the held entity, and the wrapper of an error box to onPick', () => {
      const onPick = vi.fn<(entity: string) => void>()
      const { frame } = mount(withPick(onPick), view)
      press(at(frame, '#jump'))
      press(at(frame, '#held'))
      press(at(frame, '#error'))
      expect(onPick.mock.calls).toEqual([['e_player'], ['e_held'], ['e_player']])
    })

    it('gives nothing to onPick on a free place of the picture', () => {
      const onPick = vi.fn<(entity: string) => void>()
      const { frame } = mount(
        withPick(onPick),
        <>
          {view}
          <p id='free'>free</p>
        </>,
      )
      const sent = press(at(frame, '#free'))
      expect(onPick).not.toHaveBeenCalled()
      expect(sent.get('click')?.defaultPrevented).toBe(true)
    })

    it('gives nothing to onPick for a press outside the picture, or with no Alt, or with another button', () => {
      const onPick = vi.fn<(entity: string) => void>()
      const { frame } = mount(withPick(onPick), view)
      press(frame, { altKey: true })
      press(at(frame, '#jump'), { altKey: false })
      press(at(frame, '#jump'), { altKey: true, button: 2 })
      press(at(frame, '#jump'), { altKey: true, isPrimary: false })
      expect(onPick).not.toHaveBeenCalled()
    })

    it('reaches no listener of a view, native or React, with an Alt press', () => {
      const seen: string[] = []
      const onPick = vi.fn<(entity: string) => void>()
      const element = (children: ReactNode) => (
        <StageFrame onPick={onPick}>
          <div
            onClick={() => seen.push('react click')}
            onClickCapture={() => seen.push('react capture')}
            onMouseDown={() => seen.push('react mousedown')}
          >
            {children}
          </div>
        </StageFrame>
      )
      const { frame } = mount(element, view)
      const button = at(frame, '#jump')
      for (const type of TYPES) {
        button.addEventListener(type, () => seen.push(`native ${type}`))
      }
      press(button)
      button.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, altKey: true }))
      expect(seen).toEqual([])
      expect(onPick).toHaveBeenCalledTimes(1)
    })

    it('does not prevent the pointerdown and prevents the mousedown', () => {
      const { frame } = mount(withPick(vi.fn()), view)
      const sent = press(at(frame, '#jump'))
      expect(sent.get('pointerdown')?.defaultPrevented).toBe(false)
      expect(sent.get('mousedown')?.defaultPrevented).toBe(true)
    })

    it('keeps the focus and runs no focus rule', () => {
      const outside = document.createElement('input')
      document.body.append(outside)
      mounted.push(() => {
        outside.remove()
      })
      const { frame } = mount(
        withPick(vi.fn()),
        <div data-wishem-entity='e_coin'>
          <button>Go</button>
          <p id='coin'>coin</p>
        </div>,
      )
      outside.focus()
      press(at(frame, '#coin'))
      expect(document.activeElement).toBe(outside)
    })

    it('lets a press with no Alt reach the view and run the focus rule', () => {
      const seen: string[] = []
      const onPick = vi.fn<(entity: string) => void>()
      const { frame } = mount(
        withPick(onPick),
        <div data-wishem-entity='e_coin'>
          <button
            onClick={() => {
              seen.push('click')
            }}
          >
            Go
          </button>
          <p id='coin' onClickCapture={() => seen.push('capture')}>
            coin
          </p>
        </div>,
      )
      press(at(frame, 'p'), { altKey: false })
      expect(seen).toEqual(['capture'])
      expect(document.activeElement?.tagName).toBe('BUTTON')
      press(at(frame, 'button'), { altKey: false })
      expect(seen).toEqual(['capture', 'click'])
      expect(onPick).not.toHaveBeenCalled()
    })

    it('stops a dblclick with Alt inside the picture, and no other dblclick', () => {
      const { frame } = mount(withPick(vi.fn()), view)
      const seen: string[] = []
      frame.addEventListener('dblclick', () => seen.push('frame'))
      const alt = new MouseEvent('dblclick', { bubbles: true, cancelable: true, altKey: true })
      const plain = new MouseEvent('dblclick', { bubbles: true, cancelable: true })
      const outside = new MouseEvent('dblclick', { bubbles: true, cancelable: true, altKey: true })
      at(frame, '#jump').dispatchEvent(alt)
      at(frame, '#jump').dispatchEvent(plain)
      frame.dispatchEvent(outside)
      expect(alt.defaultPrevented).toBe(true)
      expect(plain.defaultPrevented).toBe(false)
      expect(seen).toEqual(['frame', 'frame'])
    })

    // A view with a native and a React click listener on the control.
    const listening = () => {
      const seen: string[] = []
      const element = (children: ReactNode) => (
        <StageFrame onPick={vi.fn()}>
          <div onClick={() => seen.push('react click')}>{children}</div>
        </StageFrame>
      )
      const { frame } = mount(element, view)
      const button = at(frame, '#jump')
      button.addEventListener('click', () => seen.push('native click'))
      return { seen, button }
    }

    const altDown = (button: Element) => {
      act(() => {
        button.dispatchEvent(
          new PointerLike('pointerdown', { bubbles: true, cancelable: true, button: 0, altKey: true }),
        )
      })
    }

    const click = (button: Element) => {
      act(() => {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      })
    }

    it('lets a keyboard click reach the control after an Alt pointerdown with no click', () => {
      const { seen, button } = listening()
      altDown(button)
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      })
      click(button)
      expect(seen).toEqual(['native click', 'react click'])
    })

    it('stops the click of a full Alt press after a repeated Alt keydown, then lets a later click through', () => {
      vi.useFakeTimers()
      try {
        const seen: string[] = []
        const onPick = vi.fn<(entity: string) => void>()
        const element = (children: ReactNode) => (
          <StageFrame onPick={onPick}>
            <div onClick={() => seen.push('react click')}>{children}</div>
          </StageFrame>
        )
        const { frame } = mount(element, view)
        const button = at(frame, '#jump')
        for (const type of ['mouseup', 'click']) {
          button.addEventListener(type, () => seen.push(`native ${type}`))
        }
        const base = { bubbles: true, cancelable: true, button: 0, altKey: true }
        const send = (event: Event) => {
          act(() => {
            button.dispatchEvent(event)
          })
        }
        send(new PointerLike('pointerdown', base))
        send(new MouseEvent('mousedown', base))
        send(new PointerLike('pointerup', base))
        act(() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', repeat: true, altKey: true, bubbles: true }))
        })
        send(new MouseEvent('mouseup', base))
        send(new MouseEvent('click', base))
        expect(seen).toEqual([])
        expect(onPick).toHaveBeenCalledTimes(1)
        act(() => {
          vi.runAllTimers()
        })
        click(button)
        expect(seen).toEqual(['native click', 'react click'])
      } finally {
        vi.useRealTimers()
      }
    })

    it('lets a click reach the control after an Alt pointerdown and a pointercancel', () => {
      const { seen, button } = listening()
      altDown(button)
      act(() => {
        button.dispatchEvent(new PointerLike('pointercancel', { bubbles: true, cancelable: true }))
      })
      click(button)
      expect(seen).toEqual(['native click', 'react click'])
    })

    it('leaves no timer at unmount with a pending pointerup timer', () => {
      vi.useFakeTimers()
      try {
        const { frame, unmount } = mount(withPick(vi.fn()), view)
        press(at(frame, '#jump'))
        expect(vi.getTimerCount()).toBeGreaterThan(0)
        unmount()
        expect(vi.getTimerCount()).toBe(0)
      } finally {
        vi.useRealTimers()
      }
    })

    it('lets the events after a click with no Alt reach the view', () => {
      const seen: string[] = []
      const { frame } = mount(withPick(vi.fn()), view)
      const button = at(frame, '#jump')
      button.addEventListener('mousedown', () => seen.push('down'))
      press(button)
      press(button, { altKey: false })
      expect(seen).toEqual(['down'])
    })

    it('adds the listeners only with onPick', () => {
      const add = vi.spyOn(window, 'addEventListener')
      mount((children) => <StageFrame>{children}</StageFrame>, view)
      expect(add.mock.calls.filter(([type]) => [...TYPES, 'pointercancel', 'keydown'].includes(type))).toEqual([])
    })

    it('adds no second listener for a new onPick function, and calls the new one', () => {
      const add = vi.spyOn(window, 'addEventListener')
      const first = vi.fn<(entity: string) => void>()
      const second = vi.fn<(entity: string) => void>()
      let current = first
      const { frame, draw } = mount((children) => <StageFrame onPick={current}>{children}</StageFrame>, view)
      const count = () => add.mock.calls.filter(([type]) => type === 'pointerdown').length
      expect(count()).toBe(1)
      current = second
      draw(view)
      expect(count()).toBe(1)
      press(at(frame, '#jump'))
      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledWith('e_player')
    })

    it('removes the listeners at unmount', () => {
      const onPick = vi.fn<(entity: string) => void>()
      const remove = vi.spyOn(window, 'removeEventListener')
      const { frame, unmount } = mount(withPick(onPick), view)
      const button = at(frame, '#jump')
      unmount()
      expect(remove.mock.calls.map(([type]) => type)).toEqual(expect.arrayContaining(TYPES))
      press(button)
      expect(onPick).not.toHaveBeenCalled()
    })

    it('removes the listeners when the frame shows a message', () => {
      const onPick = vi.fn<(entity: string) => void>()
      const remove = vi.spyOn(window, 'removeEventListener')
      const element = (children: ReactNode) => (
        <StageFrame onPick={onPick} message={children === null ? 'm' : undefined}>
          {children}
        </StageFrame>
      )
      const { draw } = mount(element, view)
      draw(null)
      expect(remove.mock.calls.map(([type]) => type)).toEqual(expect.arrayContaining(TYPES))
    })
  })

  describe('the outline', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const mounted: (() => void)[] = []
    interface Rect {
      left: number
      top: number
      width: number
      height: number
    }
    const BOX: Rect = { left: 10, top: 20, width: 600, height: 300 }
    let rects: Map<string, Rect[]>
    let queue: FrameRequestCallback[]
    let rangeReads: number
    let computed: MockInstance<typeof window.getComputedStyle>

    const toDom = (rect: Rect) =>
      ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top }) as DOMRect

    const setup = () => {
      rects = new Map()
      queue = []
      rangeReads = 0
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => queue.push(callback))
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
      Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
        configurable: true,
        writable: true,
        value(this: Range) {
          rangeReads += 1
          const wrapper = this.commonAncestorContainer as HTMLElement
          const id = wrapper.getAttribute('data-wishem-entity') ?? ''
          const list = rects.get(id) ?? []
          const index = Array.from(
            wrapper.parentElement?.querySelectorAll(`:scope > [data-wishem-entity="${id}"]`) ?? [],
          ).indexOf(wrapper)
          return toDom(list[index] ?? { left: 0, top: 0, width: 0, height: 0 })
        },
      })
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.tagName === 'SECTION') {
          return toDom({ left: 0, top: 0, width: 700, height: 500 })
        }
        return toDom(
          this.querySelector(':scope > [data-stage-outline]') === null ? { left: 0, top: 0, width: 0, height: 0 } : BOX,
        )
      })
      computed = vi.spyOn(window, 'getComputedStyle')
    }

    afterEach(() => {
      mounted.splice(0).forEach((undo) => {
        undo()
      })
      vi.restoreAllMocks()
      Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect')
    })

    const flush = async () => {
      await act(async () => {
        const run = queue.splice(0)
        run.forEach((callback) => {
          callback(0)
        })
        await Promise.resolve()
      })
    }

    const mount = async (props: StageFrameProps, onRender?: () => void) => {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      const element = (next: StageFrameProps) => (
        <Profiler id='frame' onRender={() => onRender?.()}>
          <StageFrame {...next}>
            <div data-wishem-entity='e_player' style={{ display: 'contents' }}>
              <i />
            </div>
            <div data-wishem-entity='e_coin' style={{ display: 'contents' }}>
              <i />
            </div>
            <div data-wishem-entity='e_player' style={{ display: 'contents' }}>
              <i />
            </div>
          </StageFrame>
        </Profiler>
      )
      await act(async () => {
        root.render(element(props))
        await Promise.resolve()
      })
      mounted.push(() => {
        act(() => {
          root.unmount()
        })
        container.remove()
      })
      return {
        container,
        redraw: async (next: StageFrameProps) => {
          await act(async () => {
            root.render(element(next))
            await Promise.resolve()
          })
        },
      }
    }

    const rings = (container: HTMLElement) =>
      Array.from(container.querySelectorAll<HTMLElement>('[data-outline-ring]'), (ring) => ({
        left: ring.style.left,
        top: ring.style.top,
        width: ring.style.width,
        height: ring.style.height,
      }))

    const PLAYER = [
      { left: 30, top: 50, width: 100, height: 40 },
      { left: 200, top: 120, width: 60, height: 60 },
    ]

    it('draws one ring for each wrapper of the entity, at the rectangle minus the box', async () => {
      setup()
      rects.set('e_player', PLAYER)
      const { container } = await mount({ outline: 'e_player' })
      expect(rings(container)).toEqual([
        { left: '20px', top: '30px', width: '100px', height: '40px' },
        { left: '190px', top: '100px', width: '60px', height: '60px' },
      ])
    })

    it('uses the rectangles as given for a scaled picture', async () => {
      setup()
      rects.set('e_player', [{ left: 25.5, top: 35, width: 50.25, height: 20 }])
      const { container } = await mount({ outline: 'e_player' })
      expect(rings(container)).toEqual([{ left: '15.5px', top: '15px', width: '50.25px', height: '20px' }])
    })

    it('gives no ring to a rectangle with no width and no height', async () => {
      setup()
      rects.set('e_player', [{ left: 30, top: 50, width: 0, height: 0 }, PLAYER[1]])
      const { container } = await mount({ outline: 'e_player' })
      expect(rings(container)).toHaveLength(1)
    })

    it('moves a ring in the next frame', async () => {
      setup()
      rects.set('e_player', PLAYER)
      const { container } = await mount({ outline: 'e_player' })
      rects.set('e_player', [{ left: 80, top: 50, width: 100, height: 40 }, PLAYER[1]])
      expect(rings(container)[0]?.left).toBe('20px')
      await flush()
      expect(rings(container)[0]?.left).toBe('70px')
    })

    it('sets no state for a change under 0.5 pixel, and sets it for 0.5 pixel', async () => {
      setup()
      rects.set('e_player', PLAYER)
      const onRender = vi.fn()
      await mount({ outline: 'e_player' }, onRender)
      await flush()
      const before = onRender.mock.calls.length
      rects.set('e_player', [{ left: 30.4, top: 50, width: 100, height: 40 }, PLAYER[1]])
      await flush()
      expect(onRender.mock.calls.length).toBe(before)
      rects.set('e_player', [{ left: 30.5, top: 50, width: 100, height: 40 }, PLAYER[1]])
      await flush()
      expect(onRender.mock.calls.length).toBe(before + 1)
    })

    it('follows a new entity, and removes the rings with no outline', async () => {
      setup()
      rects.set('e_player', PLAYER)
      rects.set('e_coin', [{ left: 110, top: 120, width: 40, height: 40 }])
      const { container, redraw } = await mount({ outline: 'e_player' })
      await redraw({ outline: 'e_coin' })
      expect(rings(container)).toEqual([{ left: '100px', top: '100px', width: '40px', height: '40px' }])
      await redraw({})
      expect(rings(container)).toEqual([])
    })

    it('draws no ring and runs no loop with no outline', async () => {
      setup()
      rects.set('e_player', PLAYER)
      const { container } = await mount({})
      await flush()
      await flush()
      expect(container.querySelector('[data-outline-ring]')).toBeNull()
      expect(rangeReads).toBe(0)
    })

    it('starts no fit when a ring moves', async () => {
      setup()
      rects.set('e_player', PLAYER)
      await mount({ outline: 'e_player' })
      await flush()
      await flush()
      const fits = computed.mock.calls.length
      for (const left of [60, 90, 120]) {
        rects.set('e_player', [{ left, top: 50, width: 100, height: 40 }, PLAYER[1]])
        await flush()
        await flush()
      }
      expect(computed.mock.calls.length).toBe(fits)
    })

    it('hides the layer from a screen reader and from the pointer', async () => {
      setup()
      rects.set('e_player', PLAYER)
      const { container } = await mount({ outline: 'e_player' })
      const layer = container.querySelector('[data-stage-outline]')
      expect(layer?.getAttribute('aria-hidden')).toBe('true')
      for (const name of ['pointer-events-none', 'absolute', 'inset-0']) {
        expect(layer?.classList.contains(name), name).toBe(true)
      }
      expect(layer?.parentElement?.classList.contains('relative')).toBe(true)
      expect(layer?.previousElementSibling?.hasAttribute('data-stage-picture')).toBe(true)
      const ring = layer?.firstElementChild
      for (const name of ['absolute', 'outline-2', 'outline-accent-text', 'outline-offset-2']) {
        expect(ring?.classList.contains(name), name).toBe(true)
      }
    })

    it('gives the box and the picture the same size with and with no outline', async () => {
      setup()
      rects.set('e_player', PLAYER)
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300)
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1200)
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(178)
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(600)
      const sizes = (container: HTMLElement) => {
        const picture = container.querySelector<HTMLElement>('[data-stage-picture]')
        const box = picture?.parentElement
        return [box?.style.width, box?.style.height, picture?.style.width, picture?.style.transform]
      }
      const { container, redraw } = await mount({})
      const bare = sizes(container)
      expect(bare[0]).not.toBe('')
      await redraw({ outline: 'e_player' })
      await flush()
      expect(sizes(container)).toEqual(bare)
    })
  })
})
