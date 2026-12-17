import { EditorView } from '@codemirror/view'
import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { SaveCodeOutcome } from '@thrashplay/wishem-agent'
import type { Model } from '@thrashplay/wishem-core'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Reveal } from '../components/reveal.js'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { fakeStagePort, STAGE_OFF } from '../test/stage.js'
import { ComponentTypeTool, type ComponentTypeToolProps } from './ComponentTypeTool.js'
import { saveCode } from './save-code.js'

vi.mock('./save-code.js', () => ({ saveCode: vi.fn() }))

const SCRIPT = 'export default {\n  tick() {\n    return 1\n  },\n}\n'
const VIEW = 'export const Count = () => null\n'
const SIDE = JSON.stringify({ componentType: COLOR_TYPE })

const model: Model = {
  assets: [],
  definitions: [{ id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] }],
  entities: [
    {
      id: SAMPLE_ENTITY,
      enabled: true,
      components: [{ id: 'c_00000000-0000-4000-8000-000000000001', type: COLOR_TYPE, enabled: true, fields: {} }],
    },
  ],
}

const codeOf = (script = SCRIPT): Record<string, string> => ({
  'scripts/Count.ts': script,
  'scripts/Count.script.json': SIDE,
  'views/Count.tsx': VIEW,
  'views/Count.view.json': SIDE,
})
const agent: AgentPart = { wishes: [], used: [] }

