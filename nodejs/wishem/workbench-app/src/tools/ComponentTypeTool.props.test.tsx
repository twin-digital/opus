import { EditorView } from '@codemirror/view'
import type { AddPropsOutcome } from '@thrashplay/wishem-agent'
import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { Model } from '@thrashplay/wishem-core'
import { COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { fakeStagePort, STAGE_OFF } from '../test/stage.js'
import { clearCodeTab, readCodeTab } from './code-tab.js'
import { ComponentTypeTool, type ComponentTypeToolProps } from './ComponentTypeTool.js'
import { addProps, saveCode } from './save-code.js'

vi.mock('./save-code.js', () => ({ saveCode: vi.fn(), newCode: vi.fn(), addProps: vi.fn() }))

const ADD = 'Add to the prop map'
const model: Model = {
  assets: [],
  definitions: [
    {
      id: COLOR_TYPE,
      label: 'Player',
      fields: [
        { id: 'f-x', label: 'x', type: 'number' },
        { id: 'f-score', label: 'score', type: 'number' },
        { id: 'f-lives', label: 'lives', type: 'number' },
      ],
    },
  ],
  entities: [],
}
const agent: AgentPart = { wishes: [], used: [] }
const sidecar = (props: Record<string, string>) => JSON.stringify({ componentType: COLOR_TYPE, props })
const VIEW_CODE = {
  'views/Player.tsx': 'export const Player = () => null\n',
  'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score' }),
}
const SCRIPT_CODE = {
  'scripts/Player.ts': 'export default {}\n',
  'scripts/Player.script.json': sidecar({ x: 'f-x', score: 'f-score' }),
}

