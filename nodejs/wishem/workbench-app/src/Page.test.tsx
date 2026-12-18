import { readFileSync } from 'node:fs'
import { EditorView } from '@codemirror/view'
import { resolve } from 'node:path'
import { createChangeList } from '@thrashplay/wishem-agent/changes/change-list'
import { AGENT_ID, agentInputs, createWishList, type AgentPart } from '@thrashplay/wishem-agent/wishes'
import {
  attachProblemList,
  createCode,
  createPackages,
  createProblems,
  createModelLoad,
  createStore,
  PRODUCT_LOADER_ID,
  storeInputs,
  type Model,
} from '@thrashplay/wishem-core'
import { constructInputs, createConstructList, CONSTRUCT_MANAGER_ID } from '@thrashplay/wishem-construct-manager'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { InputPort, PortReader, ViewProps, ViewTable, ViewTools } from '@thrashplay/wishem-renderer-react'
import { COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act, use, useEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { START_VIEW, type ProblemScope, type ProblemView } from './components/problem-view.js'
import { LAYOUT_KEY } from './layout-store.js'
import { Page, type PageProps } from './Page.js'
import { PagePartsContext } from './tools/page-parts.js'
import { SEEN_TOOLS_KEY } from './seen-tools.js'
import { createViewFailures } from './view-failures.js'
import { guardViews } from './view-guard.js'
import { useRender } from './test/render.js'
import { pressElement } from './test/press.js'
import { collectAppViews } from './views.js'
import { cid, comp } from './test/components.js'
import { fakeTasks, SET_TASKS } from './test/fake-tasks.js'
import { stubSecrets } from './test/fake-secrets.js'
import { flush, typeInto } from './test/secrets-dom.js'
import { colorFault, fakeStagePort, updatePart } from './test/stage.js'
import { imagePage, stubStorage } from './test/image-drive.js'
import {
  assets,
  FLIP,
  HERO,
  HERO_HASH,
  imageParts,
  imagePort,
  productModel,
  SHIP,
  stageId,
  workbenchModel,
} from './test/image-page.js'

const seen = vi.hoisted(() => ({
  panel: [] as unknown[],
  product: [] as unknown[],
  type: [] as unknown[],
  run: [] as unknown[],
}))

vi.mock('./components/ProblemsPanel.js', async (original) => {
  const actual = await original<typeof import('./components/ProblemsPanel.js')>()
  return {
    ...actual,
    ProblemsPanel: (props: Parameters<typeof actual.ProblemsPanel>[0]) => {
      seen.panel.push(props)
      return actual.ProblemsPanel(props)
    },
  }
})
vi.mock('./tools/ProductTool.js', async (original) => {
  const actual = await original<typeof import('./tools/ProductTool.js')>()
  return {
    ...actual,
    ProductTool: (props: Parameters<typeof actual.ProductTool>[0]) => {
      seen.product.push(props)
      return actual.ProductTool(props)
    },
  }
})
vi.mock('./tools/RunTool.js', async (original) => {
  const actual = await original<typeof import('./tools/RunTool.js')>()
  return {
    ...actual,
    RunTool: (props: Parameters<typeof actual.RunTool>[0]) => {
      seen.run.push(props)
      return actual.RunTool(props)
    },
  }
})
vi.mock('./tools/ComponentTypeTool.js', async (original) => {
  const actual = await original<typeof import('./tools/ComponentTypeTool.js')>()
  return {
    ...actual,
    ComponentTypeTool: (props: Parameters<typeof actual.ComponentTypeTool>[0]) => {
      seen.type.push(props)
      return actual.ComponentTypeTool(props)
    },
  }
})

const modelFolder = resolve(import.meta.dirname, '../../workbench/model')
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(modelFolder, path), 'utf8'))
const state = readJson('state.json') as { entities: unknown[] }
const definition = readJson('definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json')

const typeId = (definition as { id: string }).id
const stateIds = (state.entities as { id: string }[]).map((entity) => entity.id)
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-000000000001'
const ASK = {
  name: 'noise',
  range: '^1.0.0',
  side: 'product',
  version: '1.0.0',
  size: 120,
  dependencies: 0,
  installScript: false,
} as const
const views = collectAppViews()
const appBar = views.get(typeId)

/**
 * A started hub whose store holds the base model of the workbench.
 */
const baseHub = (): Hub => {
  const hub = createHub({
    subsystems: [createStore({ model: { definitions: [definition], entities: state.entities } })],
  })
  hub.start()
  return hub
}

const basePort = (): Port => baseHub().attach({ id: 'screen', kind: 'output' })

const noViews: PageProps['productViews'] = { views: new Map(), problems: [], loadFailed: new Set() }