describe('ComponentTypeTool tab Code with an editor', () => {
  const view = useRender()
  const port = fakeStagePort()
  const save = vi.mocked(saveCode)

  beforeEach(() => {
    save.mockReset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const parts = (code: Record<string, string>, target: 'product' | 'workbench' = 'product') => ({
    [target === 'product' ? 'product' : 'store']: model,
    [target === 'product' ? 'product-code' : 'code']: code,
    agent,
  })
  const set = (code: Record<string, string>, target: 'product' | 'workbench' = 'product') => {
    act(() => {
      port.set(parts(code, target))
    })
  }
  const draw = (props: Partial<ComponentTypeToolProps> = {}, code = codeOf()) => {
    set(code, props.target)
    view.draw(
      <ComponentTypeTool
        port={Object.assign(port, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
        input={{ submit: vi.fn() }}
        stage={STAGE_OFF}
        target='product'
        type={COLOR_TYPE}
        selection={[]}
        closeGuard={{}}
        onClose={() => undefined}
        {...props}
      />,
    )
    openCode()
  }
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((entry) => entry.textContent.includes(name))
  const openCode = () => {
    act(() => {
      button('Code')?.click()
    })
  }
  const editor = () => EditorView.findFromDOM(view.container.querySelector('.cm-editor') as HTMLElement) as EditorView
  const doc = () => editor().state.doc.toString()
  const type = (insert: string) => {
    act(() => {
      editor().dispatch({ changes: { from: 0, insert } })
    })
  }
  const trigger = () => view.container.querySelector('[role="combobox"]') as HTMLElement
  const choose = (path: string) => {
    pressElement(trigger())
    const option = Array.from(document.querySelectorAll('[role="option"]')).find((entry) =>
      entry.textContent.startsWith(path),
    )
    pressElement(option as HTMLElement)
  }
  const press = async (name: string) => {
    await act(async () => {
      button(name)?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
  }
  const text = () => view.container.textContent
  const status = () => view.container.querySelector('[data-code-status]')?.textContent

  it('gives the root a full-height flex column', () => {
    draw()
    const root = view.container.firstElementChild as HTMLElement
    expect(root.className).toBe('flex h-full min-h-0 flex-col')
  })

  it('shows the script of a product type in the editor', () => {
    draw()
    expect(doc()).toBe(SCRIPT)
    expect(view.container.querySelector('pre')).toBeNull()
    expect(button('Save')).toBeDefined()
  })

  it('shows a sidecar read-only, with no Save', () => {
    draw()
    choose('scripts/Count.script.json')
    expect(view.container.querySelector('.cm-editor')).toBeNull()
    expect(view.container.querySelector('pre')).not.toBeNull()
    expect(button('Save')).toBeUndefined()
  })

  it('shows each file of the workbench read-only', () => {
    draw({ target: 'workbench' })
    expect(view.container.querySelector('.cm-editor')).toBeNull()
    expect(view.container.querySelector('pre')).not.toBeNull()
    expect(button('Save')).toBeUndefined()
  })

  it('shows Not saved and (not saved) after a key, and removes them after a save', async () => {
    save.mockResolvedValue({ status: 'saved', seq: 2, problems: [], more: 0 })
    draw()
    expect(text()).not.toContain('Not saved')
    type('x')
    expect(text()).toContain('Not saved')
    expect(trigger().textContent).toBe('scripts/Count.ts (not saved)')
    await press('Save')
    expect(text()).not.toContain('Not saved')
    expect(text()).not.toContain('(not saved)')
  })

  it('sends target, path, code, and base, and shows Saved.', async () => {
    save.mockResolvedValue({ status: 'saved', seq: 2, problems: [], more: 0 })
    draw()
    type('//\n')
    await press('Save')
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({
      target: 'product',
      path: 'scripts/Count.ts',
      code: `//\n${SCRIPT}`,
      base: SCRIPT,
    })
    expect(status()).toBe('Saved.')
  })

  it('sends the saved text as the base of the next save', async () => {
    save.mockResolvedValue({ status: 'saved', seq: 2, problems: [], more: 0 })
    draw()
    type('a')
    await press('Save')
    type('b')
    await press('Save')
    expect(save.mock.calls[1]?.[0]).toEqual({
      target: 'product',
      path: 'scripts/Count.ts',
      code: `ba${SCRIPT}`,
      base: `a${SCRIPT}`,
    })
  })

  it.each<[string, SaveCodeOutcome, string]>([
    [
      'one problem',
      {
        status: 'saved',
        seq: 1,
        problems: [{ file: 'Count.ts', line: 4, column: 7, code: 'TS2322', message: 'No.' }],
        more: 0,
      },
      'Saved. The check found 1 problem.',
    ],
    [
      'problems and more',
      {
        status: 'saved',
        seq: 1,
        problems: [
          { file: 'Count.ts', line: 1, message: 'a' },
          { file: 'Count.ts', line: 2, message: 'b' },
        ],
        more: 3,
      },
      'Saved. The check found 5 problems.',
    ],
    [
      'a check that did not run',
      { status: 'saved', seq: 1, problems: [], more: 0, checkNote: 'The check took more than 20 seconds.' },
      'Saved. The check did not run: The check took more than 20 seconds.',
    ],
    ['unchanged', { status: 'unchanged', problems: [], more: 0 }, 'Saved.'],
    [
      'a refusal',
      { status: 'refused', text: 'The code has 300000 bytes. The limit is 262144 bytes.' },
      'Not saved. The code has 300000 bytes. The limit is 262144 bytes.',
    ],
  ])('shows the status line of %s', async (_name, outcome, expected) => {
    save.mockResolvedValue(outcome)
    draw()
    type('x')
    await press('Save')
    expect(status()).toBe(expected)
  })

  it('keeps the text and Not saved after a refused save', async () => {
    save.mockResolvedValue({ status: 'refused', text: 'The workbench did not answer.' })
    draw()
    type('x')
    await press('Save')
    expect(doc()).toBe(`x${SCRIPT}`)
    expect(text()).toContain('Not saved')
  })

  it('shows the list of problems and the marks of a save', async () => {
    save.mockResolvedValue({
      status: 'saved',
      seq: 1,
      problems: [{ file: 'Count.ts', line: 2, column: 3, code: 'TS2322', message: 'Bad.' }],
      more: 2,
    })
    draw()
    type('x')
    await press('Save')
    expect(
      Array.from(view.container.querySelectorAll('[data-code-problems] li')).map((entry) => entry.textContent),
    ).toEqual(['Line 2, column 3: TS2322 Bad.', '2 more problems'])
    expect(view.container.querySelectorAll('.cm-problem-line')).toHaveLength(1)
  })

  it('disables Save while a save runs, and sends one save for two presses', async () => {
    let finish: (outcome: SaveCodeOutcome) => void = () => undefined
    save.mockReturnValue(new Promise((done) => (finish = done)))
    draw()
    type('x')
    await press('Save')
    expect((button('Save') as HTMLButtonElement).disabled).toBe(true)
    await press('Save')
    expect(save).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish({ status: 'saved', seq: 1, problems: [], more: 0 })
      await new Promise((done) => setTimeout(done, 0))
    })
    expect((button('Save') as HTMLButtonElement).disabled).toBe(false)
  })

  it('saves one time for Ctrl+S with the focus on File', async () => {
    save.mockResolvedValue({ status: 'saved', seq: 1, problems: [], more: 0 })
    draw()
    type('x')
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })
    await act(async () => {
      trigger().dispatchEvent(event)
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(event.defaultPrevented).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('keeps a draft across a change of File and of the tab', () => {
    draw()
    type('x')
    choose('views/Count.tsx')
    expect(doc()).toBe(VIEW)
    choose('scripts/Count.ts')
    expect(doc()).toBe(`x${SCRIPT}`)
    expect(text()).toContain('Not saved')
    act(() => {
      button('Wish')?.click()
    })
    openCode()
    expect(doc()).toBe(`x${SCRIPT}`)
    act(() => {
      editor().contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }),
      )
    })
    expect(doc()).toBe(SCRIPT)
  })

  it('shows the new text of the part when the draft is clean', () => {
    draw()
    set(codeOf('export default { new: 1 }\n'))
    expect(doc()).toBe('export default { new: 1 }\n')
    expect(text()).not.toContain('changed outside the editor')
  })

  it('keeps a dirty draft and shows the message for a new text of the part', () => {
    draw()
    type('x')
    set(codeOf('export default { new: 1 }\n'))
    expect(doc()).toBe(`x${SCRIPT}`)
    expect(text()).toContain('scripts/Count.ts changed outside the editor.')
  })

  it('Load the file shows the new text and removes Not saved', () => {
    draw()
    type('x')
    set(codeOf('export default { new: 1 }\n'))
    act(() => {
      button('Load the file')?.click()
    })
    expect(doc()).toBe('export default { new: 1 }\n')
    expect(text()).not.toContain('Not saved')
    expect(text()).not.toContain('changed outside the editor')
  })

  it('Keep my text takes the new text as the base of the next save', async () => {
    save.mockResolvedValue({ status: 'saved', seq: 3, problems: [], more: 0 })
    draw()
    type('x')
    set(codeOf('export default { new: 1 }\n'))
    act(() => {
      button('Keep my text')?.click()
    })
    expect(text()).not.toContain('changed outside the editor')
    expect(text()).toContain('Not saved')
    await press('Save')
    expect(save.mock.calls[0]?.[0]).toMatchObject({ base: 'export default { new: 1 }\n' })
  })

  it('shows the message for the outcome changed, and keeps the text', async () => {
    save.mockResolvedValue({ status: 'changed', text: 'export default { wish: 1 }\n' })
    draw()
    type('x')
    await press('Save')
    expect(text()).toContain('scripts/Count.ts changed outside the editor.')
    expect(doc()).toBe(`x${SCRIPT}`)
  })

  it('makes no message for the echo of a saved text, before or after the answer', async () => {
    let finish: (outcome: SaveCodeOutcome) => void = () => undefined
    save.mockReturnValue(new Promise((done) => (finish = done)))
    draw()
    type('x')
    await press('Save')
    set(codeOf(`x${SCRIPT}`))
    await act(async () => {
      finish({ status: 'saved', seq: 1, problems: [], more: 0 })
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(text()).not.toContain('changed outside the editor')
    expect(text()).not.toContain('Not saved')
  })

  it('shows a text that lands during the save, after the answer', async () => {
    let finish: (outcome: SaveCodeOutcome) => void = () => undefined
    save.mockReturnValue(new Promise((done) => (finish = done)))
    draw()
    type('x')
    await press('Save')
    set(codeOf(`x${SCRIPT}`))
    set(codeOf('export default { wish: 1 }\n'))
    await act(async () => {
      finish({ status: 'saved', seq: 1, problems: [], more: 0 })
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(doc()).toBe('export default { wish: 1 }\n')
    expect(text()).not.toContain('Not saved')
    expect(text()).not.toContain('changed outside the editor')
  })

  it('asks for a text that lands during the save when the draft is dirty after the answer', async () => {
    let finish: (outcome: SaveCodeOutcome) => void = () => undefined
    save.mockReturnValue(new Promise((done) => (finish = done)))
    draw()
    type('x')
    await press('Save')
    set(codeOf('export default { wish: 1 }\n'))
    type('y')
    await act(async () => {
      finish({ status: 'saved', seq: 1, problems: [], more: 0 })
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(doc()).toBe(`yx${SCRIPT}`)
    expect(text()).toContain('scripts/Count.ts changed outside the editor.')
  })

  it('marks the line of a go-to in the editor', () => {
    const reveal: Reveal = {
      n: 1,
      place: { kind: 'code', componentType: COLOR_TYPE, file: 'scripts/Count.ts', line: 3 },
      severity: 'error',
      message: 'Bad.',
    }
    draw({ reveal })
    expect(view.container.querySelector('.cm-marked-line')?.textContent).toContain('return 1')
  })

  describe('the check before a close', () => {
    const back = 'Back to the product panel'
    const guard = (): ComponentTypeToolProps['closeGuard'] => ({})
    const check = () => view.container.querySelector('[data-leave-check]')

    it('closes at once with no dirty draft', async () => {
      const onClose = vi.fn()
      draw({ onClose })
      await press(back)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(check()).toBeNull()
    })

    it('shows the check with the path and moves the focus to Cancel', async () => {
      const onClose = vi.fn()
      draw({ onClose })
      type('x')
      await press(back)
      expect(onClose).not.toHaveBeenCalled()
      expect(check()?.textContent).toContain('Leave with text that is not saved?')
      expect(check()?.textContent).toContain('scripts/Count.ts')
      expect(document.activeElement).toBe(button('Cancel'))
    })

    it('keeps the panel and the text at Cancel, and the focus goes back to the Back button', async () => {
      const onClose = vi.fn()
      draw({ onClose })
      type('x')
      await press(back)
      await press('Cancel')
      expect(onClose).not.toHaveBeenCalled()
      expect(check()).toBeNull()
      expect(doc()).toBe(`x${SCRIPT}`)
      expect(document.activeElement).toBe(button(back))
    })

    it('closes at Leave', async () => {
      const onClose = vi.fn()
      draw({ onClose })
      type('x')
      await press(back)
      await press('Leave')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('registers requestClose in closeGuard, which runs next at once for a clean draft', () => {
      const closeGuard = guard()
      draw({ closeGuard })
      const next = vi.fn()
      act(() => {
        closeGuard.current?.(next)
      })
      expect(next).toHaveBeenCalledTimes(1)
    })

    it('holds next of closeGuard for a dirty draft until Leave, and drops it at Cancel', async () => {
      const closeGuard = guard()
      draw({ closeGuard })
      type('x')
      const next = vi.fn()
      act(() => {
        closeGuard.current?.(next)
      })
      expect(next).not.toHaveBeenCalled()
      expect(check()).not.toBeNull()
      await press('Cancel')
      expect(next).not.toHaveBeenCalled()
      act(() => {
        closeGuard.current?.(next)
      })
      await press('Leave')
      expect(next).toHaveBeenCalledTimes(1)
    })

    it('clears closeGuard when the panel unmounts', () => {
      const closeGuard = guard()
      draw({ closeGuard })
      expect(closeGuard.current).toBeTypeOf('function')
      act(() => {
        view.draw(<div />)
      })
      expect(closeGuard.current).toBeUndefined()
    })

    it('adds a beforeunload listener for a dirty draft that calls preventDefault, and removes it for a clean one', () => {
      draw()
      const event = () => {
        const made = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(made)
        return made.defaultPrevented
      }
      expect(event()).toBe(false)
      type('x')
      expect(event()).toBe(true)
      act(() => {
        editor().dispatch({ changes: { from: 0, to: 1, insert: '' } })
      })
      expect(event()).toBe(false)
    })

    it('removes the beforeunload listener when the panel unmounts', () => {
      draw()
      type('x')
      act(() => {
        view.draw(<div />)
      })
      const made = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(made)
      expect(made.defaultPrevented).toBe(false)
    })
  })
})
