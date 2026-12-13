import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { collectViews, type ViewProps, type ViewTable, type ViewTools } from '@thrashplay/wishem-renderer-react'
import { Component, type ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  private readonly handlers = new Map<string, ((event: { data?: unknown }) => void)[]>()

  readonly url: string
  readyState = 0
  readonly sent: string[] = []

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
    queueMicrotask(() => {
      this.readyState = 1
      this.emit('open')
    })
  }

  addEventListener = (type: string, handler: (event: { data?: unknown }) => void) => {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler])
  }

  send = (data: string) => {
    this.sent.push(data)
  }

  close = () => {
    this.readyState = 3
  }

  emit = (type: string, data?: string) => {
    this.handlers.get(type)?.forEach((handler) => {
      handler({ data })
    })
  }

  welcome = (store: unknown) => {
    this.emit('message', JSON.stringify({ t: 'welcome', protocol: 2, status: 'running', seq: 0, state: { store } }))
  }
}

const modelFolder = resolve(import.meta.dirname, '../../workbench/model')
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(modelFolder, path), 'utf8'))
const baseModel = {
  definitions: [readJson('definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json')],
  entities: (readJson('state.json') as { entities: unknown[] }).entities,
}

describe('workbench page', () => {
  let fetchMock: Mock<() => Promise<Response>>

  // Transforms the page modules once, so no test pays the cold import (up to 2.5 s alone).
  beforeAll(async () => {
    document.body.innerHTML = ''
    await import('./main.js')
  }, 60_000)

  beforeEach(() => {
    vi.resetModules()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    fetchMock = vi.fn(() => Promise.resolve(new Response('', { status: 404 })))
    vi.stubGlobal('fetch', fetchMock)
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    document.body.innerHTML = '<div id="root"></div>'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.doUnmock('./views.js')
    vi.doUnmock('./tools/project-views.js')
    vi.doUnmock('./hot.js')
    vi.doUnmock('./Page.js')
    vi.restoreAllMocks()
  })

  it('shows the zero state in a main element and no app bar before the welcome message', async () => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(document.querySelector('main')?.textContent).toContain('Nothing to show yet.')
    })
    expect(document.querySelector('header')).toBeNull()
  })

  it('shows the app bar after the welcome message with the base workbench model', async () => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(baseModel)
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    })
    expect(document.querySelector('main')?.textContent).toContain('Nothing to show yet.')
  })

  it('gives the app bar no tool tab, because its type has a built-in view', async () => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(baseModel)
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    })
    const tabs = document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]')
    expect(Array.from(tabs, (tab) => tab.textContent)).toEqual(['Game', 'Packages', 'Settings'])
  })

  it('draws the new title after a second welcome message on a new link', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(baseModel)
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    })
    FakeWebSocket.instances[0]?.emit('close')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(2)
    })
    const entities = baseModel.entities as { components: { type: string; fields: Record<string, unknown> }[] }[]
    const renamed = entities.map((entity) => ({
      ...entity,
      components: entity.components.map((component) =>
        component.type === 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34' ?
          { ...component, fields: { 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62': 'Second' } }
        : component,
      ),
    }))
    FakeWebSocket.instances[1]?.welcome({ ...baseModel, entities: renamed })
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Second.')
    })
  })

  it('opens the new link with the same two subsystem IDs', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(baseModel)
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    })
    FakeWebSocket.instances[0]?.emit('close')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(2)
    })
    const ids = FakeWebSocket.instances.map((socket) =>
      (JSON.parse(socket.sent[0] ?? '{}') as { subsystems: { id: string }[] }).subsystems.map(({ id }) => id),
    )
    expect(ids[1]).toEqual(ids[0])
    expect(ids[0]).toHaveLength(2)
  })

  it('gives the input port of the new link to the views', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const captured: { tools?: ViewTools<{ title: string }> } = {}
    const latest = () => captured.tools
    vi.doMock('./views.js', async () => {
      const { collectAppViews } = await vi.importActual<typeof import('./views.js')>('./views.js')
      const table = collectAppViews()
      const Capture = (props: ViewProps) => {
        captured.tools = props.wishem
        return null
      }
      return {
        collectAppViews: () => new Map([...table].map(([id, entry]) => [id, { ...entry, view: Capture }] as const)),
      }
    })
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(baseModel)
    FakeWebSocket.instances[0]?.emit('close')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(2)
    })
    const second = FakeWebSocket.instances[1]
    captured.tools = undefined
    second.welcome(baseModel)
    await vi.waitFor(() => {
      expect(latest()).toBeDefined()
    })
    const sentBefore = second.sent.length
    void latest()?.setField('title', 'Renamed')
    await vi.waitFor(() => {
      expect(second.sent.length).toBeGreaterThan(sentBefore)
    })
    const hello = JSON.parse(second.sent[0]) as { subsystems: { id: string; kind: string }[] }
    const inputId = hello.subsystems.find(({ kind }) => kind === 'input')?.id
    expect(inputId).toMatch(/^page-[0-9a-f]+-input$/)
    const messages = second.sent.slice(sentBefore).map((text) => JSON.parse(text) as { t?: string; subsystem?: string })
    expect(messages.filter(({ t }) => t === 'submit').map(({ subsystem }) => subsystem)).toContain(inputId)
    expect(FakeWebSocket.instances[0]?.sent).toHaveLength(1)
  })

  it('opens the link at the address of the page', async () => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    expect(FakeWebSocket.instances[0]?.url).toBe(`ws://${window.location.host}/link`)
  })

  it('writes the error and draws no view when a view file is not correct', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.doMock('./views.js', async () => {
      const { ViewCollectionError } = await import('@thrashplay/wishem-renderer-react')
      return {
        collectAppViews: () => {
          throw new ViewCollectionError('wishem: the sidecar Bad.view.json has no view file Bad.tsx.', [
            'Bad.view.json',
          ])
        },
      }
    })

    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(baseModel)
    await vi.waitFor(() => {
      expect(document.querySelector('main')?.textContent).toContain('Nothing to show yet.')
    })

    expect(error).toHaveBeenCalledExactlyOnceWith('wishem: the sidecar Bad.view.json has no view file Bad.tsx.')
    expect(document.querySelector('header')).toBeNull()
  })

  it('throws an error that is not a view collection error', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.doMock('./views.js', () => ({
      collectAppViews: () => {
        throw new Error('boom')
      },
    }))

    await expect(import('./main.js')).rejects.toThrow('boom')

    expect(error).not.toHaveBeenCalled()
    expect(FakeWebSocket.instances).toHaveLength(0)
  })

  it('fetches the list of the product views at the start', async () => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/@wishem/product-views.json')
    })
  })

  it('renders the zero state and opens the link while the list of the product views is not loaded', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined))
    await import('./main.js')
    await vi.waitFor(() => {
      expect(document.querySelector('main')?.textContent).toContain('Nothing to show yet.')
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
  })

  it('shows the run area when the workbench has a construct list, with views that are not correct', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fetchMock.mockImplementation(() => Promise.resolve(new Response('{"views":3}', { status: 200 })))
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.emit(
      'message',
      JSON.stringify({
        t: 'welcome',
        protocol: 2,
        status: 'running',
        seq: 0,
        state: { store: baseModel, constructs: { constructs: {} } },
      }),
    )
    await vi.waitFor(() => {
      expect(document.querySelector('aside[aria-label="Run"]')).not.toBeNull()
    })
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull()
  })
})