describe('Page', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    stubSecrets({ 'fake-image': 'fake-key-5f2c' })
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    act(() => {
      root.unmount()
    })
    container.remove()
    sessionStorage.clear()
  })

  const draw = (
    props: Omit<PageProps, 'productViews' | 'port' | 'builtInTypes'> & {
      port: PortReader | undefined
      productViews?: PageProps['productViews']
    },
  ) => {
    const port = props.port && Object.assign(props.port, { bytesUrl: (hash: string) => `/bytes/${hash}` })
    act(() => {
      root.render(
        <Page productViews={noViews} builtInTypes={new Set(collectAppViews().keys())} {...props} port={port} />,
      )
    })
  }

  it('shows the zero state in a main element and no app bar when there is no port', () => {
    draw({ port: undefined, input: undefined, views })
    expect(container.querySelector('main')?.textContent).toContain('Workbench')
    expect(container.querySelector('main')?.textContent).toContain('Nothing to show yet.')
    expect(container.querySelector('header')).toBeNull()
  })

  it('shows the app bar before the zero state, outside the main element', () => {
    draw({ port: basePort(), input: undefined, views })
    const header = container.querySelector('header')
    const main = container.querySelector('main')
    expect(header?.textContent).toBe('Wishem.Reset title')
    expect(container.querySelectorAll('header')).toHaveLength(1)
    expect(main?.querySelector('header')).toBeNull()
    expect(main?.contains(header)).toBe(false)
    expect(header?.compareDocumentPosition(main as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('draws the app bar in a bounded line that contains its fixed elements, and no group Workbench views', () => {
    draw({ port: basePort(), input: undefined, views })
    const line = container.querySelector('header')?.closest<HTMLElement>('.empty\\:hidden')
    expect(line?.className).toBe('max-h-[30vh] overflow-auto [translate:0] empty:hidden')
    expect(container.querySelector('[aria-label="Workbench views"]')).toBeNull()
    expect(container.querySelector('main')?.className).toContain('min-h-48')
  })

  it('gives the input port to the views, and the input has the source of that port', async () => {
    const hub = baseHub()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const input = hub.attach({ id: 'screen-input', kind: 'input' })
    const captured: { tools?: ViewTools<{ title: string }> } = {}
    const Capture = (props: ViewProps) => {
      captured.tools = props.wishem
      return null
    }
    const table: ViewTable = new Map([[typeId, { ...(appBar as NonNullable<typeof appBar>), view: Capture }]])
    draw({ port: output, input, views: table })
    const result = await captured.tools?.setField('title', 'Renamed')
    expect(result).toMatchObject({ ok: true })
    const record = hub.record()
    expect(record).toHaveLength(1)
    expect(record[0]?.source).toBe('screen-input')
  })

  it('gives no tools that can send when there is no input port', async () => {
    const hub = baseHub()
    const captured: { tools?: ViewTools<{ title: string }> } = {}
    const Capture = (props: ViewProps) => {
      captured.tools = props.wishem
      return null
    }
    const table: ViewTable = new Map([[typeId, { ...(appBar as NonNullable<typeof appBar>), view: Capture }]])
    draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views: table })
    const result = await captured.tools?.setField('title', 'Renamed')
    expect(result).toMatchObject({ ok: false, reason: 'not-permitted' })
    expect(hub.record()).toHaveLength(0)
  })

  describe('with the part update', () => {
    const workbenchFault = {
      script: 'AppBar',
      event: 'changed',
      entity: 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2',
      component: 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05',
      message: 'boom',
      seq: 3,
    }
    const model = { definitions: [definition], entities: state.entities }

    it('shows the callout between the views and the main element', () => {
      draw({ port: fakeStagePort({ store: model, update: updatePart(workbenchFault) }), input: undefined, views })
      const alert = container.querySelector('[role="alert"]')
      expect(alert?.textContent).toContain(
        'The script AppBar failed at the event changed: boom. Correct the script, then press Resume.',
      )
      expect(alert?.textContent).toContain('AppBar C_5D1F8A3E')
      const main = container.querySelector('main') as Node
      expect(alert?.compareDocumentPosition(main)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(container.querySelector('header')?.compareDocumentPosition(alert as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })

    it('sends update/resume through the input port', async () => {
      const submit = vi.fn(() => Promise.resolve({ ok: true, seq: 4 } as never))
      draw({ port: fakeStagePort({ store: model, update: updatePart(workbenchFault) }), input: { submit }, views })
      await act(async () => {
        Array.from(container.querySelectorAll('button'))
          .find((b) => b.textContent === 'Resume')
          ?.click()
        await Promise.resolve()
      })
      expect(submit).toHaveBeenCalledExactlyOnceWith({ type: 'update/resume' })
    })

    it('shows no callout with no fault', () => {
      draw({ port: fakeStagePort({ store: model, update: updatePart(null) }), input: undefined, views })
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })
  })

  describe('with the part product', () => {
    const productModel = {
      definitions: [
        { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
      ],
      entities: [
        { id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })] },
      ],
    }
    const productHub = (): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({ id: 'product', model: productModel }),
        ],
      })
      hub.start()
      return hub
    }

    it('shows the product panel in the main element and no zero state', () => {
      const hub = productHub()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const main = container.querySelector('main')
      expect(main?.querySelector('nav[aria-label="Entities"]')).not.toBeNull()
      expect(container.textContent).not.toContain('Nothing to show yet.')
      expect(container.querySelector('header')?.textContent).toBe('Wishem.Reset title')
    })

    it('shows the select Model at Game above the one entity of the product', () => {
      const hub = productHub()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const label = Array.from(container.querySelectorAll('main label')).find((item) => item.textContent === 'Model')
      expect((label as HTMLLabelElement | undefined)?.control?.textContent).toBe('Game')
      expect(container.querySelectorAll('main nav li button')).toHaveLength(1)
    })

    describe('a product model that is not correct', () => {
      const heldHub = (loaded: boolean): Hub => {
        const hub = createHub({
          subsystems: [
            createStore({ model: { definitions: [definition], entities: state.entities } }),
            createStore({ id: 'product', model: productModel }),
            createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded }),
            createWishList(),
            createProblems(),
          ],
        })
        hub.start()
        return hub
      }
      const showProblems = () =>
        Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(
          (button) => button.textContent === 'Show problems',
        )
      const dockTab = () =>
        Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Dock"] [role="tab"]')).find(
          (tab) => tab.textContent.startsWith('Problems'),
        )
      const store = (record: Record<string, unknown>) => {
        localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, dockFolded: false, ...record }))
      }

      beforeEach(() => {
        const items = new Map<string, string>()
        vi.stubGlobal('localStorage', {
          getItem: (key: string) => items.get(key) ?? null,
          setItem: (key: string, value: string) => {
            items.set(key, value)
          },
        })
      })

      it('shows the message and no entity list while the product is not loaded', () => {
        draw({ port: heldHub(false).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
        expect(container.querySelector('main section[aria-label="Product model"]')).not.toBeNull()
        expect(container.querySelector('main nav[aria-label="Entities"]')).toBeNull()
      })

      it('selects the tab Problems and moves the focus to it with Show problems', () => {
        draw({ port: heldHub(false).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
        expect(dockTab()?.getAttribute('aria-selected')).toBe('false')
        pressElement(showProblems() as HTMLButtonElement)
        expect(dockTab()?.getAttribute('aria-selected')).toBe('true')
        expect(document.activeElement).toBe(dockTab())
      })

      it('unfolds a folded dock with Show problems', () => {
        store({ dockFolded: true })
        draw({ port: heldHub(false).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
        expect(container.querySelector('[data-folded]')).not.toBeNull()
        pressElement(showProblems() as HTMLButtonElement)
        expect(container.querySelector('[data-folded]')).toBeNull()
        expect(dockTab()?.getAttribute('aria-selected')).toBe('true')
        expect(document.activeElement).toBe(dockTab())
      })

      it('moves the focus to the entity list when the model loads while the focus is on the button', async () => {
        const hub = heldHub(false)
        draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
        act(() => {
          showProblems()?.focus()
        })
        expect(document.activeElement).toBe(showProblems())
        await act(async () => {
          await hub
            .attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
            .submit(storeInputs('product').replaceModel({ definitions: [], entities: [], assets: [] }))
        })
        expect(container.querySelector('main section[aria-label="Product model"]')).toBeNull()
        expect(document.activeElement).toBe(container.querySelector('main nav[aria-label="Entities"]'))
      })

      it('moves the focus nowhere when the model loads while the focus is elsewhere', async () => {
        const hub = heldHub(false)
        draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
        const before = document.activeElement
        await act(async () => {
          await hub
            .attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
            .submit(storeInputs('product').replaceModel({ definitions: [], entities: [], assets: [] }))
        })
        expect(document.activeElement).toBe(before)
      })
    })

    it('shows the zero state and no panel with no part product', () => {
      draw({ port: basePort(), input: undefined, views })
      expect(container.querySelector('nav')).toBeNull()
      expect(container.querySelector('[role="combobox"]')).toBeNull()
      expect(container.textContent).toContain('Nothing to show yet.')
    })

    it('sends a commit as one product/set-field with the source of the input port', async () => {
      const hub = productHub()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      draw({ port: output, input, views })
      act(() => {
        container.querySelector<HTMLButtonElement>('nav li button')?.click()
      })
      const field = container.querySelector<HTMLInputElement>('input[type="text"]')
      act(() => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(field, '4')
        field?.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await act(async () => {
        field?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        await new Promise((done) => setTimeout(done, 0))
      })
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]?.source).toBe('screen-input')
      expect(record[0]?.type).toBe(
        storeInputs('product').setField({
          component: cid(SAMPLE_ENTITY, COUNTER_TYPE),
          field: COUNT_FIELD,
          value: 4,
        }).type,
      )
    })
  })

  describe('with the part agent', () => {
    const agentHub = (withProduct = true): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          ...(withProduct ?
            [
              createStore({
                id: 'product',
                model: {
                  definitions: [
                    {
                      id: COUNTER_TYPE,
                      label: 'Counter',
                      fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }],
                    },
                  ],
                  entities: [
                    {
                      id: SAMPLE_ENTITY,
                      enabled: true,
                      components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })],
                    },
                  ],
                },
              }),
            ]
          : []),
          createWishList(),
        ],
      })
      hub.start()
      return hub
    }
    const dock = () => container.querySelector('aside[aria-label="Wishes"]')

    it('shows the region Wishes after the main element, outside it', () => {
      const hub = agentHub()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const main = container.querySelector('main') as Node
      expect(dock()).not.toBeNull()
      expect(main.contains(dock())).toBe(false)
      expect(main.compareDocumentPosition(dock() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(container.querySelector('header')?.compareDocumentPosition(main)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows the region Wishes for a workbench with no product', () => {
      const hub = agentHub(false)
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      expect(dock()).not.toBeNull()
    })

    it('shows no region Wishes with no part agent', () => {
      draw({ port: basePort(), input: undefined, views })
      expect(dock()).toBeNull()
    })

    it('shows no region Wishes with no port', () => {
      draw({ port: undefined, input: undefined, views })
      expect(dock()).toBeNull()
    })

    it('sends the selected entity of the product panel with a wish', async () => {
      const hub = agentHub()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      draw({ port: output, input, views })
      act(() => {
        container.querySelector<HTMLButtonElement>('nav li button')?.click()
      })
      const area = () => dock()?.querySelector('textarea') as HTMLTextAreaElement
      const wish = async (text: string) => {
        act(() => {
          Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set?.call(area(), text)
          area().dispatchEvent(new Event('input', { bubbles: true }))
        })
        await act(async () => {
          area().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
          await new Promise((done) => setTimeout(done, 0))
        })
      }
      await wish('first wish')
      const first = hub.record().find((entry) => entry.type === 'agent/wish')
      expect((first?.payload as { selection: string[] }).selection).toEqual([`product:${SAMPLE_ENTITY}`])
    })
  })

  describe('with problems of the product views', () => {
    const loaderRow = {
      severity: 'error' as const,
      source: 'view' as const,
      file: 'Count.tsx',
      message: 'The view file cannot be loaded: boom',
    }
    const hubWithProblems = (): Hub => {
      const hub = createHub({
        subsystems: [createStore({ model: { definitions: [definition], entities: state.entities } }), createProblems()],
      })
      hub.start()
      return hub
    }
    const tab = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Dock"] [role="tab"]'))[0]

    it('shows the row of the loader in the panel and the count in the tab', () => {
      draw({
        port: hubWithProblems().attach({ id: 'screen', kind: 'output' }),
        input: undefined,
        views,
        productViews: { ...noViews, problems: [loaderRow] },
      })
      expect(tab().textContent).toBe('Problems1 error0 warnings')
      expect(container.querySelector('tbody')?.textContent).toContain('The view file cannot be loaded: boom')
    })

    it('shows the row of a failure of the list, and drops it when the failure leaves', async () => {
      const failures = createViewFailures()
      draw({
        port: hubWithProblems().attach({ id: 'screen', kind: 'output' }),
        input: undefined,
        views,
        viewFailures: failures,
      })
      expect(tab().textContent).toBe('Problems0 errors0 warnings')
      const owner = {}
      await act(async () => {
        failures.add(owner, { file: 'Count.tsx', componentType: typeId, message: 'Cannot read properties' })
        await Promise.resolve()
      })
      expect(tab().textContent).toBe('Problems1 error0 warnings')
      expect(container.querySelector('tbody')?.textContent).toContain('Cannot read properties')
      await act(async () => {
        failures.remove(owner)
        await Promise.resolve()
      })
      expect(tab().textContent).toBe('Problems0 errors0 warnings')
      expect(container.textContent).not.toContain('Cannot read properties')
    })
  })

  describe('with the part changes', () => {
    const changesHub = (withPart: boolean): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          ...(withPart ? [createChangeList()] : []),
        ],
      })
      hub.start()
      return hub
    }
    const bar = () => container.querySelector('section[aria-label="Changes"]')

    it('shows the section Changes between the app bar and the main element', () => {
      draw({ port: changesHub(true).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const main = container.querySelector('main') as Node
      expect(bar()).not.toBeNull()
      expect(main.contains(bar())).toBe(false)
      expect(container.querySelector('header')?.compareDocumentPosition(bar() as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(bar()?.compareDocumentPosition(main)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows no section Changes with no part changes', () => {
      draw({ port: changesHub(false).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      expect(bar()).toBeNull()
    })

    it('shows no section Changes with no port', () => {
      draw({ port: undefined, input: undefined, views })
      expect(bar()).toBeNull()
    })
  })

  describe('the dock', () => {
    const dockHub = (parts: { agent: boolean; problems: boolean }): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          ...(parts.agent ? [createWishList()] : []),
          ...(parts.problems ? [createProblems()] : []),
        ],
      })
      hub.start()
      return hub
    }
    const drawDock = (hub: Hub) => {
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
    }
    const tabs = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Dock"] [role="tab"]'))
    const selected = () => tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true')
    const panel = (name: string) =>
      container.querySelector<HTMLElement>(
        `[role="tabpanel"][aria-labelledby="${tabs().find((tab) => tab.textContent.startsWith(name))?.id ?? ''}"]`,
      )

    it('shows only the tab Problems with only the part problems, and selects it', () => {
      drawDock(dockHub({ agent: false, problems: true }))
      expect(tabs().map((tab) => tab.textContent)).toEqual(['Problems0 errors0 warnings'])
      expect(selected()).toHaveLength(1)
      expect(panel('Problems')?.hidden).toBe(false)
      expect(container.textContent).toContain('No problems.')
    })

    it('shows only the tab Wishes with only the part agent', () => {
      drawDock(dockHub({ agent: true, problems: false }))
      expect(tabs().map((tab) => tab.textContent)).toEqual(['Wishes'])
      expect(container.querySelector('aside[aria-label="Wishes"]')).not.toBeNull()
    })

    it('shows no dock with neither part', () => {
      drawDock(dockHub({ agent: false, problems: false }))
      expect(container.querySelector('[role="tablist"][aria-label="Dock"]')).toBeNull()
    })

    it('shows both tabs with both parts, selects Wishes first, and keeps the draft', () => {
      drawDock(dockHub({ agent: true, problems: true }))
      expect(tabs().map((tab) => tab.textContent)).toEqual(['Wishes', 'Problems0 errors0 warnings'])
      expect(selected()[0].textContent).toBe('Wishes')
      const area = container.querySelector('aside[aria-label="Wishes"] textarea') as HTMLTextAreaElement
      act(() => {
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'my draft')
        area.dispatchEvent(new Event('input', { bubbles: true }))
      })
      act(() => {
        tabs()[1].click()
      })
      expect(selected()[0].textContent).toContain('Problems')
      expect(panel('Wishes')?.hidden).toBe(true)
      act(() => {
        tabs()[0].click()
      })
      expect(selected()[0].textContent).toBe('Wishes')
      expect((container.querySelector('aside[aria-label="Wishes"] textarea') as HTMLTextAreaElement).value).toBe(
        'my draft',
      )
    })

    it('shows the counts in the name of the tab while the tab is not selected, and follows the part', async () => {
      const hub = dockHub({ agent: true, problems: true })
      const list = attachProblemList(hub)
      drawDock(hub)
      await act(async () => {
        await list.set('model', [
          { severity: 'error', source: 'model', message: 'one' },
          { severity: 'warning', source: 'model', message: 'two' },
          { severity: 'warning', source: 'model', message: 'three' },
          { severity: 'message', source: 'model', message: 'four' },
        ])
      })
      expect(selected()[0].textContent).toBe('Wishes')
      expect(tabs()[1].textContent).toBe('Problems1 error2 warnings')
      act(() => {
        tabs()[1].click()
      })
      expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
      await act(async () => {
        await list.set('model', [])
      })
      expect(tabs()[1].textContent).toBe('Problems0 errors0 warnings')
      expect(container.textContent).toContain('No problems.')
      list.close()
    })
  })

  describe('the fold and the height of the dock', () => {
    const bothHub = (): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createWishList(),
          createProblems(),
        ],
      })
      hub.start()
      return hub
    }
    const drawBoth = () => {
      draw({ port: bothHub().attach({ id: 'screen', kind: 'output' }), input: undefined, views })
    }
    const stored = () => JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as Record<string, unknown>
    const store = (record: Record<string, unknown>) => {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, dockFolded: false, ...record }))
    }
    const foldButton = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
        /^(Fold|Open) dock$/.test(button.textContent),
      )
    const handle = () => container.querySelector<HTMLElement>('[role="separator"][aria-label="Dock height"]')
    const dockFrame = () =>
      container.querySelector('[role="tablist"][aria-label="Dock"]')?.closest<HTMLElement>('.border-t')
    const tab = (name: string) =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find((item) =>
        item.textContent.startsWith(name),
      )
    const press = (element: Element | null | undefined, key: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
    }

    beforeEach(() => {
      const items = new Map<string, string>()
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
          items.set(key, value)
        },
      })
    })

    it('shows a waiting question on the tab Wishes of a folded dock and in the title, and clears both after the answer', async () => {
      store({ dockFolded: true })
      const hub = bothHub()
      const input = hub.attach({ id: 'page-input', kind: 'input' })
      const asker = hub.attach({ id: WISH, kind: 'input' })
      document.title = 'Wishem workbench'
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      expect(tab('Wishes')?.textContent).not.toContain('Question waits')
      await act(async () => {
        await input.submit(agentInputs.wish({ wish: WISH, text: 'add noise' }))
        await asker.submit(agentInputs.ask({ wish: WISH, ...ASK }))
      })
      expect(foldButton()?.textContent).toBe('Open dock')
      expect(tab('Wishes')?.textContent).toContain('Question waits')
      expect(document.title).toBe('Question waits - Wishem workbench')
      await act(async () => {
        const seq = (hub.read()[AGENT_ID] as AgentPart).wishes[0]?.requests?.[0]?.seq ?? 0
        await input.submit(agentInputs.approve({ wish: WISH, seq, answer: 'deny' }))
      })
      expect(tab('Wishes')?.textContent).not.toContain('Question waits')
      expect(document.title).toBe('Wishem workbench')
    })

    it('writes dockFolded true when Fold dock is pressed', () => {
      drawBoth()
      act(() => {
        foldButton()?.click()
      })
      expect(foldButton()?.textContent).toBe('Open dock')
      expect(stored().dockFolded).toBe(true)
    })

    it('opens a folded dock with a click on a tab, and selects the tab', () => {
      store({ dockFolded: true })
      drawBoth()
      expect(foldButton()?.textContent).toBe('Open dock')
      act(() => {
        tab('Problems')?.click()
      })
      expect(foldButton()?.textContent).toBe('Fold dock')
      expect(tab('Problems')?.getAttribute('aria-selected')).toBe('true')
      expect(stored().dockFolded).toBe(false)
    })

    it('keeps the text of the prompt box after a fold and an open', () => {
      drawBoth()
      const area = container.querySelector('aside[aria-label="Wishes"] textarea') as HTMLTextAreaElement
      act(() => {
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'abc')
        area.dispatchEvent(new Event('input', { bubbles: true }))
      })
      act(() => {
        foldButton()?.click()
      })
      act(() => {
        foldButton()?.click()
      })
      const after = container.querySelector('aside[aria-label="Wishes"] textarea') as HTMLTextAreaElement
      expect(after).toBe(area)
      expect(after.value).toBe('abc')
    })

    it('draws a folded dock at the first draw when dockFolded is stored', () => {
      store({ dockFolded: true })
      drawBoth()
      expect(foldButton()?.getAttribute('aria-expanded')).toBe('false')
    })

    it('draws the handle Dock height above an open dock and no handle for a folded dock', () => {
      drawBoth()
      expect(handle()).not.toBeNull()
      expect(handle()?.compareDocumentPosition(dockFrame() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      act(() => {
        foldButton()?.click()
      })
      expect(handle()).toBeNull()
    })

    it('sets dockHeight to the current height plus 16 with ArrowUp, in the range', () => {
      store({ dockHeight: 300 })
      drawBoth()
      expect(handle()?.getAttribute('aria-valuenow')).toBe('300')
      press(handle(), 'ArrowUp')
      expect(handle()?.getAttribute('aria-valuenow')).toBe('316')
      expect(stored().dockHeight).toBe(316)
      expect(dockFrame()?.style.height).toBe('316px')
    })

    it('starts from the measured height when no dockHeight is set', () => {
      const rect = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockReturnValue({ height: 300, width: 0 } as DOMRect)
      try {
        drawBoth()
        expect(handle()?.getAttribute('aria-valuenow')).toBe('300')
        expect(dockFrame()?.style.height).toBe('')
        press(handle(), 'ArrowUp')
        expect(stored().dockHeight).toBe(316)
      } finally {
        rect.mockRestore()
      }
    })

    it('removes dockHeight with a double click on the handle', () => {
      store({ dockHeight: 200 })
      drawBoth()
      act(() => {
        handle()?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect('dockHeight' in stored()).toBe(false)
      expect(dockFrame()?.style.height).toBe('')
    })

    it('gives the clamped height for a stored dockHeight above the range of the window', () => {
      store({ dockHeight: 5000 })
      drawBoth()
      const max = Math.floor(0.7 * window.innerHeight)
      expect(handle()?.getAttribute('aria-valuenow')).toBe(String(max))
      expect(handle()?.getAttribute('aria-valuemax')).toBe(String(max))
      expect(dockFrame()?.style.height).toBe(`${String(max)}px`)
    })

    it('keeps a set height in the range of a smaller window', () => {
      store({ dockHeight: 500 })
      drawBoth()
      expect(dockFrame()?.style.height).toBe('500px')
      const before = window.innerHeight
      try {
        act(() => {
          window.innerHeight = 400
          window.dispatchEvent(new Event('resize'))
        })
        expect(dockFrame()?.style.height).toBe('280px')
      } finally {
        window.innerHeight = before
      }
    })
  })

  describe('with a failed task of the workbench', () => {
    const failed = { status: 'failed', script: 'Trim', error: 'The write enters a cycle.' }
    const message = 'The task of the workbench script Trim failed: The write enters a cycle.'

    it('shows the row in the panel and the count in the tab, and drops both at the next result', async () => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createProblems(),
          fakeTasks(),
        ],
      })
      hub.start()
      const tester = hub.attach({ id: 'tester', kind: 'input' })
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const tab = () =>
        Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Dock"] [role="tab"]'))[0]
      expect(tab().textContent).toBe('Problems0 errors0 warnings')
      await act(async () => {
        await tester.submit({ type: SET_TASKS, payload: { c_trim: failed } })
      })
      expect(tab().textContent).toBe('Problems1 error0 warnings')
      expect(container.querySelector('tbody')?.textContent).toContain(message)
      await act(async () => {
        await tester.submit({ type: SET_TASKS, payload: { c_trim: { ...failed, status: 'idle', error: null } } })
      })
      expect(tab().textContent).toBe('Problems0 errors0 warnings')
      expect(container.textContent).not.toContain(message)
    })
  })

  describe('with the component type panel', () => {
    const workbenchLabel = (definition as { label: string }).label
    const typeHub = (): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({
            id: 'product',
            model: {
              definitions: [
                { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
              ],
              entities: [
                {
                  id: SAMPLE_ENTITY,
                  enabled: true,
                  components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })],
                },
              ],
            },
          }),
          createWishList(),
        ],
      })
      hub.start()
      return hub
    }
    const setup = () => {
      const hub = typeHub()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      draw({ port: output, input, views })
      return { hub, input }
    }
    const selectFirst = () => {
      act(() => {
        container.querySelector<HTMLButtonElement>('nav li button')?.click()
      })
    }
    const typeButton = (name: string) =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('legend button')).find((b) => b.textContent === name)
    const press = (button: Element | undefined) => {
      act(() => {
        ;(button as HTMLElement).click()
      })
    }
    const panel = (label: string) => container.querySelector(`section[aria-label="Component type ${label}"]`)
    const productWrapper = () => container.querySelector('nav')?.closest('[hidden], main > div, main')

    it('opens the panel in place of the product panel and moves the focus to its heading', () => {
      setup()
      selectFirst()
      press(typeButton('Counter'))
      expect(panel('Counter')).not.toBeNull()
      expect(document.activeElement).toBe(panel('Counter')?.querySelector('h2'))
      expect(container.querySelector('nav')?.closest('[hidden]')).not.toBeNull()
    })

    it('closes the panel with the selection kept and the focus on the button of the type', () => {
      setup()
      selectFirst()
      press(typeButton('Counter'))
      press(Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Back')))
      expect(panel('Counter')).toBeNull()
      expect(container.querySelector('nav')?.closest('[hidden]')).toBeNull()
      expect(container.querySelector('nav li button')?.getAttribute('aria-current')).toBe('true')
      expect(document.activeElement).toBe(typeButton('Counter'))
      expect(productWrapper()).not.toBeNull()
    })

    it('puts the focus on the list when the button of the type is gone', async () => {
      const { hub } = setup()
      selectFirst()
      press(typeButton('Counter'))
      await act(async () => {
        await hub.attach({ id: 'other', kind: 'input' }).submit(storeInputs('product').removeEntity(SAMPLE_ENTITY))
      })
      expect(typeButton('Counter')).toBeUndefined()
      press(Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Back')))
      expect(document.activeElement).toBe(container.querySelector('nav'))
    })

    describe('after New component type', () => {
      const newButton = () => container.querySelector<HTMLButtonElement>('[data-new-type]')
      const back = () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Back'))
      const makeType = async (label: string) => {
        press(newButton() ?? undefined)
        const input = container.querySelector<HTMLInputElement>(
          'section[aria-label="Component types"] input',
        ) as HTMLInputElement
        act(() => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, label)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        })
        press(Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Create'))
        await act(async () => {
          await new Promise((done) => setTimeout(done, 0))
        })
      }

      it('opens the panel of the new type and puts the focus on New component type after Back', async () => {
        setup()
        await makeType('Player')
        expect(panel('Player')).not.toBeNull()
        press(back())
        expect(panel('Player')).toBeNull()
        expect(document.activeElement).toBe(newButton())
      })

      it('puts the focus on the type button, not New component type, after a type of a component', () => {
        setup()
        selectFirst()
        press(typeButton('Counter'))
        press(back())
        expect(document.activeElement).toBe(typeButton('Counter'))
        expect(document.activeElement).not.toBe(newButton())
      })

      it('puts the focus on New component type after a new type that follows a type of a component', async () => {
        setup()
        selectFirst()
        press(typeButton('Counter'))
        press(back())
        await makeType('Player')
        press(back())
        expect(document.activeElement).toBe(newButton())
      })
    })

    it('opens a type of the workbench for the select Model at Workbench (tools)', () => {
      setup()
      const trigger = (
        Array.from(container.querySelectorAll('label')).find((item) => item.textContent === 'Model') as HTMLLabelElement
      ).control as HTMLElement
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          trigger.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
      act(() => {
        const option = Array.from(document.querySelectorAll('[role="option"]')).find(
          (item) => item.textContent === 'Workbench (tools)',
        ) as HTMLElement
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          option.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
      selectFirst()
      press(typeButton(workbenchLabel))
      expect(panel(workbenchLabel)).not.toBeNull()
    })

    it('sends the selection of the product panel with a wish of the panel', async () => {
      const { hub } = setup()
      selectFirst()
      press(typeButton('Counter'))
      const area = panel('Counter')?.querySelector('textarea') as HTMLTextAreaElement
      act(() => {
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'Count up.')
        area.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await act(async () => {
        Array.from(container.querySelectorAll('button'))
          .find((b) => b.textContent.includes('Make a wish'))
          ?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
      const sent = hub.record().find((entry) => entry.type === 'agent/wish')
      expect((sent?.payload as { selection: string[]; place: { kind: string } }).selection).toEqual([
        `product:${SAMPLE_ENTITY}`,
      ])
      expect((sent?.payload as { place: { kind: string; target: string } }).place).toMatchObject({
        kind: 'component-type',
        target: 'product',
      })
    })
  })

  describe('with the key wishem.codeTab', () => {
    const key = (value: unknown) => {
      sessionStorage.setItem('wishem.codeTab', JSON.stringify(value))
    }
    const panelOf = () => container.querySelector('section[aria-label="Component type Counter"]')
    const draw2 = () => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({
            id: 'product',
            model: {
              definitions: [{ id: COUNTER_TYPE, label: 'Counter', fields: [] }],
              entities: [{ id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, {})] }],
            },
          }),
        ],
      })
      hub.start()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
    }

    it('opens the panel of the key on the tab Code with its status line', () => {
      key({ target: 'product', type: COUNTER_TYPE, status: 'Not made. The workbench did not answer.' })
      draw2()
      expect(panelOf()).not.toBeNull()
      expect(panelOf()?.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Code')
      expect(panelOf()?.querySelector('[data-new-status]')?.textContent).toBe('Not made. The workbench did not answer.')
      expect(document.activeElement).not.toBe(panelOf()?.querySelector('h2'))
    })

    it('opens no panel with no key, and with a key that is not correct', () => {
      draw2()
      expect(panelOf()).toBeNull()
      act(() => {
        root.render(null)
      })
      sessionStorage.setItem('wishem.codeTab', '{"target":"x"}')
      draw2()
      expect(panelOf()).toBeNull()
    })

    it('removes the key at the close of the panel, and a new open of the type shows the tab Wish', () => {
      key({ target: 'product', type: COUNTER_TYPE })
      draw2()
      act(() => {
        Array.from(container.querySelectorAll('button'))
          .find((b) => b.textContent.includes('Back'))
          ?.click()
      })
      expect(sessionStorage.getItem('wishem.codeTab')).toBeNull()
      act(() => {
        container.querySelector<HTMLButtonElement>('nav li button')?.click()
      })
      act(() => {
        Array.from(container.querySelectorAll<HTMLButtonElement>('legend button'))
          .find((b) => b.textContent === 'Counter')
          ?.click()
      })
      expect(panelOf()?.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Wish')
    })
  })

  describe('a row of the Problems panel goes to its place', () => {
    const rows = {
      entity: {
        severity: 'error' as const,
        source: 'model' as const,
        message: 'bad count',
        file: 'state.json',
        line: 3,
        thing: { kind: 'entity' as const, entity: SAMPLE_ENTITY, label: 'Entity of the sample' },
      },
      type: {
        severity: 'warning' as const,
        source: 'model' as const,
        message: 'bad type',
        thing: { kind: 'component-type' as const, componentType: COUNTER_TYPE, label: 'Type Counter' },
      },
      code: {
        severity: 'error' as const,
        source: 'run' as const,
        message: 'Count failed in tick: boom',
        file: 'Count.ts',
        line: 3,
        thing: { kind: 'script' as const, script: 'Count', label: 'Script Count · Counter' },
      },
      gone: {
        severity: 'error' as const,
        source: 'model' as const,
        message: 'bad count of a removed one',
        thing: { kind: 'entity' as const, entity: 'e_gone0000', label: 'Entity e_gone0000' },
      },
    }
    const IMAGE_TYPE = 'ct_0a1b2c3d-1111-4222-8333-444455556666'
    const ASSET = 'a_00000001-0000-4000-8000-000000000000'
    const ZETA_TYPE = 'ct_7a1e0000-0000-4000-8000-00000000007a'
    let lastHub: Hub | undefined
    const goHub = (
      options: { second?: boolean; agent?: boolean; run?: boolean; asset?: boolean; zeta?: boolean } = {},
    ) => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({
            id: 'product',
            model: {
              ...(options.asset && { assets: [{ id: ASSET, enabled: true, components: [comp(ASSET, IMAGE_TYPE)] }] }),
              definitions: [
                { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
                ...(options.asset ? [{ id: IMAGE_TYPE, label: 'Image', fields: [] }] : []),
                ...(options.zeta ? [{ id: ZETA_TYPE, label: 'Zeta', fields: [] }] : []),
              ],
              entities: [
                {
                  id: SAMPLE_ENTITY,
                  enabled: true,
                  components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })],
                },
                ...(options.second ?
                  [
                    {
                      id: 'e_5b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d',
                      enabled: true,
                      components: [comp('e_5b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d', COUNTER_TYPE, { [COUNT_FIELD]: 1 })],
                    },
                  ]
                : []),
              ],
            },
          }),
          createCode({
            id: 'product-code',
            files: {
              'scripts/Count.ts': 'export default {}\n',
              'scripts/Count.script.json': JSON.stringify({ componentType: COUNTER_TYPE }),
            },
          }),
          createProblems(),
          ...(options.agent ? [createWishList()] : []),
          ...(options.run ? [createConstructList()] : []),
        ],
      })
      hub.start()
      return hub
    }
    const setup = async (
      options: {
        second?: boolean
        agent?: boolean
        run?: boolean
        asset?: boolean
        zeta?: boolean
        input?: boolean
      } = {},
    ) => {
      const hub = goHub(options)
      lastHub = hub
      const list = attachProblemList(hub)
      seen.run.length = 0
      seen.panel.length = 0
      seen.product.length = 0
      seen.type.length = 0
      draw({
        port: hub.attach({ id: 'screen', kind: 'output' }),
        input: options.input ? hub.attach({ id: 'screen-input', kind: 'input' }) : undefined,
        views,
      })
      await act(async () => {
        await list.set('model', [rows.entity, rows.type, rows.code, rows.gone])
      })
      return list
    }
    const tableRow = (text: string) =>
      Array.from(container.querySelectorAll<HTMLElement>('tbody tr')).find((each) => each.textContent.includes(text))
    const goTo = (text: string) => {
      const target = tableRow(text)
      act(() => {
        target?.focus()
        target?.click()
      })
      return target
    }
    const typePanel = () => container.querySelector('section[aria-label="Component type Counter"]')
    const lastReveal = () => (seen.product.at(-1) as { reveal?: { n: number; place: { kind: string } } }).reveal
    const status = () =>
      container
        .querySelector('table[aria-label="Problems"]')
        ?.closest('[role="tabpanel"]')
        ?.querySelector('[role="status"]')?.textContent
    const press = (button: Element | undefined) => {
      act(() => {
        ;(button as HTMLElement).click()
      })
    }
    const selectFirst = () => {
      press(container.querySelector('nav li button') ?? undefined)
    }
    const typeButton = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('legend button')).find(
        (b) => b.textContent === 'Counter',
      )
    const back = () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Back'))

    describe('the view of the panel', () => {
      const lastProps = () => seen.panel.at(-1) as { view: ProblemView; scope: ProblemScope }
      const dockTab = (name: string) =>
        Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Dock"] [role="tab"]')).find(
          (each) => each.textContent.startsWith(name),
        )
      const toggle = (name: string) =>
        Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Filters"] button')).find(
          (each) => each.textContent.includes(name),
        )
      const other = {
        severity: 'error' as const,
        source: 'model' as const,
        message: 'bad count of the other',
        thing: {
          kind: 'entity' as const,
          entity: 'e_5b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d',
          label: 'Entity e_5b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d',
        },
      }

      it('gives the panel START_VIEW at the load', async () => {
        await setup()
        expect(lastProps().view).toEqual(START_VIEW)
      })

      it('keeps a change of the view after a change of the dock tab and after a new list', async () => {
        const list = await setup({ agent: true })
        press(dockTab('Problems'))
        press(toggle('Errors'))
        press(container.querySelector('th button:not([aria-pressed])') ?? undefined)
        const changed = lastProps().view
        expect(changed.severities.error).toBe(false)
        expect(changed.sort.direction).toBe('descending')
        press(dockTab('Wishes'))
        press(dockTab('Problems'))
        expect(lastProps().view).toEqual(changed)
        expect(toggle('Errors')?.getAttribute('aria-pressed')).toBe('false')
        await act(async () => {
          await list.set('model', [rows.type, other])
        })
        expect(lastProps().view).toEqual(changed)
        expect(toggle('Errors')?.getAttribute('aria-pressed')).toBe('false')
      })

      it('follows the selection with the scope', async () => {
        await setup({ second: true })
        expect(lastProps().scope).toBeUndefined()
        press(container.querySelectorAll('nav li button')[0])
        expect(lastProps().scope?.(rows.entity)).toBe(true)
        expect(lastProps().scope?.(other)).toBe(false)
        press(container.querySelectorAll('nav li button')[1])
        expect(lastProps().scope?.(rows.entity)).toBe(false)
        expect(lastProps().scope?.(other)).toBe(true)
      })

      it('does not change the counts of the tab with a filter', async () => {
        await setup()
        const before = dockTab('Problems')?.textContent
        expect(before).toBe('Problems3 errors1 warning')
        press(toggle('Errors'))
        expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
        expect(dockTab('Problems')?.textContent).toBe(before)
      })
    })

    it('gives the dock, ProductTool, and ComponentTypeTool the same list object', async () => {
      await setup()
      goTo('bad type')
      expect(typePanel()).not.toBeNull()
      const list = (seen.panel.at(-1) as { problems: unknown }).problems
      expect((seen.product.at(-1) as { problems: unknown }).problems).toBe(list)
      expect((seen.type.at(-1) as { problems: unknown }).problems).toBe(list)
      expect(list).toHaveLength(4)
    })

    it('selects the tab Game when another left tab is selected', async () => {
      const layout = JSON.stringify({ version: 1, dockFolded: false, tab: 'settings' })
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => (key === LAYOUT_KEY ? layout : null),
        setItem: () => undefined,
      })
      await setup()
      const selectedLeft = () =>
        container.querySelector('[role="tablist"][aria-label="Workbench"] [role="tab"][aria-selected="true"]')
          ?.textContent
      expect(selectedLeft()).toBe('Settings')
      goTo('bad count')
      expect(selectedLeft()).toBe('Game')
    })

    it('shows the line of a place that is found', async () => {
      await setup()
      goTo('bad count')
      expect(status()).toBe('Shown in the product panel: Entity of the sample')
    })

    it('closes an open type panel with no focus move for an entity place, and gives reveal with a new n', async () => {
      await setup()
      selectFirst()
      press(typeButton())
      expect(typePanel()).not.toBeNull()
      expect(lastReveal()).toBeUndefined()
      const target = tableRow('bad count')
      act(() => {
        target?.focus()
        target?.click()
      })
      expect(typePanel()).toBeNull()
      expect(document.activeElement).toBe(target)
      const first = lastReveal()
      expect(first?.place).toEqual({ kind: 'entity', entity: SAMPLE_ENTITY })
      goTo('bad count')
      expect(lastReveal()?.n).toBe((first?.n ?? 0) + 1)
      expect(document.activeElement).toBe(target)
    })

    it('ends the reveal at a close of the type panel, and a new go-to gets a new n', async () => {
      await setup()
      goTo('bad count')
      const n1 = lastReveal()?.n ?? 0
      selectFirst()
      press(typeButton())
      press(back())
      expect(lastReveal()).toBeUndefined()
      goTo('bad count')
      expect(lastReveal()?.n).toBeGreaterThan(n1)
    })

    it('opens the type panel for a type place, and a close puts the focus on the entity list', async () => {
      await setup()
      goTo('bad type')
      expect(typePanel()).not.toBeNull()
      expect((seen.type.at(-1) as { reveal?: { place: { kind: string } } }).reveal?.place).toEqual({
        kind: 'type',
        componentType: COUNTER_TYPE,
      })
      press(back())
      expect(typePanel()).toBeNull()
      expect(document.activeElement).toBe(container.querySelector('nav'))
    })

    it('opens the type panel for a code place with the file and the line in reveal', async () => {
      await setup()
      goTo('Count failed')
      expect(typePanel()).not.toBeNull()
      const reveal = (seen.type.at(-1) as { reveal?: { place: unknown; severity: string; message: string } }).reveal
      expect(reveal).toMatchObject({
        place: { kind: 'code', componentType: COUNTER_TYPE, file: 'scripts/Count.ts', line: 3 },
        severity: 'error',
        message: 'Count failed in tick: boom',
      })
      expect(status()).toBe('Shown in the component type: Script Count · Counter')
    })

    it('shows the text of a thing that is gone and changes nothing', async () => {
      await setup()
      selectFirst()
      press(typeButton())
      goTo('bad count of a removed one')
      expect(status()).toBe('Entity e_gone0000 is not on the page now.')
      expect(typePanel()).not.toBeNull()
    })

    describe('the check before a close', () => {
      const editor = () => EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement) as EditorView
      const dirty = async () => {
        await setup()
        goTo('Count failed')
        act(() => {
          editor().dispatch({ changes: { from: 0, insert: 'x' } })
        })
      }
      const leaveCheck = () => container.querySelector('[data-leave-check]')
      const named = (name: string) =>
        Array.from(container.querySelectorAll('button')).find((b) => b.textContent === name)

      it('closes at once with no dirty draft', async () => {
        await setup()
        goTo('Count failed')
        press(back())
        expect(typePanel()).toBeNull()
        expect(leaveCheck()).toBeNull()
      })

      it('shows the check for Back with a dirty draft, and keeps the panel at Cancel', async () => {
        await dirty()
        press(back())
        expect(typePanel()).not.toBeNull()
        expect(leaveCheck()?.textContent).toContain('scripts/Count.ts')
        press(named('Cancel'))
        expect(typePanel()).not.toBeNull()
        expect(editor().state.doc.toString().startsWith('x')).toBe(true)
        expect(document.activeElement).toBe(back())
      })

      it('closes at Leave, with the focus rule of a close', async () => {
        await dirty()
        press(back())
        press(named('Leave'))
        expect(typePanel()).toBeNull()
        expect(document.activeElement).toBe(container.querySelector('nav'))
      })

      it('sends a go-to that closes the panel through the check', async () => {
        await dirty()
        goTo('bad count')
        expect(typePanel()).not.toBeNull()
        expect(leaveCheck()).not.toBeNull()
        press(named('Cancel'))
        expect(typePanel()).not.toBeNull()
        goTo('bad count')
        press(named('Leave'))
        expect(typePanel()).toBeNull()
      })

      it('makes no check for a go-to into the open type', async () => {
        await dirty()
        goTo('Count failed')
        expect(leaveCheck()).toBeNull()
        expect(typePanel()).not.toBeNull()
      })
    })

    describe('a pick of the stage', () => {
      const SECOND = 'e_5b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d'
      const editor = () => EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement) as EditorView
      const named = (name: string) =>
        Array.from(container.querySelectorAll('button')).find((b) => b.textContent === name)
      const lastRun = () => seen.run.at(-1) as { outline?: string; onPick?: (entity: string) => void }
      const lastPick = () => (seen.product.at(-1) as { pick?: { n: number; entity: string } }).pick
      const pick = (entity: string) => {
        act(() => {
          lastRun().onPick?.(entity)
        })
      }
      const tabs = () =>
        Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Workbench"] [role="tab"]'))
      const selectedTab = () => tabs().find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent
      const current = () => container.querySelector('nav [aria-current="true"]')?.getAttribute('data-entity-row')
      const memory = new Map<string, string>()
      const chooseWorkbench = () => {
        const trigger = (
          Array.from(container.querySelectorAll('label')).find(
            (item) => item.textContent === 'Model',
          ) as HTMLLabelElement
        ).control as HTMLElement
        act(() => {
          for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
            trigger.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
          }
        })
        act(() => {
          const option = Array.from(document.querySelectorAll('[role="option"]')).find(
            (item) => item.textContent === 'Workbench (tools)',
          ) as HTMLElement
          for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
            option.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
          }
        })
      }

      beforeEach(() => {
        memory.clear()
        vi.stubGlobal('localStorage', {
          getItem: (key: string) => memory.get(key) ?? null,
          setItem: (key: string, value: string) => {
            memory.set(key, value)
          },
        })
      })

      it('selects the tab Game and the entity', async () => {
        await setup({ second: true, run: true })
        act(() => {
          tabs()
            .find((tab) => tab.textContent === 'Packages')
            ?.click()
        })
        expect(selectedTab()).toBe('Packages')
        pick(SECOND)
        expect(selectedTab()).toBe('Game')
        expect(lastPick()?.entity).toBe(SECOND)
        expect(current()).toBe(SECOND)
      })

      it('gives a new n for each pick', async () => {
        await setup({ second: true, run: true })
        pick(SECOND)
        const first = lastPick()?.n ?? 0
        pick(SECOND)
        expect(lastPick()?.n).toBe(first + 1)
      })

      it('asks Leave with text that is not saved? for a dirty draft, and Cancel keeps the panel', async () => {
        await setup({ second: true, run: true })
        goTo('Count failed')
        act(() => {
          editor().dispatch({ changes: { from: 0, insert: 'x' } })
        })
        pick(SECOND)
        expect(container.querySelector('[data-leave-check]')?.textContent).toContain(
          'Leave with text that is not saved?',
        )
        expect(typePanel()).not.toBeNull()
        press(named('Cancel'))
        expect(typePanel()).not.toBeNull()
        expect(editor().state.doc.toString().startsWith('x')).toBe(true)
        expect(lastPick()).toBeUndefined()
      })

      it('selects the entity at Leave', async () => {
        await setup({ second: true, run: true })
        goTo('Count failed')
        act(() => {
          editor().dispatch({ changes: { from: 0, insert: 'x' } })
        })
        pick(SECOND)
        press(named('Leave'))
        expect(typePanel()).toBeNull()
        expect(lastPick()?.entity).toBe(SECOND)
        expect(current()).toBe(SECOND)
      })

      it('closes an open panel with no draft at once', async () => {
        await setup({ second: true, run: true })
        goTo('Count failed')
        pick(SECOND)
        expect(container.querySelector('[data-leave-check]')).toBeNull()
        expect(typePanel()).toBeNull()
        expect(current()).toBe(SECOND)
      })

      it('changes nothing for an ID that the product does not hold', async () => {
        await setup({ second: true, run: true })
        pick(SAMPLE_ENTITY)
        act(() => {
          tabs()
            .find((tab) => tab.textContent === 'Packages')
            ?.click()
        })
        const before = lastPick()
        pick('e_unknown0')
        expect(lastPick()).toBe(before)
        expect(selectedTab()).toBe('Packages')
        expect(lastRun().outline).toBe(SAMPLE_ENTITY)
      })

      it('gives RunTool the outline of the product entity of the selection', async () => {
        await setup({ second: true, run: true })
        expect(lastRun().outline).toBeUndefined()
        press(container.querySelectorAll('nav li button')[1])
        expect(lastRun().outline).toBe(SECOND)
        pick(SAMPLE_ENTITY)
        expect(lastRun().outline).toBe(SAMPLE_ENTITY)
      })

      it('gives no outline with hideOutline', async () => {
        memory.set(LAYOUT_KEY, JSON.stringify({ version: 1, dockFolded: false, hideOutline: true }))
        await setup({ second: true, run: true })
        pick(SAMPLE_ENTITY)
        expect(current()).toBe(SAMPLE_ENTITY)
        expect(lastRun().outline).toBeUndefined()
      })

      it('gives no outline with an asset', async () => {
        await setup({ run: true, asset: true })
        selectFirst()
        expect(lastRun().outline).toBe(SAMPLE_ENTITY)
        press(container.querySelector('[data-asset-option]') ?? undefined)
        expect(container.querySelector('[data-asset-label]')).not.toBeNull()
        expect(lastRun().outline).toBeUndefined()
      })

      it('gives no outline with a workbench entity', async () => {
        await setup({ run: true })
        selectFirst()
        expect(lastRun().outline).toBe(SAMPLE_ENTITY)
        chooseWorkbench()
        selectFirst()
        expect(lastRun().outline).toBeUndefined()
      })

      it('writes hideOutline with the toggle', async () => {
        await setup({ run: true })
        const toggle = () =>
          Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Selection outline'))
        expect(toggle()?.getAttribute('aria-pressed')).toBe('true')
        act(() => {
          toggle()?.click()
        })
        expect(toggle()?.getAttribute('aria-pressed')).toBe('false')
        expect(JSON.parse(memory.get(LAYOUT_KEY) ?? '{}')).toMatchObject({ hideOutline: true })
        act(() => {
          toggle()?.click()
        })
        expect(toggle()?.getAttribute('aria-pressed')).toBe('true')
        expect(JSON.parse(memory.get(LAYOUT_KEY) ?? '{}')).toMatchObject({ hideOutline: false })
      })
    })

    it('puts the focus on the button of the type after the origin component, and on the entity list after the origin problem', async () => {
      await setup()
      selectFirst()
      press(typeButton())
      press(back())
      expect(document.activeElement).toBe(typeButton())
      goTo('bad type')
      press(back())
      expect(document.activeElement).toBe(container.querySelector('nav'))
    })

    describe('the origin list', () => {
      const row = (type: string) => container.querySelector<HTMLElement>(`[data-type-row="${type}"]`)

      it('opens the type of a row and puts the focus on that row after the close, not on the first row', async () => {
        await setup({ zeta: true })
        press(row(ZETA_TYPE) ?? undefined)
        expect(seen.type.at(-1)).toBeDefined()
        press(back())
        expect(document.activeElement).toBe(row(ZETA_TYPE))
        expect(document.activeElement).not.toBe(row(COUNTER_TYPE))
      })

      it('keeps the text of the filter after Back to the product panel', async () => {
        await setup({ zeta: true })
        const box = () =>
          container.querySelector<HTMLInputElement>('input[aria-label="Filter component types"]') as HTMLInputElement
        typeInto(box(), 'zet')
        expect(container.querySelectorAll('[data-type-row]')).toHaveLength(1)
        press(row(ZETA_TYPE) ?? undefined)
        press(back())
        expect(box().value).toBe('zet')
        expect(
          Array.from(container.querySelectorAll('[data-type-row]'), (r) => (r as HTMLElement).dataset.typeRow),
        ).toEqual([ZETA_TYPE])
      })

      it('puts the focus on New component type after the close when the type is gone', async () => {
        await setup({ zeta: true, input: true })
        press(row(ZETA_TYPE) ?? undefined)
        const input = lastHub?.attach({ id: 'remover', kind: 'input' })
        await act(async () => {
          await input?.submit({ type: 'product/remove-component-type', payload: { componentType: ZETA_TYPE } })
        })
        press(back())
        expect(row(ZETA_TYPE)).toBeNull()
        expect(document.activeElement).toBe(container.querySelector('[data-new-type]'))
      })
    })
  })

  describe('with the part packages', () => {
    const packagesHub = (withPackages: boolean, withRun = false): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({
            id: 'product',
            model: {
              definitions: [
                { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
              ],
              entities: [
                {
                  id: SAMPLE_ENTITY,
                  enabled: true,
                  components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })],
                },
              ],
            },
          }),
          ...(withRun ? [createConstructList()] : []),
          ...(withPackages ?
            [
              createPackages({
                files: {
                  'workbench/package.json': null,
                  'product/package.json': JSON.stringify({ dependencies: { noise: '^1.0.0' } }),
                  'pnpm-lock.yaml': null,
                },
                install: { status: 'installed' },
                installed: { workbench: {}, product: { noise: '1.0.0' } },
              }),
            ]
          : []),
        ],
      })
      hub.start()
      return hub
    }

    it('shows no panel Packages with no part packages', () => {
      draw({ port: packagesHub(false).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      expect(Array.from(container.querySelectorAll('h2'), (h) => h.textContent)).not.toContain('Packages')
    })

    it('shows the panel Packages after the product panel in the main element', () => {
      draw({ port: packagesHub(true).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const main = container.querySelector('main')
      const panel = Array.from(main?.querySelectorAll('h2') ?? []).find((h) => h.textContent === 'Packages')
      expect(panel).toBeDefined()
      expect(main?.querySelector('nav[aria-label="Entities"]')?.compareDocumentPosition(panel as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(main?.textContent).toContain('noise')
    })

    it('shows the panel in the column of the product panel when the page has a run area', () => {
      draw({ port: packagesHub(true, true).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const aside = container.querySelector('aside[aria-label="Run"]')
      const panel = Array.from(container.querySelectorAll('main h2')).find((h) => h.textContent === 'Packages')
      expect(panel).toBeDefined()
      expect(aside?.contains(panel ?? null)).toBe(false)
    })

    it('sends packages/install through the input port', async () => {
      const hub = packagesHub(true)
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input, views })
      const reinstall = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Reinstall all')
      await act(async () => {
        reinstall?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(hub.record().map((entry) => entry.type)).toContain('packages/install')
    })
  })

  describe('with the panel Settings', () => {
    const settingsHub = (withRun: boolean): Hub => {
      const hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({ id: 'product', model: { definitions: [], entities: [] } }),
          createPackages({
            files: { 'workbench/package.json': null, 'product/package.json': null, 'pnpm-lock.yaml': null },
            install: { status: 'installed' },
            installed: { workbench: {}, product: {} },
          }),
          ...(withRun ? [createConstructList()] : []),
        ],
      })
      hub.start()
      return hub
    }
    const headings = () => Array.from(container.querySelectorAll('main h2')).map((h) => h.textContent)

    it('shows the panel Settings after the panel Packages in the main element', async () => {
      draw({ port: settingsHub(false).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      await flush()
      const names = headings()
      expect(names.indexOf('Settings')).toBeGreaterThan(names.indexOf('Packages'))
      expect(names).toContain('Settings')
      expect(container.querySelector('main')?.textContent).toContain('fake-image')
    })

    it('shows the panel in the column of the product panel when the page has a run area', async () => {
      draw({ port: settingsHub(true).attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      await flush()
      const aside = container.querySelector('aside[aria-label="Run"]')
      const panel = Array.from(container.querySelectorAll('main h2')).find((h) => h.textContent === 'Settings')
      expect(panel).toBeDefined()
      expect(aside?.contains(panel ?? null)).toBe(false)
      expect(headings().indexOf('Settings')).toBeGreaterThan(headings().indexOf('Packages'))
    })

    it('shows the panel with no part packages', async () => {
      draw({ port: basePort(), input: undefined, views })
      await flush()
      expect(headings()).toContain('Settings')
    })
  })

  describe('the tabs of the left column', () => {
    const TOOL = 'ct_tool'
    const BROKEN = 'ct_broken'
    const GONE = 'ct_gone'
    const toolDefinitions = [
      { id: TOOL, label: 'Tool', fields: [{ id: 'fld_name', label: 'Name', type: 'string' as const }] },
      { id: BROKEN, label: 'Broken', fields: [] },
    ]
    const Field = (props: ViewProps) => <input aria-label={`Value of ${props.title as string}`} />
    const Broken = (): never => {
      throw new Error('the tool throws')
    }
    const toolViews = guardViews(
      new Map([
        ...views,
        [TOOL, { sidecar: 'Tool.view.json', componentType: TOOL, props: { title: 'fld_name' }, view: Field }],
        [BROKEN, { sidecar: 'Broken.view.json', componentType: BROKEN, props: {}, view: Broken }],
      ]),
    )
    const toolEntity = (id: string, name: string) => ({
      id,
      enabled: true,
      components: [comp(id, TOOL, { fld_name: name })],
    })
    const mirror = toolEntity('e_mirror', 'Mirror')
    const recolor = toolEntity('e_recolor', 'Recolor')
    const broken = { id: 'e_broken', enabled: true, components: [comp('e_broken', BROKEN)] }
    const modelOf = (...tools: unknown[]) => ({
      definitions: [definition, ...toolDefinitions],
      entities: [...state.entities, ...tools],
      assets: [],
    })
    const counterModel = {
      definitions: [
        { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
      ],
      entities: [
        { id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })] },
      ],
      assets: [],
    }
    const memory = new Map<string, string>()
    const storeLayout = (record: Record<string, unknown>) => {
      memory.set(LAYOUT_KEY, JSON.stringify({ version: 1, dockFolded: false, ...record }))
    }
    const storedTab = () => (JSON.parse(memory.get(LAYOUT_KEY) ?? '{}') as { tab?: string }).tab
    const open = (tools: unknown[], parts: Record<string, unknown> = {}, table: ViewTable = toolViews) => {
      const port = fakeStagePort({ store: modelOf(...tools), ...parts })
      draw({ port, input: undefined, views: table })
      const change = (...next: unknown[]) => {
        act(() => {
          port.set({ store: modelOf(...next), ...parts })
        })
      }
      return { port, change }
    }
    const tabs = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Workbench"] [role="tab"]'))
    const names = () => tabs().map((tab) => tab.textContent)
    const tab = (name: string) => tabs().find((item) => item.textContent === name) as HTMLElement
    const selected = () => tabs().find((item) => item.getAttribute('aria-selected') === 'true')?.textContent
    const panel = (name: string) =>
      container.querySelector<HTMLElement>(`[role="tabpanel"][aria-labelledby="${tab(name).id}"]`) as HTMLElement
    const select = (name: string) => {
      act(() => {
        tab(name).click()
      })
    }
    const value = (name: string) =>
      container.querySelector<HTMLInputElement>(`input[aria-label="Value of ${name}"]`) as HTMLInputElement
    const typeValue = (name: string, text: string) => {
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(value(name), text)
        value(name).dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    const wide = (matches: boolean) => {
      vi.stubGlobal('matchMedia', () => ({
        matches,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }))
    }

    beforeEach(() => {
      memory.clear()
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, text: string) => {
          memory.set(key, text)
        },
      })
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('has Game, one tab for each tool, Packages, and Settings, with Game selected', () => {
      open([mirror, recolor])
      expect(names()).toEqual(['Game', 'Mirror', 'Recolor', 'Packages', 'Settings'])
      expect(selected()).toBe('Game')
      expect(panel('Game').textContent).toContain('Nothing to show yet.')
    })

    it('draws each tool only in its panel, in its containing block', () => {
      open([mirror, recolor])
      const picture = value('Mirror')
      expect(panel('Mirror').contains(picture)).toBe(true)
      expect(container.querySelectorAll('input[aria-label="Value of Mirror"]')).toHaveLength(1)
      expect(panel('Mirror').firstElementChild?.className).toBe('relative min-h-full [translate:0]')
    })

    it('keeps the app bar line mounted with no entity in it, so the view warnings show', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const table: ViewTable = new Map([
        [TOOL, { sidecar: 'Tool.view.json', componentType: TOOL, props: { title: 'fld_gone' }, view: Field }],
      ])
      const port = fakeStagePort({ store: { definitions: toolDefinitions, entities: [], assets: [] } })
      draw({ port, input: undefined, views: table })
      expect(warn.mock.calls.flat().join(' ')).toContain('fld_gone')
    })

    it('keeps a typed value and the selection of Game over a change of tab', () => {
      open([mirror], { product: counterModel })
      act(() => {
        container.querySelector<HTMLButtonElement>('nav li button')?.click()
      })
      select('Mirror')
      expect(panel('Game').hidden).toBe(true)
      typeValue('Mirror', '12')
      const field = value('Mirror')
      select('Game')
      expect(panel('Mirror').hidden).toBe(true)
      expect(container.querySelector('nav li button')?.getAttribute('aria-current')).toBe('true')
      select('Mirror')
      expect(value('Mirror')).toBe(field)
      expect(field.value).toBe('12')
    })

    it('writes the selected tab', () => {
      open([mirror])
      select('Mirror')
      expect(storedTab()).toBe('e_mirror')
      select('Settings')
      expect(storedTab()).toBe('settings')
    })

    it('shows the view error of a tool that throws in its tab only', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      open([broken, mirror])
      select('Broken')
      expect(panel('Broken').textContent).toContain('the tool throws')
      select('Game')
      expect(panel('Game').textContent).not.toContain('the tool throws')
      select('Mirror')
      expect(panel('Mirror').contains(value('Mirror'))).toBe(true)
      expect(panel('Mirror').textContent).not.toContain('the tool throws')
    })

    it('selects the tab of a tool that is new after the first model, and writes it', () => {
      const { change } = open([mirror])
      expect(selected()).toBe('Game')
      change(mirror, recolor)
      expect(selected()).toBe('Recolor')
      expect(storedTab()).toBe('e_recolor')
    })

    it('selects a tool that comes back', () => {
      const { change } = open([mirror])
      change()
      change(mirror)
      expect(selected()).toBe('Mirror')
    })

    it('selects Game and writes it when the selected tool leaves', () => {
      const { change } = open([mirror, recolor])
      select('Mirror')
      change(recolor)
      expect(names()).toEqual(['Game', 'Recolor', 'Packages', 'Settings'])
      expect(selected()).toBe('Game')
      expect(storedTab()).toBe('game')
    })

    it('selects a stored tab that shows late, and keeps the stored value until then', () => {
      storeLayout({ tab: 'e_mirror' })
      const { port } = open([mirror], {}, views)
      expect(selected()).toBe('Game')
      expect(storedTab()).toBe('e_mirror')
      draw({ port, input: undefined, views: toolViews })
      expect(selected()).toBe('Mirror')
    })

    it('keeps Game when the view of a tool of the first model shows late in a new session', () => {
      const { port } = open([mirror], {}, views)
      draw({ port, input: undefined, views: toolViews })
      expect(names()).toContain('Mirror')
      expect(selected()).toBe('Game')
    })

    it.each(['game', 'e_mirror'])('selects a new tool at the load in place of the stored tab %s', (stored) => {
      storeLayout({ tab: stored })
      sessionStorage.setItem(SEEN_TOOLS_KEY, JSON.stringify([...stateIds, 'e_mirror']))
      open([mirror, recolor])
      expect(selected()).toBe('Recolor')
      expect(storedTab()).toBe('e_recolor')
    })

    it('has the stored tab at the load with no new tool', () => {
      storeLayout({ tab: 'packages' })
      sessionStorage.setItem(SEEN_TOOLS_KEY, JSON.stringify([...stateIds, 'e_mirror']))
      open([mirror])
      expect(selected()).toBe('Packages')
    })

    it('keeps the selected tab and its typed value over Larger stage', () => {
      wide(true)
      open([mirror], { constructs: { constructs: {} } })
      select('Mirror')
      typeValue('Mirror', '12')
      const larger = () =>
        Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Larger stage')
      act(() => {
        larger()?.click()
      })
      expect(container.querySelector<HTMLElement>('main > div[data-column="left"]')?.hidden).toBe(true)
      act(() => {
        larger()?.click()
      })
      expect(selected()).toBe('Mirror')
      expect(value('Mirror').value).toBe('12')
    })

    it.each([
      [true, true],
      [false, false],
    ])('gives each tab panel its own scroll only from 1200 pixels (wide %s)', (matches, scrolls) => {
      wide(matches)
      open([mirror])
      expect(panel('Mirror').classList.contains('overflow-auto')).toBe(scrolls)
      expect(container.querySelector('main > div[data-column="left"]')?.className).not.toContain('overflow-y-auto')
    })

    it('keeps Game, Packages, and Settings in the tab list when tabs do not fit', () => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        return { width: this.tagName === 'BUTTON' ? 100 : 420, height: 0 } as DOMRect
      })
      open([mirror, recolor])
      expect(names()).toEqual(['Game', 'Packages', 'Settings'])
      expect(
        Array.from(container.querySelectorAll('button')).some(
          (button) => button.textContent === 'More' && button.closest('[aria-hidden="true"]') === null,
        ),
      ).toBe(true)
    })
  })

  describe('with the part constructs', () => {
    const constructsHub = (withProblems = false): Hub => {
      const hub = createHub({
        subsystems: [
          ...(withProblems ? [createProblems()] : []),
          createStore({ model: { definitions: [definition], entities: state.entities } }),
          createStore({
            id: 'product',
            model: {
              definitions: [
                { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
              ],
              entities: [
                {
                  id: SAMPLE_ENTITY,
                  enabled: true,
                  components: [comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 })],
                },
              ],
            },
          }),
          createConstructList(),
        ],
      })
      hub.start()
      return hub
    }

    it('shows the run area in an aside named Run beside the product panel, in the main element', () => {
      const hub = constructsHub()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const main = container.querySelector('main')
      const aside = main?.querySelector('aside[aria-label="Run"]')
      expect(aside).not.toBeNull()
      expect(aside?.querySelector('[role="toolbar"][aria-label="Product controls"]')).not.toBeNull()
      expect(aside?.querySelector('section[aria-label="Stage"]')?.textContent).toContain(
        'Stopped. Press Run to start the product.',
      )
      expect(main?.querySelector('nav[aria-label="Entities"]')).not.toBeNull()
      expect(aside?.contains(main?.querySelector('nav') ?? null)).toBe(false)
    })

    it('sends Run through the input port', async () => {
      const hub = constructsHub()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      draw({ port: output, input, views })
      const run = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Run')
      await act(async () => {
        run?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(hub.record().map(({ type, source }) => [type, source])).toEqual([['constructs/start', 'screen-input']])
    })

    describe('the stage link', () => {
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
      const settle = () =>
        act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0))
        })

      beforeEach(() => {
        FakeSocket.instances = []
        vi.stubGlobal('WebSocket', FakeSocket)
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      })

      afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
      })

      it('opens one link for the run controls and the product panel, and shows the fault in both', async () => {
        const hub = constructsHub()
        const output = hub.attach({ id: 'screen', kind: 'output' })
        const input = hub.attach({ id: 'screen-input', kind: 'input' })
        const manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
        draw({ port: output, input, views })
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
        expect(FakeSocket.instances).toHaveLength(1)
        const fault = colorFault({ entity: SAMPLE_ENTITY, component: cid(SAMPLE_ENTITY, COUNTER_TYPE) })
        act(() => {
          FakeSocket.instances[0].emit(
            'message',
            JSON.stringify({
              t: 'welcome',
              protocol: 2,
              status: 'running',
              seq: 0,
              state: { time: { now: 150, ticks: 3, running: false }, update: updatePart(fault) },
            }),
          )
        })
        await settle()
        expect(FakeSocket.instances).toHaveLength(1)
        expect(container.querySelector('aside [role="alert"]')?.textContent).toBe(
          'The script Color failed at the event time/advance: boom. Correct the script, then press Resume.',
        )
        expect(container.querySelector('nav li button')?.textContent).toContain('Script error')
        const items = container.querySelectorAll('nav li button')
        expect(items).toHaveLength(1)
        act(() => {
          ;(items[0] as HTMLElement).click()
        })
        expect(container.querySelector('fieldset [data-slot="title"]')?.textContent).toBe('Script error')
      })

      describe('the rows of the run', () => {
        const runningHub = async () => {
          appliedSeq = 0
          const hub = constructsHub(true)
          const output = hub.attach({ id: 'screen', kind: 'output' })
          const input = hub.attach({ id: 'screen-input', kind: 'input' })
          const manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
          draw({ port: output, input, views })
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
          return { manager }
        }
        const welcome = (state: Record<string, unknown>) => {
          act(() => {
            FakeSocket.instances[0].emit(
              'message',
              JSON.stringify({ t: 'welcome', protocol: 2, status: 'running', seq: 0, state }),
            )
          })
          return settle()
        }
        let appliedSeq = 0
        const apply = (parts: Record<string, unknown>) => {
          appliedSeq += 1
          act(() => {
            FakeSocket.instances[0].emit(
              'message',
              JSON.stringify({
                t: 'applied',
                input: { seq: appliedSeq, source: 'x', type: 'update/x', payload: {} },
                parts,
                patches: {},
              }),
            )
          })
          return settle()
        }
        const problemsTab = () =>
          Array.from(container.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Dock"] [role="tab"]'))[0]
        const panelText = () => container.querySelector('tbody')?.textContent ?? ''
        const fault = () => colorFault({ entity: SAMPLE_ENTITY, component: cid(SAMPLE_ENTITY, COUNTER_TYPE), line: 4 })

        it('opens one stage link, with the run rows added', async () => {
          await runningHub()
          await welcome({ update: updatePart(fault()) })
          expect(FakeSocket.instances).toHaveLength(1)
        })

        it('shows the row of a fault in the panel and in the count of the tab, and the row leaves with the fault', async () => {
          await runningHub()
          expect(problemsTab().textContent).toBe('Problems0 errors0 warnings')
          await welcome({ update: updatePart(fault()) })
          expect(problemsTab().textContent).toBe('Problems1 error0 warnings')
          expect(panelText()).toContain('The script Color failed at the event time/advance: boom')
          expect(panelText()).toContain('Color.ts')
          expect(panelText()).toContain(`Entity ${SAMPLE_ENTITY.slice(0, 10)} · Counter`)
          await apply({ update: updatePart(null) })
          expect(problemsTab().textContent).toBe('Problems0 errors0 warnings')
        })

        it('shows the row of a wait as a warning', async () => {
          await runningHub()
          await welcome({
            update: updatePart(null, {
              waiting: [{ script: 'Wait', componentType: COUNTER_TYPE, missing: [{ prop: 'speed', field: 'f_gone' }] }],
            }),
          })
          expect(problemsTab().textContent).toBe('Problems0 errors1 warning')
          expect(panelText()).toContain('Wait.script.json')
        })

        it('shows the row of a failed task', async () => {
          await runningHub()
          await welcome({
            tasks: {
              [cid(SAMPLE_ENTITY, COUNTER_TYPE)]: {
                status: 'failed',
                entity: SAMPLE_ENTITY,
                script: 'Job',
                error: 'The task failed on purpose.',
              },
            },
          })
          expect(problemsTab().textContent).toBe('Problems1 error0 warnings')
          expect(panelText()).toContain('The task of the script Job failed: The task failed on purpose.')
        })

        it('shows the row of the run state Failed, and the row leaves when the run state changes', async () => {
          const { manager } = await runningHub()
          await act(async () => {
            await manager.submit(
              constructInputs.report({ construct: 'play', status: 'failed', message: 'The product cannot start.' }),
            )
          })
          expect(problemsTab().textContent).toBe('Problems1 error0 warnings')
          expect(panelText()).toContain('The product cannot start.')
        })
      })

      it('opens no link with no part constructs, and the panel shows no fault', () => {
        const hub = baseHub()
        draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
        expect(FakeSocket.instances).toHaveLength(0)
      })
    })

    describe('the order of the run area', () => {
      type Listener = () => void
      const fake = (matches: boolean) => {
        const listeners = new Set<Listener>()
        const query = {
          matches,
          addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
          removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
        }
        const queries: string[] = []
        vi.stubGlobal('matchMedia', (text: string) => {
          queries.push(text)
          return query
        })
        return {
          queries,
          change: (next: boolean) => {
            query.matches = next
            act(() => {
              listeners.forEach((listener) => {
                listener()
              })
            })
          },
        }
      }
      const parts = () => {
        const main = container.querySelector('main')
        return Array.from(main?.querySelectorAll('aside[aria-label="Run"], nav[aria-label="Entities"]') ?? []).map(
          (element) => element.tagName.toLowerCase(),
        )
      }
      const drawConstructs = () => {
        const hub = constructsHub()
        draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      }

      afterEach(() => {
        vi.unstubAllGlobals()
      })

      it('puts the run area before the panel in the DOM on a narrow page', () => {
        const media = fake(false)
        drawConstructs()
        expect(media.queries).toContain('(min-width: 1200px)')
        expect(parts()).toEqual(['aside', 'nav'])
      })

      it('puts the panel before the run area in the DOM on a wide page', () => {
        fake(true)
        drawConstructs()
        expect(parts()).toEqual(['nav', 'aside'])
      })

      it('changes the order when the media query changes', () => {
        const media = fake(false)
        drawConstructs()
        media.change(true)
        expect(parts()).toEqual(['nav', 'aside'])
        media.change(false)
        expect(parts()).toEqual(['aside', 'nav'])
      })

      it('uses no CSS order', () => {
        fake(false)
        drawConstructs()
        expect(container.querySelector('main')?.innerHTML).not.toMatch(/\border-[12]\b/)
      })
    })

    describe('the panel width and the larger stage', () => {
      const MAIN = 1400
      const memory = new Map<string, string>()
      const stored = () => JSON.parse(memory.get(LAYOUT_KEY) ?? '{}') as Record<string, unknown>
      const store = (record: Record<string, unknown>) => {
        memory.set(LAYOUT_KEY, JSON.stringify({ version: 1, dockFolded: false, ...record }))
      }
      const drawWide = (wide: boolean, record: Record<string, unknown> = {}) => {
        vi.stubGlobal('matchMedia', () => ({
          matches: wide,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }))
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
          return { width: this.tagName === 'MAIN' ? MAIN : 0, height: 0 } as DOMRect
        })
        store(record)
        draw({ port: constructsHub().attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      }
      const handle = () => container.querySelector<HTMLElement>('[role="separator"][aria-label="Panel width"]')
      const run = () => container.querySelector<HTMLElement>('aside[aria-label="Run"]')
      const column = () => container.querySelector<HTMLElement>('main > div[data-column="left"]')
      const larger = () =>
        Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
          (b) => b.textContent === 'Larger stage',
        )
      const press = (element: Element | null | undefined, key: string) => {
        act(() => {
          element?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
        })
      }

      beforeEach(() => {
        memory.clear()
        vi.stubGlobal('localStorage', {
          getItem: (key: string) => memory.get(key) ?? null,
          setItem: (key: string, value: string) => {
            memory.set(key, value)
          },
        })
      })
      afterEach(() => {
        vi.restoreAllMocks()
      })

      it('puts the handle Panel width between the columns with the width of the left column as its value', () => {
        drawWide(true)
        expect(column()?.compareDocumentPosition(handle() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(handle()?.compareDocumentPosition(run() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(handle()?.getAttribute('aria-valuenow')).toBe(String(MAIN - 672 - 8))
        expect(handle()?.getAttribute('aria-valuemin')).toBe('320')
        expect(handle()?.getAttribute('aria-valuemax')).toBe(String(MAIN - 360))
      })

      it('makes the run area 672 pixels wide with no panelWidth', () => {
        drawWide(true)
        expect(run()?.style.width).toBe('672px')
      })

      it('sets panelWidth less 16 with ArrowLeft, and gives the rest to the run area', () => {
        drawWide(true)
        press(handle(), 'ArrowLeft')
        expect(stored().panelWidth).toBe(MAIN - 672 - 8 - 16)
        expect(column()?.style.width).toBe(`${String(MAIN - 672 - 8 - 16)}px`)
        expect(run()?.style.width).toBe('')
      })

      it('gives the width of main less 360 with End', () => {
        drawWide(true)
        press(handle(), 'End')
        expect(stored().panelWidth).toBe(MAIN - 360)
      })

      it('removes panelWidth with a double click', () => {
        drawWide(true, { panelWidth: 500 })
        expect(handle()?.getAttribute('aria-valuenow')).toBe('500')
        act(() => {
          handle()?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
        })
        expect('panelWidth' in stored()).toBe(false)
        expect(run()?.style.width).toBe('672px')
      })

      it('keeps a stored panelWidth in the range of the main width', () => {
        drawWide(true, { panelWidth: 5000 })
        expect(handle()?.getAttribute('aria-valuenow')).toBe(String(MAIN - 360))
      })

      it('hides the left column and the handle with Larger stage, and keeps the column mounted', () => {
        drawWide(true)
        const nav = container.querySelector('nav[aria-label="Entities"]')
        expect(larger()?.getAttribute('aria-pressed')).toBe('false')
        act(() => {
          larger()?.click()
        })
        expect(larger()?.getAttribute('aria-pressed')).toBe('true')
        expect(column()?.hidden).toBe(true)
        expect(handle()).toBeNull()
        expect(container.querySelector('nav[aria-label="Entities"]')).toBe(nav)
        expect(run()?.style.width).toBe('')
        expect(stored().largerStage).toBe(true)
        act(() => {
          larger()?.click()
        })
        expect(larger()?.getAttribute('aria-pressed')).toBe('false')
        expect(column()?.hidden).toBe(false)
        expect(handle()).not.toBeNull()
      })

      it('puts Larger stage first in the run area', () => {
        drawWide(true)
        expect(run()?.querySelector('button')?.textContent).toBe('Larger stage')
      })

      it('draws no handle and no button below 1200 pixels, and ignores a stored largerStage and panelWidth', () => {
        drawWide(false, { largerStage: true, panelWidth: 500 })
        expect(handle()).toBeNull()
        expect(larger()).toBeUndefined()
        expect(column()?.hidden).toBe(false)
        expect(run()?.style.width).toBe('')
        expect(column()?.style.width).toBe('')
      })
    })

    it('shows no run area with no part constructs', () => {
      const hub = baseHub()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      expect(container.querySelector('aside')).toBeNull()
      expect(container.querySelector('[role="toolbar"]')).toBeNull()
    })

    it('does not prevent Ctrl+P with no part constructs', () => {
      const hub = baseHub()
      draw({ port: hub.attach({ id: 'screen', kind: 'output' }), input: undefined, views })
      const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true })
      act(() => {
        document.body.dispatchEvent(event)
      })
      expect(event.defaultPrevented).toBe(false)
    })
  })
})

