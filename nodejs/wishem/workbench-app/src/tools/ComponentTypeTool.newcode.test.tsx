import { EditorView } from '@codemirror/view'
import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { NewCodeOutcome } from '@thrashplay/wishem-agent'
import type { Model } from '@thrashplay/wishem-core'
import { COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { fakeStagePort, STAGE_OFF } from '../test/stage.js'
import { clearCodeTab, CODE_TAB_KEY, readCodeTab, type CodeTab } from './code-tab.js'
import { ComponentTypeTool, type ComponentTypeToolProps } from './ComponentTypeTool.js'
import { newCode, saveCode } from './save-code.js'

vi.mock('./save-code.js', () => ({ saveCode: vi.fn(), newCode: vi.fn() }))

const SIDE = JSON.stringify({ componentType: COLOR_TYPE })
const SCRIPT = 'export default {}\n'
const VIEW = 'export const Player = () => null\n'

const modelOf = (label: string): Model => ({
  assets: [],
  definitions: [{ id: COLOR_TYPE, label, fields: [] }],
  entities: [],
})
const agent: AgentPart = { wishes: [], used: [] }
const WITH_SCRIPT = { 'scripts/Player.ts': SCRIPT, 'scripts/Player.script.json': SIDE }
const WITH_BOTH = { ...WITH_SCRIPT, 'views/Player.tsx': VIEW, 'views/Player.view.json': SIDE }

describe('ComponentTypeTool New script and New view', () => {
  const view = useRender()
  const port = fakeStagePort()
  const make = vi.mocked(newCode)
  const onClose = vi.fn()

  beforeEach(() => {
    make.mockReset()
    vi.mocked(saveCode).mockReset()
    onClose.mockReset()
    clearCodeTab(window.sessionStorage)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const set = (code: Record<string, string>, label = 'Player', target: 'product' | 'workbench' = 'product') => {
    act(() => {
      port.set({
        [target === 'product' ? 'product' : 'store']: modelOf(label),
        [target === 'product' ? 'product-code' : 'code']: code,
        agent,
      })
    })
  }
  const draw = (code: Record<string, string> = {}, props: Partial<ComponentTypeToolProps> = {}, label = 'Player') => {
    set(code, label, props.target)
    view.draw(
      <ComponentTypeTool
        port={Object.assign(port, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
        input={{ submit: vi.fn() }}
        stage={STAGE_OFF}
        target='product'
        type={COLOR_TYPE}
        selection={[]}
        closeGuard={{}}
        onClose={onClose}
        {...props}
      />,
    )
  }
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((entry) => entry.textContent === name)
  const openCode = () => {
    act(() => {
      button('Code')?.click()
    })
  }
  const press = async (name: string) => {
    await act(async () => {
      pressElement(button(name) as HTMLElement)
      await new Promise((done) => setTimeout(done, 0))
    })
  }
  const input = () => view.container.querySelector('[data-new-name]') as HTMLInputElement
  const status = () => view.container.querySelector('[data-new-status]')?.textContent
  const error = () => view.container.querySelector('[data-shown-error]')?.textContent
  const type = (name: string) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    act(() => {
      set?.call(input(), name)
      input().dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const key = (target: Element, name: string) => {
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
    })
  }
  const editor = () => EditorView.findFromDOM(view.container.querySelector('.cm-editor') as HTMLElement)
  const typeInEditor = (insert: string) => {
    act(() => {
      editor()?.dispatch({ changes: { from: 0, insert } })
    })
  }
  const made = (path: string, extra: Partial<Extract<NewCodeOutcome, { status: 'made' }>> = {}): NewCodeOutcome => ({
    status: 'made',
    seq: 1,
    path,
    problems: [],
    more: 0,
    ...extra,
  })
  const stored = () => readCodeTab(window.sessionStorage)
  const deferred = () => {
    let done: (outcome: NewCodeOutcome) => void = () => undefined
    const promise = new Promise<NewCodeOutcome>((resolve) => {
      done = resolve
    })
    return { promise, done }
  }

  it('shows both buttons for a type with no script and no view, and only New view with a script', () => {
    draw()
    openCode()
    expect(button('New script')).toBeDefined()
    expect(button('New view')).toBeDefined()
    draw(WITH_SCRIPT)
    expect(button('New script')).toBeUndefined()
    expect(button('New view')).toBeDefined()
    draw(WITH_BOTH)
    expect(button('New view')).toBeUndefined()
  })

  it('shows no button for a type of the workbench', () => {
    draw({}, { target: 'workbench' })
    openCode()
    expect(button('New script')).toBeUndefined()
    expect(button('New view')).toBeUndefined()
    expect(view.container.textContent).toContain('This type has no script and no view.')
  })

  it('shows the zero-state texts of a product type', () => {
    draw()
    openCode()
    expect(view.container.textContent).toContain('This type has no script and no view.')
    expect(view.container.textContent).toContain(
      'Select New script or New view to make one, or make a wish in the tab Wish.',
    )
  })

  it('sends the kind, the type, and the name one time, with a busy and disabled button', async () => {
    const call = deferred()
    make.mockReturnValue(call.promise)
    draw({}, {}, 'Health bar')
    openCode()
    await press('New script')
    expect(make).toHaveBeenCalledTimes(1)
    expect(make).toHaveBeenCalledWith({ kind: 'script', componentType: COLOR_TYPE, name: 'HealthBar' })
    const busy = button('Making…') as HTMLButtonElement
    expect(busy.disabled).toBe(true)
    expect(busy.getAttribute('aria-busy')).toBe('true')
    pressElement(busy)
    pressElement(button('New view') as HTMLElement)
    expect(make).toHaveBeenCalledTimes(1)
    await act(async () => {
      call.done({ status: 'refused', text: 'Stop.' })
      await Promise.resolve()
    })
    expect((button('New script') as HTMLButtonElement).disabled).toBe(false)
  })

  it('opens the question for a name in use, with the focus in Name', async () => {
    draw({ 'scripts/HealthBar.ts': '' }, {}, 'Health bar')
    openCode()
    await press('New script')
    expect(make).not.toHaveBeenCalled()
    expect(input().value).toBe('HealthBar')
    expect(document.activeElement).toBe(input())
    expect(error()).toBe('The name HealthBar is in use in the scripts folder.')
  })

  it('opens the question for a label with no name', async () => {
    draw({}, {}, '123')
    openCode()
    await press('New view')
    expect(make).not.toHaveBeenCalled()
    expect(input().value).toBe('')
    expect(error()).toBe('The label gives no file name.')
    key(input(), 'Escape')
    expect(view.container.querySelector('[data-new-name]')).toBeNull()
    expect(document.activeElement).toBe(button('New view'))
  })

  it('shows the error of a bad name or a name in use at Create, and sends nothing', async () => {
    draw({ 'views/Taken.tsx': '' }, {}, '123')
    openCode()
    await press('New view')
    type('9x')
    await press('Create')
    expect(error()).toBe('A name starts with a letter and has only letters and digits.')
    type('taken')
    await press('Create')
    expect(error()).toBe('The name taken is in use in the views folder.')
    type('')
    await press('Create')
    expect(error()).toBe('A name starts with a letter and has only letters and digits.')
    expect(make).not.toHaveBeenCalled()
  })

  it('creates with a new name by the button and by Enter, and closes the question', async () => {
    make.mockResolvedValue(made('scripts/HealthBar2.ts'))
    draw({ 'scripts/HealthBar.ts': '' }, {}, 'Health bar')
    openCode()
    await press('New script')
    type('HealthBar2')
    await press('Create')
    expect(make).toHaveBeenCalledWith({ kind: 'script', componentType: COLOR_TYPE, name: 'HealthBar2' })
    expect(view.container.querySelector('[data-new-name]')).toBeNull()
    await press('New script')
    type('HealthBar3')
    await act(async () => {
      key(input(), 'Enter')
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(make).toHaveBeenCalledTimes(2)
    expect(make.mock.calls[1]?.[0].name).toBe('HealthBar3')
  })

  it('closes the question with Cancel and moves the focus to the button', async () => {
    draw({ 'scripts/HealthBar.ts': '' }, {}, 'Health bar')
    openCode()
    await press('New script')
    await press('Cancel')
    expect(view.container.querySelector('[data-new-name]')).toBeNull()
    expect(document.activeElement).toBe(button('New script'))
  })

  it('shows the status line of a made file, shows it in File, and focuses the editor', async () => {
    make.mockImplementation(() => {
      set({ ...WITH_SCRIPT, 'scripts/Other.ts': '', 'scripts/Other.script.json': '{}' }, 'Player')
      return Promise.resolve(made('scripts/Player.ts'))
    })
    draw()
    openCode()
    await press('New script')
    expect(status()).toBe('Made scripts/Player.ts.')
    expect(view.container.querySelector('[data-path="scripts/Player.ts"]')).not.toBeNull()
    expect(document.activeElement).toBe(view.container.querySelector('.cm-content'))
  })

  it('does not take the focus again when the editor mounts again', async () => {
    make.mockImplementation(() => {
      set({ ...WITH_SCRIPT, 'scripts/Other.ts': '', 'scripts/Other.script.json': '{}' }, 'Player')
      return Promise.resolve(made('scripts/Player.ts'))
    })
    draw()
    openCode()
    await press('New script')
    const select = () => view.container.querySelector('[role="combobox"]') as HTMLElement
    const choose = (path: string) => {
      act(() => {
        pressElement(select())
      })
      const option = Array.from(document.querySelectorAll('[role="option"]')).find((entry) =>
        entry.textContent.startsWith(path),
      )
      act(() => {
        pressElement(option as HTMLElement)
      })
    }
    act(() => {
      select().focus()
    })
    choose('scripts/Player.script.json')
    choose('scripts/Player.ts')
    expect(view.container.querySelector('[data-path="scripts/Player.ts"]')).not.toBeNull()
    expect(document.activeElement).not.toBe(view.container.querySelector('.cm-content'))
  })

  it('does not take the focus again after the tab Wish and back to the tab Code', async () => {
    make.mockImplementation(() => {
      set(WITH_SCRIPT, 'Player')
      return Promise.resolve(made('scripts/Player.ts'))
    })
    draw()
    openCode()
    await press('New script')
    act(() => {
      button('Wish')?.click()
    })
    const tab = button('Code') as HTMLElement
    act(() => {
      tab.focus()
      tab.click()
    })
    expect(view.container.querySelector('[data-path="scripts/Player.ts"]')).not.toBeNull()
    expect(document.activeElement).not.toBe(view.container.querySelector('.cm-content'))
  })

  it('shows File and the focus when the part holds the file only after the answer', async () => {
    make.mockResolvedValue(made('scripts/Player.ts'))
    draw()
    openCode()
    await press('New script')
    expect(status()).toBe('Made scripts/Player.ts.')
    expect(view.container.querySelector('.cm-editor')).toBeNull()
    set(WITH_SCRIPT)
    expect(view.container.querySelector('[data-path="scripts/Player.ts"]')).not.toBeNull()
    expect(document.activeElement).toBe(view.container.querySelector('.cm-content'))
  })

  it.each<[string, Partial<Extract<NewCodeOutcome, { status: 'made' }>>, string]>([
    [
      'problems',
      { problems: [{ file: 'Player.ts', message: 'a' }], more: 1 },
      'Made scripts/Player.ts. The check found 2 problems.',
    ],
    [
      'one problem',
      { problems: [{ file: 'Player.ts', message: 'a' }] },
      'Made scripts/Player.ts. The check found 1 problem.',
    ],
    ['a note', { checkNote: 'It timed out.' }, 'Made scripts/Player.ts. The check did not run: It timed out.'],
  ])('shows the status line of a made file with %s', async (_name, extra, line) => {
    make.mockResolvedValue(made('scripts/Player.ts', extra))
    draw()
    openCode()
    await press('New script')
    expect(status()).toBe(line)
  })

  it('opens the question with the text of name-used', async () => {
    make.mockResolvedValue({ status: 'name-used', text: 'The name Player is in use in the scripts folder.' })
    draw()
    openCode()
    await press('New script')
    expect(input().value).toBe('Player')
    expect(error()).toBe('The name Player is in use in the scripts folder.')
    expect(document.activeElement).toBe(input())
  })

  it('shows Not made. and the text of a refusal', async () => {
    make.mockResolvedValue({ status: 'refused', text: 'The workbench did not answer.' })
    draw()
    openCode()
    await press('New script')
    expect(status()).toBe('Not made. The workbench did not answer.')
    expect((button('New script') as HTMLButtonElement).disabled).toBe(false)
  })

  it('drops the draft of a file that leaves the code part', () => {
    draw(WITH_SCRIPT)
    openCode()
    typeInEditor('x')
    expect(view.container.textContent).toContain('Not saved')
    set({})
    expect(view.container.textContent).not.toContain('Not saved')
    expect(view.container.textContent).not.toContain('scripts/Player.ts')
    expect(view.container.querySelector('[data-leave-check]')).toBeNull()
    set(WITH_SCRIPT)
    expect(view.container.textContent).not.toContain('Not saved')
    expect(editor()?.state.doc.toString()).toBe(SCRIPT)
  })

  it('drops the message of a change outside the editor for a file that leaves', () => {
    draw(WITH_SCRIPT)
    openCode()
    typeInEditor('x')
    set({ ...WITH_SCRIPT, 'scripts/Player.ts': `${SCRIPT}//\n` })
    expect(view.container.textContent).toContain('changed outside the editor')
    set({})
    expect(view.container.textContent).not.toContain('changed outside the editor')
  })

  it('ends the check before a close when the dirty file leaves', () => {
    draw(WITH_SCRIPT)
    openCode()
    typeInEditor('x')
    pressElement(view.container.querySelector('[data-back]') as HTMLElement)
    expect(view.container.querySelector('[data-leave-check]')).not.toBeNull()
    set({})
    expect(view.container.querySelector('[data-leave-check]')).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  describe('the key wishem.codeTab', () => {
    it('writes the key while the tab Code is open, and removes it for the tab Wish', () => {
      draw(WITH_BOTH)
      expect(stored()).toBeUndefined()
      openCode()
      expect(stored()).toEqual({ target: 'product', type: COLOR_TYPE, file: 'scripts/Player.ts' })
      act(() => {
        button('Wish')?.click()
      })
      expect(window.sessionStorage.getItem(CODE_TAB_KEY)).toBeNull()
    })

    it('writes the status line, and removes the key at the end of the panel', async () => {
      make.mockResolvedValue({ status: 'refused', text: 'No.' })
      draw()
      openCode()
      await press('New script')
      expect(stored()).toEqual({ target: 'product', type: COLOR_TYPE, status: 'Not made. No.' })
      view.draw(null)
      expect(window.sessionStorage.getItem(CODE_TAB_KEY)).toBeNull()
    })

    it('writes the pending view and its file before the call, and replaces it with the status', async () => {
      const call = deferred()
      let seen: CodeTab | undefined
      make.mockImplementation(() => {
        seen = stored()
        return call.promise
      })
      draw(WITH_SCRIPT)
      openCode()
      await press('New view')
      expect(seen).toEqual({
        target: 'product',
        type: COLOR_TYPE,
        file: 'views/Player.tsx',
        pending: { kind: 'view', path: 'views/Player.tsx' },
      })
      await act(async () => {
        call.done(made('views/Player.tsx'))
        await Promise.resolve()
      })
      expect(stored()?.pending).toBeUndefined()
      expect(stored()?.status).toBe('Made views/Player.tsx.')
    })

    it('removes the pending view after a refusal', async () => {
      make.mockResolvedValue({ status: 'refused', text: 'No.' })
      draw(WITH_SCRIPT)
      openCode()
      await press('New view')
      expect(stored()).toEqual({
        target: 'product',
        type: COLOR_TYPE,
        file: 'scripts/Player.ts',
        status: 'Not made. No.',
      })
    })

    it('does not write a pending script', async () => {
      const call = deferred()
      let seen: CodeTab | undefined
      make.mockImplementation(() => {
        seen = stored()
        return call.promise
      })
      draw()
      openCode()
      await press('New script')
      expect(seen?.pending).toBeUndefined()
    })

    it('opens on the tab Code with the file and the status of the key', () => {
      draw(WITH_BOTH, {
        restore: { target: 'product', type: COLOR_TYPE, file: 'views/Player.tsx', status: 'Made scripts/Player.ts.' },
      })
      expect(view.container.querySelector('[data-path="views/Player.tsx"]')).not.toBeNull()
      expect(status()).toBe('Made scripts/Player.ts.')
      expect(stored()).toEqual({
        target: 'product',
        type: COLOR_TYPE,
        file: 'views/Player.tsx',
        status: 'Made scripts/Player.ts.',
      })
    })

    it('shows the status and the focus for a pending view that the part holds', () => {
      draw(WITH_BOTH, {
        restore: {
          target: 'product',
          type: COLOR_TYPE,
          file: 'views/Player.tsx',
          pending: { kind: 'view', path: 'views/Player.tsx' },
        },
      })
      expect(status()).toBe('Made views/Player.tsx.')
      expect(document.activeElement).toBe(view.container.querySelector('.cm-content'))
      expect(stored()?.pending).toBeUndefined()
      expect(stored()?.status).toBe('Made views/Player.tsx.')
    })

    it.each([
      ['after the part holds the file', false],
      ['before the part holds the file', true],
    ])('keeps the focus of a made view through a reload, %s', async (_name, holdsFirst) => {
      make.mockImplementation(() => {
        if (holdsFirst) {
          set(WITH_BOTH)
        }
        return Promise.resolve(made('views/Player.tsx'))
      })
      draw(WITH_SCRIPT)
      openCode()
      await press('New view')
      expect(stored()?.focus).toBe('views/Player.tsx')
      const key = window.sessionStorage.getItem(CODE_TAB_KEY)
      view.draw(null)
      window.sessionStorage.setItem(CODE_TAB_KEY, key ?? '')
      const restore = stored()
      draw(WITH_BOTH, { restore })
      expect(view.container.querySelector('[data-path="views/Player.tsx"]')).not.toBeNull()
      expect(status()).toBe('Made views/Player.tsx.')
      expect(document.activeElement).toBe(view.container.querySelector('.cm-content'))
      expect(stored()?.focus).toBeUndefined()
    })

    it('waits for the part to hold the file of the focus, and keeps the key of a panel that did not start from it', () => {
      draw(WITH_SCRIPT, {
        restore: { target: 'product', type: COLOR_TYPE, file: 'views/Player.tsx', focus: 'views/Player.tsx' },
      })
      expect(stored()?.focus).toBe('views/Player.tsx')
      set(WITH_BOTH)
      expect(document.activeElement).toBe(view.container.querySelector('.cm-content'))
      expect(stored()?.focus).toBeUndefined()
    })

    it('waits for the part to hold the pending view', () => {
      draw(WITH_SCRIPT, {
        restore: {
          target: 'product',
          type: COLOR_TYPE,
          file: 'views/Player.tsx',
          pending: { kind: 'view', path: 'views/Player.tsx' },
        },
      })
      expect(status()).toBe('')
      expect(stored()?.pending).toEqual({ kind: 'view', path: 'views/Player.tsx' })
      set(WITH_BOTH)
      expect(status()).toBe('Made views/Player.tsx.')
      expect(stored()?.pending).toBeUndefined()
    })
  })

  describe('a draft stops New view', () => {
    it('sends nothing and shows the text', async () => {
      draw(WITH_SCRIPT)
      openCode()
      typeInEditor('x')
      await press('New view')
      expect(make).not.toHaveBeenCalled()
      expect(status()).toBe('Not made. Save each file first: a new view reloads the page.')
      expect(readCodeTab(window.sessionStorage)?.pending).toBeUndefined()
    })

    it('does not stop New script', async () => {
      make.mockResolvedValue({ status: 'refused', text: 'x' })
      draw({ 'views/Player.tsx': VIEW, 'views/Player.view.json': SIDE })
      openCode()
      typeInEditor('x')
      await press('New script')
      expect(make).toHaveBeenCalledTimes(1)
    })
  })
})
