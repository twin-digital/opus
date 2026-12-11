import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { WishDock, type WishDockProps } from './WishDock.js'

const turn = (n: number, extra: Partial<WishDockProps['turns'][number]> = {}): WishDockProps['turns'][number] => ({
  key: `wish-${String(n)}`,
  wish: `wish ${String(n)}`,
  status: 'done',
  tools: [],
  changes: 0,
  reply: `reply ${String(n)}`,
  undone: false,
  ...extra,
})

const noop = () => undefined

const base = (): WishDockProps => ({
  turns: [],
  working: false,
  canUndo: false,
  undoBusy: false,
  boxKey: 0,
  draft: '',
  onSend: noop,
  onStop: noop,
  onUndo: noop,
})

describe('WishDock', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes(name))
  const area = () => view.container.querySelector('textarea') as HTMLTextAreaElement
  const log = () => view.container.querySelector('[role="log"]') as HTMLElement

  const draw = (props: Partial<WishDockProps> = {}) => {
    const full = { ...base(), ...props }
    view.draw(<WishDock {...full} />)
    return full
  }

  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollHeight')
  })

  describe('the frame', () => {
    it('has no top border, no surface, and no label Wishes', () => {
      draw()
      const aside = view.container.querySelector('aside') as HTMLElement
      const classes = aside.className.split(' ')
      expect(classes).not.toContain('border-t')
      expect(classes).not.toContain('bg-surface')
      expect(Array.from(aside.querySelectorAll('span')).some((span) => span.textContent === 'Wishes')).toBe(false)
    })
  })

  describe('the empty dock', () => {
    it('shows the region, the line, the disabled button, and the empty prompt box', () => {
      draw()
      expect(view.container.querySelector('aside')?.getAttribute('aria-label')).toBe('Wishes')
      expect(text()).toContain('No wishes yet. Type a wish below.')
      expect((button('Undo last wish') as HTMLButtonElement).disabled).toBe(true)
      expect(area().value).toBe('')
      expect(area().getAttribute('placeholder')).toBe('Describe a change to your game or to the workbench.')
      expect(area().getAttribute('aria-label')).toBe('Wish')
    })

    it('shows no empty line with a turn', () => {
      draw({ turns: [turn(1)] })
      expect(text()).not.toContain('No wishes yet.')
      expect(text()).toContain('wish 1')
      expect(text()).toContain('reply 1')
    })
  })

  describe('the conversation', () => {
    it('is a log with the name `Conversation` that a keyboard can scroll', () => {
      draw()
      expect(log().getAttribute('aria-label')).toBe('Conversation')
      expect(log().tabIndex).toBe(0)
    })

    it('shows the turns in order', () => {
      draw({ turns: [turn(1), turn(2), turn(3)] })
      const shown = log().textContent
      expect(shown.indexOf('wish 1')).toBeLessThan(shown.indexOf('wish 2'))
      expect(shown.indexOf('wish 2')).toBeLessThan(shown.indexOf('wish 3'))
    })

    it('scrolls to the end when a turn is added and when the last turn changes, and at no other redraw', () => {
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 500 })
      const first = draw({ turns: [turn(1)] })
      const set = vi.fn()
      Object.defineProperty(log(), 'scrollTop', { configurable: true, get: () => 0, set })
      view.draw(<WishDock {...first} turns={[turn(1)]} />)
      expect(set).not.toHaveBeenCalled()
      view.draw(<WishDock {...first} turns={[turn(1), turn(2)]} />)
      expect(set).toHaveBeenLastCalledWith(500)
      set.mockClear()
      view.draw(<WishDock {...first} turns={[turn(1), turn(2, { status: 'stopped', changes: 1 })]} />)
      expect(set).toHaveBeenCalledTimes(1)
      set.mockClear()
      view.draw(<WishDock {...first} turns={[turn(1), turn(2, { status: 'stopped', changes: 1 })]} />)
      expect(set).not.toHaveBeenCalled()
    })
  })

  describe('working', () => {
    it('shows `Stop` and reports it', () => {
      const onStop = vi.fn()
      draw({ working: true, onStop, turns: [turn(1, { status: 'running', reply: undefined })] })
      expect(button('Make a wish')).toBeUndefined()
      act(() => {
        button('Stop')?.click()
      })
      expect(onStop).toHaveBeenCalledTimes(1)
    })

    it('sends the text of the prompt box', () => {
      const onSend = vi.fn()
      draw({ onSend, draft: 'make it blue' })
      act(() => {
        button('Make a wish')?.click()
      })
      expect(onSend).toHaveBeenCalledExactlyOnceWith('make it blue')
    })
  })

  describe('Undo last wish', () => {
    it('is enabled with `canUndo` and reports a press', () => {
      const onUndo = vi.fn()
      draw({ canUndo: true, onUndo })
      const undo = button('Undo last wish') as HTMLButtonElement
      expect(undo.disabled).toBe(false)
      act(() => {
        undo.click()
      })
      expect(onUndo).toHaveBeenCalledTimes(1)
    })

    it('shows the loading state with `undoBusy` and reports nothing', () => {
      const onUndo = vi.fn()
      draw({ canUndo: false, undoBusy: true, onUndo })
      const undo = button('Undo last wish') as HTMLButtonElement
      expect(undo.getAttribute('aria-busy')).toBe('true')
      act(() => {
        undo.click()
      })
      expect(onUndo).not.toHaveBeenCalled()
    })
  })

  describe('the lines of a problem', () => {
    it('shows `Not sent.` and its problem', () => {
      draw({ sendLine: 'Not sent. The text of a wish has more than 20000 characters.' })
      const line = Array.from(view.container.querySelectorAll('p')).find((p) => p.textContent.startsWith('Not sent.'))
      expect(line?.textContent).toBe('Not sent. The text of a wish has more than 20000 characters.')
      expect(line?.className).toContain('text-danger-text')
    })

    it('marks `sendLine` and `undoLine` as shown errors, and marks nothing with no line', () => {
      draw({ sendLine: 'Not sent. A problem.', undoLine: 'Not undone. A problem.' })
      const marked = Array.from(view.container.querySelectorAll('[data-shown-error]')).map((item) => item.textContent)
      expect(marked).toEqual(['Not undone. A problem.', 'Not sent. A problem.'])
      draw()
      expect(view.container.querySelector('[data-shown-error]')).toBeNull()
    })

    it('shows `Not undone.` and its problem', () => {
      draw({ undoLine: 'Not undone. The record no longer holds the start of the wish, so the wish cannot be undone.' })
      expect(text()).toContain(
        'Not undone. The record no longer holds the start of the wish, so the wish cannot be undone.',
      )
    })

    // jsdom has no layout: the class is the contract
    it('keeps the header, the lines, and the prompt box from shrinking', () => {
      draw({ sendLine: 'Not sent. A problem.', undoLine: 'Not undone. A problem.' })
      const aside = view.container.querySelector('aside') as HTMLElement
      const child = (el: Element | undefined) => Array.from(aside.children).find((c) => c.contains(el ?? null))
      const header = child(button('Undo last wish'))
      const box = child(area())
      const lines = Array.from(view.container.querySelectorAll('p')).filter((p) =>
        /^Not (sent|undone)\./.test(p.textContent),
      )
      expect(lines).toHaveLength(2)
      expect(header?.className.split(' ')).toContain('shrink-0')
      expect(box?.className.split(' ')).toContain('shrink-0')
      for (const line of lines) {
        expect(line.className.split(' ')).toContain('shrink-0')
      }
    })

    it('shows no line with none', () => {
      draw()
      expect(text()).not.toContain('Not sent.')
      expect(text()).not.toContain('Not undone.')
    })
  })

  describe('the disabled box', () => {
    it.each(['Not connected', 'An undo runs.'])('shows the reason `%s` and disables the text', (reason) => {
      draw({ disabledReason: reason })
      expect(area().disabled).toBe(true)
      expect(text()).toContain(reason)
    })
  })

  describe('the undo check', () => {
    const check = { items: ['product: scripts/Count.ts'], onUndoAll: noop, onCancel: noop }

    it('shows the check', () => {
      draw({ check })
      expect(text()).toContain('The undo also removes later changes')
    })

    const log = () => view.container.querySelector<HTMLElement>('[role="log"]')

    it('keeps the conversation mounted and hidden while the check is open, and shows it after the close', () => {
      const props = draw({ turns: [turn(1)] })
      const mounted = log()
      expect(mounted?.hidden).toBe(false)
      view.draw(<WishDock {...props} check={check} />)
      expect(log()).toBe(mounted)
      expect(log()?.hidden).toBe(true)
      expect(text()).toContain('The undo also removes later changes')
      expect(button('Cancel')).toBeDefined()
      expect(button('Undo all')).toBeDefined()
      view.draw(<WishDock {...props} check={undefined} />)
      expect(log()).toBe(mounted)
      expect(log()?.hidden).toBe(false)
    })

    it('draws the check at the first draw with no focus move', () => {
      const other = document.createElement('button')
      document.body.append(other)
      other.focus()
      draw({ check })
      expect(document.activeElement).toBe(other)
      other.remove()
    })

    it('moves focus to `Cancel` when the check opens', () => {
      const props = draw({ canUndo: true })
      view.draw(<WishDock {...props} check={check} />)
      expect(document.activeElement).toBe(button('Cancel'))
    })

    it('moves focus to `Undo last wish` when the check closes', () => {
      const props = draw({ canUndo: true, check })
      view.draw(<WishDock {...props} check={undefined} />)
      expect(document.activeElement).toBe(button('Undo last wish'))
    })

    it('moves focus to the text of the prompt box when that button is disabled at the close', () => {
      const props = draw({ canUndo: false, check })
      view.draw(<WishDock {...props} check={undefined} />)
      expect(document.activeElement).toBe(area())
    })

    it('moves focus to the text when the box becomes enabled after a close while it was disabled', () => {
      const props = draw({ canUndo: false, check, disabledReason: 'An undo runs.' })
      view.draw(<WishDock {...props} check={undefined} />)
      expect(document.activeElement).not.toBe(area())
      view.draw(<WishDock {...props} check={undefined} disabledReason={undefined} />)
      expect(document.activeElement).toBe(area())
    })

    it('moves no focus when the check stays open and the dock redraws', () => {
      const props = draw({ canUndo: true })
      view.draw(<WishDock {...props} check={check} />)
      area().focus()
      view.draw(<WishDock {...props} check={{ ...check, items: ['product: scripts/Hold.ts'] }} />)
      expect(document.activeElement).toBe(area())
    })
  })

  describe('a new prompt box', () => {
    it('holds the draft at the first draw and takes no focus', () => {
      draw({ draft: 'a refused wish' })
      expect(area().value).toBe('a refused wish')
      expect(document.activeElement).not.toBe(area())
    })

    it('holds the new draft and takes focus after a new `boxKey`', () => {
      const props = draw({ draft: 'first' })
      expect(area().value).toBe('first')
      act(() => {
        area().blur()
      })
      view.draw(<WishDock {...props} boxKey={1} draft='the refused text' />)
      expect(area().value).toBe('the refused text')
      expect(document.activeElement).toBe(area())
    })

    it('keeps the text of the box when `boxKey` stays', () => {
      const props = draw({ draft: 'first' })
      view.draw(<WishDock {...props} draft='second' />)
      expect(area().value).toBe('first')
    })
  })

  describe('the focus order', () => {
    const focusable = () =>
      Array.from(
        view.container.querySelectorAll<HTMLElement>('button, textarea, [tabindex]:not([tabindex="-1"])'),
      ).filter((element) => !(element as HTMLButtonElement).disabled && element.closest('[hidden]') === null)
    const names = () =>
      focusable().map((element) =>
        element.getAttribute('role') === 'log' ? 'log' : (element.getAttribute('aria-label') ?? element.textContent),
      )

    it('goes from `Undo last wish` to the conversation to the text and its button', () => {
      draw({ canUndo: true, draft: 'text' })
      expect(names()).toEqual(['Undo last wish', 'log', 'Wish', 'Make a wish'])
    })

    it('puts the check list and its buttons between the header and the prompt box, with the conversation out of the order', () => {
      draw({
        canUndo: true,
        draft: 'text',
        check: { items: ['product: scripts/Count.ts'], onUndoAll: noop, onCancel: noop },
      })
      expect(names()).toEqual(['Undo last wish', 'Later changes', 'Cancel', 'Undo all', 'Wish', 'Make a wish'])
    })

    it('skips the disabled `Undo last wish`', () => {
      draw()
      expect(names()[0]).toBe('log')
    })
  })
})