const CT_APPBAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const CT_NOTE = 'ct_7e1d2c3b-4a59-4687-8a90-b1c2d3e4f506'
const FLD_NOTE = 'fld_7e1d2c3b-4a59-4687-8a90-b1c2d3e4f507'
interface TestEntity {
  id: string
  enabled: boolean
  components: { id: string; type: string; enabled: boolean; fields: Record<string, unknown> }[]
}
const noteModel = {
  definitions: [
    ...baseModel.definitions,
    { id: CT_NOTE, label: 'Note', fields: [{ id: FLD_NOTE, label: 'text', type: 'string' }] },
  ],
  entities: [
    ...(baseModel.entities as TestEntity[]),
    {
      id: 'e_7e1d2c3b-4a59-4687-8a90-b1c2d3e4f508',
      enabled: true,
      components: [
        {
          id: 'c_7e1d2c3b-4a59-4687-8a90-b1c2d3e4f509',
          type: CT_NOTE,
          enabled: true,
          fields: { [FLD_NOTE]: 'First note' },
        },
      ],
    },
  ],
}

const projectTable = (name: string, type: string, props: Record<string, string>, view: (p: ViewProps) => unknown) =>
  collectViews(
    { [`./${name}.view.json`]: { default: { kind: 'react', componentType: type, props } } },
    { [`./${name}.tsx`]: { default: view } },
  )

/**
 * Mocks the loader of the project views; the test calls `resolve` to end the load.
 */
const mockProject = (views: ViewTable, failed: ReadonlySet<string> = new Set()) => {
  let resolve: () => void = () => undefined
  const loaded = new Promise<void>((done) => {
    resolve = done
  })
  vi.doMock('./tools/project-views.js', () => ({
    loadProjectViews: async () => {
      await loaded
      return { views, failed }
    },
  }))
  return resolve
}

