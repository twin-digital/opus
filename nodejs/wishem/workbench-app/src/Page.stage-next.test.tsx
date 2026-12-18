import { EditorView } from '@codemirror/view'
import { createCode, createPackages, createStore, storeInputs } from '@thrashplay/wishem-core'
import { constructInputs, CONSTRUCT_MANAGER_ID, createConstructList } from '@thrashplay/wishem-construct-manager'
import { createHub, type Hub } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Page, type PageProps } from './Page.js'
import { stubSecrets } from './test/fake-secrets.js'
import { comp } from './test/components.js'
import { collectAppViews } from './views.js'

const PLAYER_TYPE = 'ct_7a1e0000-0000-4000-8000-0000000000b2'
const NO_VIEWS: PageProps['productViews'] = { views: new Map(), problems: [], loadFailed: new Set() }

class FakeSocket {
  static instances: FakeSocket[] = []
  readonly handlers = new Map<string, ((event: { data?: unknown }) => void)[]>()
  readyState = 0
  readonly url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.instances.push(this)
    queueMicrotask(() => {
      this.readyState = 1
      this.emit('open')
    })
  }
  addEventListener = (type: string, handler: (event: { data?: unknown }) => void) => {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler])
  }
  send = () => undefined
  close = () => {
    this.readyState = 3
  }
  emit = (type: string, data?: string) => {
    this.handlers.get(type)?.forEach((handler) => {
      handler({ data })
    })
  }
}

const hubOf = (options: { counterView?: boolean; empty?: boolean } = {}): Hub => {
  const hub = createHub({
    subsystems: [
      createStore({ model: { definitions: [], entities: [] } }),
      createStore({
        id: 'product',
        model:
          options.empty ?
            { definitions: [], entities: [] }
          : {
              definitions: [
                { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
                { id: PLAYER_TYPE, label: 'Player', fields: [] },
              ],
              entities: [{ id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, PLAYER_TYPE)] }],
            },
      }),
      createCode({
        id: 'product-code',
        files: {
          'scripts/Move.ts': 'export default {}\n',
          'scripts/Move.script.json': JSON.stringify({ componentType: PLAYER_TYPE }),
          'scripts/Count.ts': 'export default {}\n',
          'scripts/Count.script.json': JSON.stringify({ componentType: COUNTER_TYPE }),
          ...(options.counterView && {
            'views/Counter.tsx': 'export default () => null\n',
            'views/Counter.view.json': JSON.stringify({ componentType: COUNTER_TYPE, props: {} }),
          }),
        },
      }),
      createConstructList(),
      createPackages({
        files: { 'workbench/package.json': null, 'product/package.json': null, 'pnpm-lock.yaml': null },
        install: { status: 'installed' },
        installed: { workbench: {}, product: {} },
      }),
    ],
  })
  hub.start()
  return hub
}