describe('WishDock text', () => {
  const view = useRender()
  const HTML = '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="#">link</a>'
  const tags = () => Array.from(view.container.querySelectorAll('*')).map((element) => element.tagName)
  const drawWith = (props: Partial<WishDockProps>) => {
    view.draw(<WishDock {...base()} {...props} />)
  }
  const sameTags = (make: (value: string) => Partial<WishDockProps>) => {
    drawWith(make('PLAIN'))
    const plain = tags()
    drawWith(make(HTML))
    expect(tags()).toEqual(plain)
    expect(view.container.textContent).toContain(HTML)
    expect(Object.hasOwn(window, 'injected')).toBe(false)
  }

  const noHtmlElement = () => {
    for (const tag of ['img', 'script', 'a', 'b']) {
      expect(view.container.querySelector(tag), tag).toBeNull()
    }
    expect(view.container.textContent).toContain('<img src=x onerror="window.injected=1"><script>')
    expect(Object.hasOwn(window, 'injected')).toBe(false)
  }

  it('shows the HTML in the texts of a turn as text', () => {
    drawWith({
      turns: [
        turn(1, {
          wish: HTML,
          reply: undefined,
          changes: 1,
          answer: { text: HTML, changes: [{ target: 'product', text: HTML }], assumptions: [HTML] },
        }),
      ],
    })
    noHtmlElement()
  })

  it('shows the HTML in the reply of a turn as text', () => {
    drawWith({ turns: [turn(1, { reply: HTML })] })
    noHtmlElement()
  })

  it('shows the problem of a turn as text', () => {
    sameTags((value) => ({ turns: [turn(1, { status: 'failed', problem: value })] }))
  })

  it('shows `sendLine` as text', () => {
    sameTags((value) => ({ sendLine: value }))
  })

  it('shows `undoLine` as text', () => {
    sameTags((value) => ({ undoLine: value }))
  })

  it('shows `disabledReason` as text', () => {
    sameTags((value) => ({ disabledReason: value }))
  })

  it('shows a draft as the value of the text field', () => {
    drawWith({ draft: 'PLAIN', boxKey: 1 })
    const plain = tags()
    drawWith({ draft: HTML, boxKey: 2 })
    expect(tags()).toEqual(plain)
    expect((view.container.querySelector('textarea') as HTMLTextAreaElement).value).toBe(HTML)
  })

  it('shows the items of the undo check as text', () => {
    sameTags((value) => ({ check: { items: [value], onUndoAll: noop, onCancel: noop } }))
  })
})