describe('ComponentTypeTool Add to the prop map', () => {
  const view = useRender()
  const port = fakeStagePort()
  const add = vi.mocked(addProps)

  beforeEach(() => {
    add.mockReset()
    vi.mocked(saveCode).mockReset()
    clearCodeTab(window.sessionStorage)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const set = (code: Record<string, string>, target: 'product' | 'workbench' = 'product') => {
    act(() => {
      port.set({
        [target === 'product' ? 'product' : 'store']: model,
        [target === 'product' ? 'product-code' : 'code']: code,
        agent,
      })
    })
  }
  const draw = (code: Record<string, string>, props: Partial<ComponentTypeToolProps> = {}) => {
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
        onClose={vi.fn()}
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
  const callout = () => view.container.querySelector('[data-new-props]')?.textContent
  const status = () => view.container.querySelector('[data-new-status]')?.textContent
  const stored = () => readCodeTab(window.sessionStorage)
  const typeInEditor = () => {
    const editor = EditorView.findFromDOM(view.container.querySelector('.cm-editor') as HTMLElement)
    act(() => {
      editor?.dispatch({ changes: { from: 0, insert: 'x' } })
    })
  }
  const deferred = () => {
    let done: (outcome: AddPropsOutcome) => void = () => undefined
    const promise = new Promise<AddPropsOutcome>((resolve) => {
      done = resolve
    })
    return { promise, done }
  }

  describe('the callout', () => {
    it('names the sidecar and the field of a view', () => {
      draw(VIEW_CODE)
      openCode()
      expect(callout()).toContain('The prop map of views/Player.view.json has no prop for lives.')
    })

    it('names the fields in the order of the definition', () => {
      draw({ ...VIEW_CODE, 'views/Player.view.json': sidecar({ y: 'f-score' }) })
      openCode()
      expect(callout()).toContain('has no prop for x, lives.')
    })

    it('shows for a script', () => {
      draw(SCRIPT_CODE)
      openCode()
      expect(callout()).toContain('The prop map of scripts/Player.script.json has no prop for lives.')
    })

    it('shows for the sidecar when it is the shown file', () => {
      draw(VIEW_CODE, { restore: { target: 'product', type: COLOR_TYPE, file: 'views/Player.view.json' } })
      expect(callout()).toContain('views/Player.view.json')
    })

    it('does not show for a sidecar that is not correct', () => {
      draw({ ...VIEW_CODE, 'views/Player.view.json': 'nope' })
      openCode()
      expect(callout()).toBeUndefined()
    })

    it('does not show for a target of the workbench', () => {
      draw(VIEW_CODE, { target: 'workbench' })
      openCode()
      expect(callout()).toBeUndefined()
    })

    it('does not show when each field has a prop', () => {
      draw({ ...VIEW_CODE, 'views/Player.view.json': sidecar({ x: 'f-x', s: 'f-score', l: 'f-lives' }) })
      openCode()
      expect(callout()).toBeUndefined()
    })

    it('goes when the part holds the new map', () => {
      draw(VIEW_CODE)
      openCode()
      set({ ...VIEW_CODE, 'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score', lives: 'f-lives' }) })
      expect(callout()).toBeUndefined()
    })
  })

  describe('the press', () => {
    it('sends path and fields once and shows the busy button', async () => {
      const call = deferred()
      add.mockReturnValue(call.promise)
      draw(VIEW_CODE)
      openCode()
      await press(ADD)
      await press(ADD)
      expect(add).toHaveBeenCalledTimes(1)
      expect(add).toHaveBeenCalledWith({ path: 'views/Player.view.json', fields: ['f-lives'] })
      const busy = button(ADD) as HTMLButtonElement
      expect(busy.disabled).toBe(true)
      expect(busy.getAttribute('aria-busy')).toBe('true')
      await act(async () => {
        call.done({ status: 'added', seq: 1, names: ['lives'] })
        await Promise.resolve()
      })
      expect((button(ADD) as HTMLButtonElement).disabled).toBe(false)
    })

    it('shows the names after added', async () => {
      add.mockResolvedValue({ status: 'added', seq: 1, names: ['lives'] })
      draw(VIEW_CODE)
      openCode()
      await press(ADD)
      expect(status()).toBe('Added to the prop map: lives.')
      expect(stored()?.status).toBe('Added to the prop map: lives.')
      expect(stored()?.pending).toBeUndefined()
    })

    it('moves the focus to the select File after added', async () => {
      add.mockImplementation(() => {
        set({ ...VIEW_CODE, 'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score', lives: 'f-lives' }) })
        return Promise.resolve({ status: 'added', seq: 1, names: ['lives'] })
      })
      draw(VIEW_CODE)
      openCode()
      await press(ADD)
      expect(document.activeElement).toBe(view.container.querySelector('[role="combobox"]'))
    })

    it('shows the names of two props', async () => {
      add.mockResolvedValue({ status: 'added', seq: 1, names: ['x', 'lives'] })
      draw({ ...VIEW_CODE, 'views/Player.view.json': sidecar({ y: 'f-score' }) })
      openCode()
      await press(ADD)
      expect(status()).toBe('Added to the prop map: x, lives.')
    })

    it('shows no error after unchanged', async () => {
      add.mockResolvedValue({ status: 'unchanged' })
      draw(VIEW_CODE)
      openCode()
      await press(ADD)
      expect(status()).toBe('')
      expect(view.container.querySelector('[data-shown-error]')).toBeNull()
    })

    it('shows the text after refused', async () => {
      add.mockResolvedValue({ status: 'refused', text: 'No.' })
      draw(VIEW_CODE)
      openCode()
      await press(ADD)
      expect(status()).toBe('Not added. No.')
    })

    it('writes the pending props of a view before the call', async () => {
      const call = deferred()
      let seen = stored()
      add.mockImplementation(() => {
        seen = stored()
        return call.promise
      })
      draw(VIEW_CODE)
      openCode()
      await press(ADD)
      expect(seen?.pending).toEqual({ kind: 'props', path: 'views/Player.view.json', fields: ['f-lives'] })
    })

    it('writes no pending for a script', async () => {
      const call = deferred()
      let seen = stored()
      add.mockImplementation(() => {
        seen = stored()
        return call.promise
      })
      draw(SCRIPT_CODE)
      openCode()
      await press(ADD)
      expect(seen?.pending).toBeUndefined()
    })
  })

  describe('a restored pending', () => {
    const pending = { kind: 'props', path: 'views/Player.view.json', fields: ['f-lives'] } as const
    const restore = { target: 'product', type: COLOR_TYPE, file: 'views/Player.tsx', pending } as const

    it('shows the names when the map holds each prop', () => {
      draw(
        { ...VIEW_CODE, 'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score', lives: 'f-lives' }) },
        {
          restore,
        },
      )
      expect(status()).toBe('Added to the prop map: lives.')
      expect(stored()?.pending).toBeUndefined()
      expect(stored()?.status).toBe('Added to the prop map: lives.')
    })

    it('moves the focus to the select File when the map holds each prop', () => {
      draw(
        { ...VIEW_CODE, 'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score', lives: 'f-lives' }) },
        { restore },
      )
      expect(document.activeElement).toBe(view.container.querySelector('[role="combobox"]'))
    })

    it('waits while the map has no prop for a field', () => {
      draw(VIEW_CODE, { restore })
      expect(status()).toBe('')
      expect(stored()?.pending).toEqual(pending)
      set({ ...VIEW_CODE, 'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score', lives: 'f-lives' }) })
      expect(status()).toBe('Added to the prop map: lives.')
    })
  })

  describe('a draft', () => {
    it('stops the press for a sidecar in views and sends nothing', async () => {
      draw(VIEW_CODE)
      openCode()
      typeInEditor()
      await press(ADD)
      expect(add).not.toHaveBeenCalled()
      expect(status()).toBe('Not added. Save each file first: a change of a view sidecar reloads the page.')
      expect(stored()?.pending).toBeUndefined()
    })

    it('does not stop the press for a sidecar in scripts', async () => {
      add.mockResolvedValue({ status: 'added', seq: 1, names: ['lives'] })
      draw(SCRIPT_CODE)
      openCode()
      typeInEditor()
      await press(ADD)
      expect(add).toHaveBeenCalledTimes(1)
    })
  })
})