describe('Page, the stage buttons', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    stubSecrets({})
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    FakeSocket.instances = []
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    sessionStorage.clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

  /**
   * Draws the page with a stage that has a link and no React views.
   */
  const setup = async (options: { counterView?: boolean; empty?: boolean } = {}) => {
    const hub = hubOf(options)
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const input = hub.attach({ id: 'screen-input', kind: 'input' })
    const manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
    act(() => {
      root.render(
        <Page
          port={Object.assign(output, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
          input={input}
          views={collectAppViews()}
          productViews={NO_VIEWS}
          builtInTypes={new Set(collectAppViews().keys())}
        />,
      )
    })
    await act(async () => {
      await input.submit(constructInputs.start('play'))
      await manager.submit(
        constructInputs.report({
          construct: 'play',
          status: 'running',
          link: 'ws://127.0.0.1:4000/link',
          time: 'paused',
        }),
      )
    })
    await settle()
    act(() => {
      FakeSocket.instances[0].emit(
        'message',
        JSON.stringify({
          t: 'welcome',
          protocol: 2,
          status: 'running',
          seq: 0,
          state: { time: { now: 0, ticks: 0, running: false } },
        }),
      )
    })
    await settle()
    return { hub, input }
  }

  const stageButton = () => container.querySelector<HTMLButtonElement>('[data-stage-next]')
  const named = (name: string) =>
    Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((each) => each.textContent === name)
  const press = (button: Element | null | undefined) => {
    act(() => {
      ;(button as HTMLElement).click()
    })
  }
  const region = (label: string) => container.querySelector(`section[aria-label="Component type ${label}"]`)
  const tabNamed = (scope: ParentNode, name: string) =>
    Array.from(scope.querySelectorAll<HTMLElement>('[role="tab"]')).find((each) => each.textContent === name)
  const selectedIn = (scope: ParentNode) => scope.querySelector('[role="tab"][aria-selected="true"]')?.textContent
  const workbenchTabs = () =>
    Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Workbench"] [role="tab"]'))
  const editor = () => EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement) as EditorView
  const rowButton = (type: string) => container.querySelector<HTMLElement>(`[data-type-row="${type}"]`)
  const dirtyPlayer = () => {
    press(rowButton(PLAYER_TYPE))
    const player = region('Player') as HTMLElement
    press(tabNamed(player, 'Code'))
    act(() => {
      editor().dispatch({ changes: { from: 0, insert: 'x' } })
    })
  }

  it('shows the button for the first type with no selection', async () => {
    await setup()
    expect(stageButton()?.textContent).toBe('Go to New view of Counter')
  })

  it('opens the panel on the tab Code with the focus on New view', async () => {
    await setup()
    press(stageButton())
    const panel = region('Counter') as HTMLElement
    expect(panel).not.toBeNull()
    expect(selectedIn(panel)).toBe('Code')
    expect(document.activeElement).toBe(named('New view'))
    expect(document.activeElement).toBe(panel.querySelector('[data-new-view]'))
  })

  it('puts the focus on the tab Code for a type that has a view', async () => {
    await setup({ counterView: true })
    press(stageButton())
    const panel = region('Counter') as HTMLElement
    expect(selectedIn(panel)).toBe('Code')
    expect(named('New view')).toBeUndefined()
    expect(document.activeElement).toBe(tabNamed(panel, 'Code'))
  })

  it('selects the tab Code of the open panel of the same type and keeps the drafts', async () => {
    await setup()
    press(stageButton())
    act(() => {
      editor().dispatch({ changes: { from: 0, insert: 'x' } })
    })
    const panel = region('Counter') as HTMLElement
    press(tabNamed(panel, 'Wish'))
    expect(selectedIn(panel)).toBe('Wish')
    press(stageButton())
    expect(region('Counter')).toBe(panel)
    expect(selectedIn(panel)).toBe('Code')
    expect(editor().state.doc.toString().startsWith('x')).toBe(true)
    expect(document.activeElement).toBe(named('New view'))
  })

  it('asks before it leaves a different panel with text that is not saved, and Cancel keeps that panel', async () => {
    await setup()
    dirtyPlayer()
    press(stageButton())
    expect(container.querySelector('[data-leave-check]')?.textContent).toContain('Leave with text that is not saved?')
    expect(region('Counter')).toBeNull()
    press(named('Cancel'))
    expect(region('Player')).not.toBeNull()
    expect(editor().state.doc.toString().startsWith('x')).toBe(true)
    press(stageButton())
    press(named('Leave'))
    expect(region('Player')).toBeNull()
    const panel = region('Counter') as HTMLElement
    expect(selectedIn(panel)).toBe('Code')
    expect(document.activeElement).toBe(named('New view'))
  })

  it('moves the focus back to the stage button after Back to the product panel', async () => {
    await setup()
    press(stageButton())
    press(
      Array.from(container.querySelectorAll('button')).find((each) =>
        each.textContent.includes('Back to the product panel'),
      ),
    )
    expect(region('Counter')).toBeNull()
    expect(document.activeElement).toBe(stageButton())
    expect(document.activeElement?.textContent).toBe('Go to New view of Counter')
  })

  it('selects the tab Game when the tab Packages is selected', async () => {
    await setup()
    press(workbenchTabs().find((tab) => tab.textContent === 'Packages'))
    expect(workbenchTabs().find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent).toBe('Packages')
    press(stageButton())
    expect(workbenchTabs().find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent).toBe('Game')
    expect(region('Counter')).not.toBeNull()
  })

  it('names the type of the selected entity', async () => {
    await setup()
    press(container.querySelector('nav li button'))
    expect(stageButton()?.textContent).toBe('Go to New view of Player')
  })

  describe('Go to New component type', () => {
    const labelBox = () => container.querySelector<HTMLInputElement>('section[aria-label="Component types"] form input')
    const modelTrigger = () =>
      (Array.from(container.querySelectorAll('label')).find((item) => item.textContent === 'Model') as HTMLLabelElement)
        .control as HTMLElement
    const click = (target: Element) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    const choose = (name: string) => {
      click(modelTrigger())
      click(
        Array.from(document.querySelectorAll('[role="option"]')).find((item) => item.textContent === name) as Element,
      )
    }

    it('opens the form of New component type with the focus in Label', async () => {
      await setup({ empty: true })
      expect(stageButton()?.textContent).toBe('Go to New component type')
      press(stageButton())
      expect(labelBox()).not.toBeNull()
      expect(document.activeElement).toBe(labelBox())
    })

    it('sets the select Model at Workbench (tools) to Game', async () => {
      await setup({ empty: true })
      choose('Workbench (tools)')
      expect(modelTrigger().textContent).toBe('Workbench (tools)')
      press(stageButton())
      expect(modelTrigger().textContent).toBe('Game')
      expect(document.activeElement).toBe(labelBox())
    })

    it('keeps the form of New component type closed after the select Model goes to Workbench (tools) and back to Game', async () => {
      await setup({ empty: true })
      press(stageButton())
      expect(labelBox()).not.toBeNull()
      choose('Workbench (tools)')
      choose('Game')
      expect(modelTrigger().textContent).toBe('Game')
      expect(labelBox()).toBeNull()
    })

    it('shows the check first for an open panel with text that is not saved', async () => {
      const { hub } = await setup()
      dirtyPlayer()
      const other = hub.attach({ id: 'other', kind: 'input' })
      await act(async () => {
        await other.submit(storeInputs('product').removeEntity(SAMPLE_ENTITY))
        await other.submit(storeInputs('product').removeComponentType({ componentType: COUNTER_TYPE }))
        await other.submit(storeInputs('product').removeComponentType({ componentType: PLAYER_TYPE }))
      })
      await settle()
      const open = () => container.querySelector('section[aria-label^="Component type "]')
      expect(open()).not.toBeNull()
      expect(stageButton()?.textContent).toBe('Go to New component type')
      press(stageButton())
      expect(container.querySelector('[data-leave-check]')?.textContent).toContain('Leave with text that is not saved?')
      expect(labelBox()).toBeNull()
      press(named('Leave'))
      expect(open()).toBeNull()
      expect(document.activeElement).toBe(labelBox())
    })

    it('shows Go to New view of Player after Create with Player', async () => {
      await setup({ empty: true })
      press(stageButton())
      const box = labelBox() as HTMLInputElement
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(box, 'Player')
        box.dispatchEvent(new Event('input', { bubbles: true }))
      })
      press(named('Create'))
      await settle()
      await settle()
      press(Array.from(container.querySelectorAll('button')).find((each) => each.textContent.includes('Back')))
      expect(stageButton()?.textContent).toBe('Go to New view of Player')
    })
  })
})