describe('the source of the wish box', () => {
  const src = join(import.meta.dirname, '..')
  const files = [
    'components/Markdown.tsx',
    'components/WishTurn.tsx',
    'components/UndoCheck.tsx',
    'components/WishDock.tsx',
    'style-guide/sections/components/WishBoxSpecimens.tsx',
    'tools/WishTool.tsx',
  ].filter((file) => file !== 'tools/WishTool.tsx' || existsSync(join(src, file)))
  const forbidden = [
    'dangerouslySetInnerHTML',
    'innerHTML',
    'outerHTML',
    'insertAdjacentHTML',
    'createContextualFragment',
    'DOMParser',
    '__html',
    'document.write',
    'new Function',
    'eval(',
    'Reflect.set',
    'setAttribute',
    'srcdoc',
  ]

  it('reads at least the four files of the components and the specimens', () => {
    expect(files.length).toBeGreaterThanOrEqual(4)
  })

  it.each(files)('%s makes no HTML from a text', (file) => {
    const source = readFileSync(join(src, file), 'utf8')
    expect(forbidden.filter((word) => source.includes(word))).toEqual([])
  })

  it.each(files)('%s has no computed or aliased name of a property that sets HTML', (file) => {
    const source = readFileSync(join(src, file), 'utf8')
    // A literal with `HTML` and no space, a joined name, and a property set by a helper.
    expect(source.match(/['"`][^'"`\s]*HTML[^'"`\s]*['"`]/g) ?? []).toEqual([])
    expect(source.match(/\[\s*['"`][^\]]*['"`]\s*\+/g) ?? []).toEqual([])
    expect(source.match(/\.current\s*\.\s*(inner|outer)/g) ?? []).toEqual([])
    expect(source.match(/Object\.assign|Reflect\./g) ?? []).toEqual([])
  })
})