describe('workbench page with project views', () => {
  beforeEach(() => {
    vi.resetModules()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('', { status: 404 }))),
    )
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    document.body.innerHTML = '<div id="root"></div>'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.doUnmock('./tools/project-views.js')
    vi.doUnmock('./hot.js')
    vi.doUnmock('./Page.js')
    vi.restoreAllMocks()
  })

  const start = async (model: unknown = noteModel) => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.welcome(model)
  }

  const noteView = ({ text }: ViewProps) => <p data-note>{`note:${typeof text === 'string' ? text : ''}`}</p>

  it('draws the view of the project list, and keeps the built-in view of another type', async () => {
    const end = mockProject(projectTable('Note', CT_NOTE, { text: FLD_NOTE }, noteView))
    await start()
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    })
    expect(document.querySelector('[data-note]')).toBeNull()
    end()
    await vi.waitFor(() => {
      expect(document.querySelector('[data-note]')?.textContent).toBe('note:First note')
    })
    expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
  })

  it('draws a project view in the place of the built-in view of its type, with no error', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const end = mockProject(projectTable('AppBar', CT_APPBAR, {}, () => <p data-bar>Project bar</p>))
    await start()
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    })
    end()
    await vi.waitFor(() => {
      expect(document.querySelector('[data-bar]')?.textContent).toBe('Project bar')
    })
    expect(document.querySelector('header h1')).toBeNull()
    expect(error).not.toHaveBeenCalled()
  })

  it('keeps the state of a built-in view when the project views arrive', async () => {
    const end = mockProject(projectTable('Note', CT_NOTE, { text: FLD_NOTE }, noteView))
    await start()
    await vi.waitFor(() => {
      expect(document.querySelector<HTMLButtonElement>('button[title="Change the title"]')).not.toBeNull()
    })
    document.querySelector<HTMLButtonElement>('button[title="Change the title"]')?.click()
    await vi.waitFor(() => {
      expect(document.querySelector('input[aria-label="Title"]')).not.toBeNull()
    })
    const field = document.querySelector('input[aria-label="Title"]')
    end()
    await vi.waitFor(() => {
      expect(document.querySelector('[data-note]')).not.toBeNull()
    })
    expect(document.querySelector('input[aria-label="Title"]')).toBe(field)
  })

  it('announces a view that cannot be drawn once, and not again while it stays broken', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = () => {
      throw new Error('The note is broken.')
    }
    const end = mockProject(projectTable('Note', CT_NOTE, { text: FLD_NOTE }, broken))
    await start()
    end()
    await vi.waitFor(() => {
      expect(document.querySelector('[role="status"].sr-only')?.textContent).toBe('The view Note.tsx cannot be drawn.')
    })
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    FakeWebSocket.instances[0]?.emit('close')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(2)
    })
    FakeWebSocket.instances[1]?.welcome({
      ...noteModel,
      entities: noteModel.entities.map((entity) => ({
        ...entity,
        components: entity.components.map((c) =>
          c.type === CT_APPBAR ? { ...c, fields: { 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62': 'Again' } } : c,
        ),
      })),
    })
    await vi.waitFor(() => {
      expect(document.querySelector('header h1')?.textContent).toBe('Again.')
    })
    expect(document.querySelectorAll('[role="status"].sr-only')).toHaveLength(1)
    expect(document.querySelectorAll('[role="status"].sr-only p')).toHaveLength(1)
    expect(document.querySelector('[role="status"].sr-only')?.textContent).toBe('The view Note.tsx cannot be drawn.')
    expect(document.querySelector('[role="status"].sr-only')?.className).toContain('sr-only')
  })

  it('drops the error that the guard reported, and logs another caught error', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const guarded = new Error('The note is broken.')
    const other = new Error('Other boundary.')
    const broken = () => {
      throw guarded
    }
    const end = mockProject(projectTable('Note', CT_NOTE, { text: FLD_NOTE }, broken))
    await start()
    end()
    await vi.waitFor(() => {
      expect(error).toHaveBeenCalledWith('wishem: the view Note.tsx failed: The note is broken.')
    })
    expect(error.mock.calls.some((call) => call.includes(guarded))).toBe(false)

    class Catch extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false }
      static getDerivedStateFromError() {
        return { failed: true }
      }
      render() {
        return this.state.failed ? <p>caught</p> : this.props.children
      }
    }
    vi.resetModules()
    FakeWebSocket.instances = []
    document.body.innerHTML = '<div id="root"></div>'
    vi.doMock('./Page.js', () => ({
      Page: () => (
        <Catch>
          <Thrower />
        </Catch>
      ),
    }))
    const Thrower = (): never => {
      throw other
    }
    await import('./main.js')
    await vi.waitFor(() => {
      expect(error.mock.calls.some((call) => call.includes(other))).toBe(true)
    })
  })

  it('reloads the page for an update of a failed path, and for no other path', async () => {
    let listener: ((paths: readonly string[]) => void) | undefined
    vi.doMock('./hot.js', () => ({
      onAfterUpdate: (next: (paths: readonly string[]) => void) => {
        listener = next
      },
      startFastRefresh: () => Promise.resolve(),
    }))
    const reload = vi.fn()
    vi.stubGlobal('location', {
      host: window.location.host,
      hostname: window.location.hostname,
      protocol: window.location.protocol,
      reload,
    })
    const end = mockProject(
      projectTable('Note', CT_NOTE, { text: FLD_NOTE }, noteView),
      new Set(['/@fs/p/Note.tsx', '/@fs/p/Note.view.json']),
    )
    await start()
    end()
    await vi.waitFor(() => {
      expect(document.querySelector('[data-note]')).not.toBeNull()
    })
    expect(listener).toBeDefined()
    listener?.(['/@fs/p/Other.tsx'])
    expect(reload).not.toHaveBeenCalled()
    listener?.(['/@fs/p/Other.tsx', '/@fs/p/Note.tsx?t=17'])
    expect(reload).toHaveBeenCalledOnce()
  })
})