describe('Page and the parts context', () => {
  it('gives the port to PagePartsContext', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const port = Object.assign(basePort(), { bytesUrl: (hash: string) => `/bytes/${hash}` })
    const seen: unknown[] = []
    const Probe = (): null => {
      seen.push(use(PagePartsContext))
      return null
    }
    const table: ViewTable = new Map([[typeId, { ...(appBar as NonNullable<typeof appBar>), view: Probe }]])
    act(() => {
      root.render(
        <Page port={port} input={undefined} views={table} builtInTypes={new Set([typeId])} productViews={noViews} />,
      )
    })
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((value) => value === port)).toBe(true)
    act(() => {
      root.unmount()
    })
    container.remove()
  })
})

describe('the image tabs of the page', () => {
  const screen = useRender()
  const page = imagePage(() => screen.container)
  const submit = vi.fn(() => Promise.resolve({ ok: true as const, seq: 1 }))
  const none: PageProps['productViews'] = { views: new Map(), problems: [], loadFailed: new Set() }

  beforeEach(() => {
    stubStorage()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const draw = (port = imagePort()) => {
    screen.draw(
      <Page
        port={port}
        input={{ submit }}
        views={collectAppViews()}
        builtInTypes={new Set(collectAppViews().keys())}
        productViews={none}
      />,
    )
    return port
  }
  const record = () =>
    JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as {
      tab?: string
      images?: { asset: string; stage?: string }[]
    }
  const without = (port: ReturnType<typeof imagePort>, ...left: (typeof assets)['hero'][]) => {
    act(() => {
      port.set(imageParts({ product: productModel(...left) }))
    })
  }

  it.each(['app bar', 'tool tab', 'stage view'])(
    'keeps the state of a view in the %s after a port change, and runs no mount effect again',
    async (place) => {
      const BAR = 'ct_bar'
      const TOOL = 'ct_tool'
      const type = { 'app bar': BAR, 'tool tab': TOOL, 'stage view': FLIP }[place] as string
      const mounted = vi.fn()
      const Counter = ({ wishem }: ViewProps) => {
        const [count, setCount] = useState(0)
        useEffect(() => {
          mounted()
        }, [])
        return (
          <>
            <button
              type='button'
              data-count=''
              onClick={() => {
                setCount(count + 1)
              }}
            >
              {count}
            </button>
            <button
              type='button'
              data-send=''
              onClick={() => {
                void wishem.send('go')
              }}
            >
              Go
            </button>
          </>
        )
      }
      const views = guardViews(
        new Map([[type, { sidecar: './A.view.json', componentType: type, props: {}, view: Counter }]]),
      )
      const model = workbenchModel()
      const store: Model = {
        ...model,
        definitions: [...model.definitions, ...[BAR, TOOL].map((id) => ({ id, label: id, fields: [] }))],
        entities: [
          ...model.entities,
          { id: 'e_bar', enabled: true, components: [comp('e_bar', BAR)] },
          { id: 'e_tool', enabled: true, components: [comp('e_tool', TOOL)] },
        ],
      }
      const second = vi.fn(() => Promise.resolve({ ok: true as const, seq: 2 }))
      const drawWith = (port: ReturnType<typeof imagePort>, input: InputPort) => {
        screen.draw(<Page port={port} input={input} views={views} builtInTypes={new Set([BAR])} productViews={none} />)
      }
      const find = (name: string) => screen.container.querySelector<HTMLElement>(`[data-${name}]`)
      drawWith(imagePort({ store }), { submit })
      if (place === 'stage view') {
        await page.edit(HERO)
        await page.click(page.rows()[1])
      }
      await page.click(find('count'))
      expect(find('count')?.textContent).toBe('1')
      expect(mounted).toHaveBeenCalledTimes(1)

      submit.mockClear()
      drawWith(imagePort({ store }), { submit: second })
      expect(find('count')?.textContent).toBe('1')
      expect(mounted).toHaveBeenCalledTimes(1)
      await page.click(find('send'))
      expect(second).toHaveBeenCalledTimes(1)
      expect(submit).not.toHaveBeenCalled()
    },
  )

  it('gives no tool tab and no app bar view to a pipeline entity', () => {
    draw()
    expect(page.tabNames()).toEqual(['Game', 'Packages', 'Settings'])
    expect(screen.container.textContent).not.toContain('Choose a file...')
  })

  it('opens the tab of an asset from Edit image, selects it, and gives it the focus', async () => {
    draw()
    await page.edit(HERO)
    expect(page.tabNames()).toEqual(['Game', 'hero', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('hero')
    expect(document.activeElement).toBe(page.tab('hero'))
    expect(page.rows().map((row) => row.textContent.slice(0, 4))).toEqual(['File', 'Flip', 'Resu', 'Earl'])
    expect(page.panel().querySelector('h2')?.textContent).toBe('hero')
    expect(page.panel().querySelector('img')?.getAttribute('src')).toBe(`/bytes/${HERO_HASH}`)
  })

  it('opens the tab of an asset from a double click in Game', async () => {
    draw()
    act(() => {
      page.asset(SHIP)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })
    await act(() => Promise.resolve())
    expect(page.selectedTab()).toBe('ship')
    expect(document.activeElement).toBe(page.tab('ship'))
  })

  it('has one tab for each asset, in the order in which they were opened', async () => {
    draw()
    await page.edit(SHIP)
    await page.edit(HERO)
    await page.edit(SHIP)
    expect(page.tabNames()).toEqual(['Game', 'ship', 'hero', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('ship')
  })

  it('closes a tab with its button, and the tab at its place is selected and has the focus', async () => {
    draw()
    await page.edit(SHIP)
    await page.edit(HERO)
    await page.click(page.tab('ship'))
    await page.click(page.button('Close ship'))
    expect(page.tabNames()).toEqual(['Game', 'hero', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('hero')
    expect(document.activeElement).toBe(page.tab('hero'))
    expect(record().images).toEqual([{ asset: HERO }])
  })

  it('closes the last image tab with Delete, and the tab at its place has the focus', async () => {
    draw()
    await page.edit(HERO)
    act(() => {
      page.tab('hero')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }))
    })
    expect(page.tabNames()).toEqual(['Game', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('Packages')
    expect(document.activeElement).toBe(page.tab('Packages'))
    expect(record().images).toBeUndefined()
  })

  it('closes the tab of an asset that leaves the model, and selects Game', async () => {
    const port = draw()
    await page.edit(SHIP)
    await page.edit(HERO)
    without(port, assets.ship)
    expect(page.tabNames()).toEqual(['Game', 'ship', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('Game')
    expect(record()).toMatchObject({ tab: 'game', images: [{ asset: SHIP }] })
    without(port, assets.ship, assets.hero)
    expect(page.tabNames()).toEqual(['Game', 'ship', 'Packages', 'Settings'])
  })

  it('keeps the selection when another open asset leaves the model', async () => {
    const port = draw()
    await page.edit(SHIP)
    await page.edit(HERO)
    without(port, assets.hero)
    expect(page.selectedTab()).toBe('hero')
    expect(record().images).toEqual([{ asset: HERO }])
  })

  it('keeps the open tabs, the selected tab, and the selected stage over a reload', async () => {
    draw()
    await page.edit(SHIP)
    await page.edit(HERO)
    await page.click(page.rows()[0])
    expect(record()).toMatchObject({ tab: HERO, images: [{ asset: SHIP }, { asset: HERO, stage: stageId('file') }] })
    screen.draw(null)
    draw()
    expect(page.tabNames()).toEqual(['Game', 'ship', 'hero', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('hero')
    expect(page.selectedRow()).toContain('File')
  })

  it('gives no tab to an asset of the record that the model does not have', () => {
    localStorage.setItem(
      LAYOUT_KEY,
      JSON.stringify({ version: 1, tab: 'a_gone', images: [{ asset: 'a_gone' }, { asset: HERO }] }),
    )
    draw()
    expect(page.tabNames()).toEqual(['Game', 'hero', 'Packages', 'Settings'])
    expect(page.selectedTab()).toBe('Game')
    expect(record().images).toEqual([{ asset: HERO }])
  })

  it('keeps the record until the product has a model', () => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, tab: HERO, images: [{ asset: HERO }] }))
    const port = draw(Object.assign(fakeStagePort({}), { bytesUrl: (hash: string) => `/bytes/${hash}` }))
    expect(record()).toEqual({ version: 1, tab: HERO, images: [{ asset: HERO }] })
    act(() => {
      port.set(imageParts())
    })
    expect(page.selectedTab()).toBe('hero')
  })

  it('lists the image tabs that do not fit in the menu More, and keeps the selected one', async () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    const list = names.map((name) => ({
      id: `a_${name}`,
      enabled: true,
      components: [{ ...assets.ship.components[0], id: `c_${name}`, fields: { fld_name: name } }],
    }))
    localStorage.setItem(
      LAYOUT_KEY,
      JSON.stringify({ version: 1, tab: 'a_h', images: list.map(({ id }) => ({ asset: id })) }),
    )
    // Each tab is 100 pixels wide, the button `More` 50, and the column 520.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const width =
        this.tagName !== 'BUTTON' ? 520
        : this.textContent === 'More' ? 50
        : 100
      return DOMRect.fromRect({ width, height: 20 })
    })
    draw(imagePort({ product: productModel(...list) }))
    expect(page.tabNames()).toEqual(['Game', 'h', 'Packages', 'Settings'])
    const more = page.button('More')
    await act(async () => {
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        more?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
      }
      await Promise.resolve()
    })
    expect(Array.from(document.querySelectorAll('[role="menuitem"]'), (item) => item.textContent)).toEqual(
      names.slice(0, -1),
    )
  })
})