describe('workbench page with a product view that throws', () => {
  beforeEach(() => {
    vi.resetModules()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('', { status: 404 }))),
    )
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    document.body.innerHTML = '<div id="root"></div>'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.doUnmock('./tools/product-views.js')
    vi.doUnmock('./tools/project-views.js')
    vi.doUnmock('./hot.js')
    vi.restoreAllMocks()
  })

  it('shows the error box on the stage, keeps the page, and does not load again when the file changes', async () => {
    let listener: ((paths: readonly string[]) => void) | undefined
    vi.doMock('./hot.js', () => ({
      onAfterUpdate: (next: (paths: readonly string[]) => void) => {
        listener = next
      },
      startFastRefresh: () => Promise.resolve(),
    }))
    const reload = vi.fn()
    vi.stubGlobal('location', {
      host: window.location.host,
      hostname: window.location.hostname,
      protocol: window.location.protocol,
      reload,
    })
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = () => {
      throw new Error('The note is broken.')
    }
    const views = projectTable('Note', CT_NOTE, { text: FLD_NOTE }, broken)
    vi.doMock('./tools/product-views.js', () => ({
      loadProductViews: () => Promise.resolve({ views, problems: [], loadFailed: new Set<string>() }),
    }))

    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.emit(
      'message',
      JSON.stringify({
        t: 'welcome',
        protocol: 2,
        status: 'running',
        seq: 0,
        state: {
          store: baseModel,
          constructs: { constructs: { play: { status: 'running', link: 'ws://play', startSeq: 1 } } },
        },
      }),
    )
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(2)
    })
    FakeWebSocket.instances[1]?.welcome(noteModel)

    await vi.waitFor(() => {
      expect(document.querySelector('[aria-label="Stage"] [role="group"]')?.getAttribute('aria-label')).toBe(
        'The view Note.tsx cannot be drawn.',
      )
    })
    expect(document.querySelector('header h1')?.textContent).toBe('Wishem.')
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull()
    await vi.waitFor(() => {
      expect(document.querySelector('[role="status"].sr-only')?.textContent).toBe('The view Note.tsx cannot be drawn.')
    })
    expect(error).toHaveBeenCalledExactlyOnceWith('wishem: the view Note.tsx failed: The note is broken.')

    listener?.(['/@fs/p/Note.tsx?t=17'])
    expect(reload).not.toHaveBeenCalled()
  })

  const welcomePlay = async (problems: boolean) => {
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.emit(
      'message',
      JSON.stringify({
        t: 'welcome',
        protocol: 2,
        status: 'running',
        seq: 0,
        state: {
          store: baseModel,
          ...(problems ? { problems: {} } : {}),
          constructs: { constructs: { play: { status: 'running', link: 'ws://play', startSeq: 1 } } },
        },
      }),
    )
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(2)
    })
    FakeWebSocket.instances[1]?.welcome(noteModel)
  }

  const tableText = () => document.querySelector('[role="tabpanel"] tbody')?.textContent ?? ''

  it('shows a row in the panel for a product view that throws', async () => {
    vi.doMock('./hot.js', () => ({ onAfterUpdate: () => undefined, startFastRefresh: () => Promise.resolve() }))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = () => {
      throw new Error('The note is broken.\nSecond line.')
    }
    const views = projectTable('Note', CT_NOTE, { text: FLD_NOTE }, broken)
    vi.doMock('./tools/product-views.js', () => ({
      loadProductViews: () => Promise.resolve({ views, problems: [], loadFailed: new Set<string>() }),
    }))
    await welcomePlay(true)
    await vi.waitFor(() => {
      expect(tableText()).toContain('The note is broken.')
    })
    expect(tableText()).toContain('Note.tsx')
    expect(tableText()).not.toContain('Second line.')
  })

  it('shows no row for a workbench view that throws', async () => {
    vi.doMock('./hot.js', () => ({ onAfterUpdate: () => undefined, startFastRefresh: () => Promise.resolve() }))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = () => {
      throw new Error('The note is broken.')
    }
    vi.doMock('./tools/project-views.js', () => ({
      loadProjectViews: () =>
        Promise.resolve({
          views: projectTable('Note', CT_NOTE, { text: FLD_NOTE }, broken),
          failed: new Set<string>(),
        }),
    }))
    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    FakeWebSocket.instances[0]?.emit(
      'message',
      JSON.stringify({
        t: 'welcome',
        protocol: 2,
        status: 'running',
        seq: 0,
        state: { store: noteModel, problems: {} },
      }),
    )
    await vi.waitFor(() => {
      expect(document.querySelector('[role="group"][aria-label="The view Note.tsx cannot be drawn."]')).not.toBeNull()
    })
    await vi.waitFor(() => {
      expect(document.querySelector('[role="status"].sr-only')?.textContent).toBe('The view Note.tsx cannot be drawn.')
    })
    const dockTab = document.querySelector('[role="tablist"][aria-label="Dock"] [role="tab"]')
    const panel = document.querySelector(`[role="tabpanel"][aria-labelledby="${dockTab?.id ?? ''}"]`)
    expect(panel?.textContent).toContain('No problems.')
  })

  it('reloads the page for a changed path in loadFailed, and for no other path', async () => {
    let listener: ((paths: readonly string[]) => void) | undefined
    vi.doMock('./hot.js', () => ({
      onAfterUpdate: (next: (paths: readonly string[]) => void) => {
        listener = next
      },
      startFastRefresh: () => Promise.resolve(),
    }))
    const reload = vi.fn()
    vi.stubGlobal('location', {
      host: window.location.host,
      hostname: window.location.hostname,
      protocol: window.location.protocol,
      reload,
    })
    const loadProductViews = vi.fn(() =>
      Promise.resolve({
        views: new Map(),
        problems: [],
        loadFailed: new Set(['/@fs/p/Count.tsx']),
      }),
    )
    vi.doMock('./tools/product-views.js', () => ({ loadProductViews }))
    await import('./main.js')
    await vi.waitFor(() => {
      expect(loadProductViews).toHaveBeenCalledOnce()
    })
    await vi.waitFor(() => {
      expect(listener).toBeDefined()
    })
    await loadProductViews.mock.results[0]?.value
    await Promise.resolve()
    listener?.(['/@fs/p/Other.tsx'])
    expect(reload).not.toHaveBeenCalled()
    listener?.(['/@fs/p/Other.tsx', '/@fs/p/Count.tsx?t=17'])
    expect(reload).toHaveBeenCalledOnce()
  })

  it('loads the views of the product and of the project after Fast Refresh starts', async () => {
    let started: () => void = () => undefined
    vi.doMock('./hot.js', () => ({
      onAfterUpdate: () => undefined,
      startFastRefresh: () =>
        new Promise<void>((done) => {
          started = done
        }),
    }))
    const loadProductViews = vi.fn(() =>
      Promise.resolve({ views: new Map(), problems: [], loadFailed: new Set<string>() }),
    )
    const loadProjectViews = vi.fn(() => Promise.resolve({ views: new Map(), failed: new Set() }))
    vi.doMock('./tools/product-views.js', () => ({ loadProductViews }))
    vi.doMock('./tools/project-views.js', () => ({ loadProjectViews }))

    await import('./main.js')
    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1)
    })
    expect(loadProductViews).not.toHaveBeenCalled()
    expect(loadProjectViews).not.toHaveBeenCalled()
    started()
    await vi.waitFor(() => {
      expect(loadProductViews).toHaveBeenCalledOnce()
      expect(loadProjectViews).toHaveBeenCalledOnce()
    })
  })
})
