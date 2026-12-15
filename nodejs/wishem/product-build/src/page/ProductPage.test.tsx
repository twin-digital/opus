// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { collectViews } from '@thrashplay/wishem-renderer-react'
import type { InputMap, ViewTools } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductPage } from './ProductPage.js'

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

  welcome = (store: unknown, parts: Record<string, unknown> = {}) => {
    this.emit(
      'message',
      JSON.stringify({ t: 'welcome', protocol: 2, status: 'running', seq: 0, state: { store, ...parts } }),
    )
  }
}

const readSample = (path: string): unknown =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../sample-product/model', path), 'utf8'))
const definition = readSample('definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json')
const entityId = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const typeId = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const fieldId = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const componentId = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'

/**
 * The store of a welcome message, with one entity that has the component Counter.
 */
const storeWith = (count: number) => ({
  definitions: [definition],
  entities: [
    {
      id: entityId,
      enabled: true,
      components: [{ id: componentId, type: typeId, enabled: true, fields: { [fieldId]: count } }],
    },
  ],
})

interface CountProps {
  count: number
  wishem: ViewTools
}

/**
 * A view with a button that sends one input.
 */
const Count = ({ count, wishem }: CountProps) => (
  <button
    type='button'
    onClick={() => {
      void wishem.setField('count', count + 1)
    }}
  >
    Count {count}
  </button>
)

/**
 * A view with a button that sends a custom event.
 */
const Generate = ({ wishem }: { count: number; wishem: ViewTools }) => (
  <button
    type='button'
    onClick={() => {
      void wishem.send('generate')
    }}
  >
    Generate
  </button>
)

const sendViews = collectViews(
  {
    './Generate.view.json': {
      default: { kind: 'react', componentType: typeId, props: { count: 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705' } },
    },
  },
  { './Generate.tsx': { default: Generate } },
)

/**
 * A view with a button that sends a direction.
 */
const Move = ({ wishem }: { count: number; wishem: ViewTools }) => (
  <button
    type='button'
    onClick={() => {
      void wishem.send('move', { x: 1, y: 0 })
    }}
  >
    Right
  </button>
)

const moveViews = collectViews(
  {
    './Move.view.json': {
      default: { kind: 'react', componentType: typeId, props: { count: 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705' } },
    },
  },
  { './Move.tsx': { default: Move } },
)

const views = collectViews(
  {
    './Count.view.json': {
      default: { kind: 'react', componentType: typeId, props: { count: 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705' } },
    },
  },
  { './Count.tsx': { default: Count } },
)

describe('ProductPage', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    FakeWebSocket.instances = []
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.unstubAllGlobals()
  })

  const draw = async (table = views, inputMaps?: readonly InputMap[]) => {
    await act(async () => {
      root.render(
        <ProductPage
          url='ws://example.test/link'
          createSocket={(address) => new FakeWebSocket(address)}
          views={table}
          inputMaps={inputMaps}
          firstDelayMs={1}
          maxDelayMs={1}
        />,
      )
      await Promise.resolve()
    })
  }

  const socket = (index: number) => {
    const found = FakeWebSocket.instances.at(index)
    if (!found) {
      throw new Error(`no socket ${String(index)}`)
    }
    return found
  }

  const welcome = async (index: number, count: number) => {
    await act(async () => {
      socket(index).welcome(storeWith(count))
      await Promise.resolve()
    })
  }

  const waitForSocket = async (index: number) => {
    await act(async () => {
      await vi.waitFor(
        () => {
          expect(FakeWebSocket.instances.length).toBeGreaterThan(index)
        },
        { timeout: 2_000, interval: 5 },
      )
    })
  }

  const status = () => container.querySelector('[role="status"]')?.textContent
  const button = () => container.querySelector('button')

  it('shows an error box in the place of a view that throws, and keeps the other views', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Broken = ({ count }: CountProps) => {
      if (count === 13) {
        throw new Error('The count is broken.')
      }
      return <button type='button'>Count {count}</button>
    }
    const table = collectViews(
      { './Broken.view.json': { default: { kind: 'react', componentType: typeId, props: { count: fieldId } } } },
      { './Broken.tsx': { default: Broken } },
    )
    const component = (id: string, count: number) => ({ id, type: typeId, enabled: true, fields: { [fieldId]: count } })
    const components = [component(componentId, 13), component('c_00000000-0000-4000-8000-000000000002', 2)]
    await draw(table)

    await act(async () => {
      socket(0).welcome({ definitions: [definition], entities: [{ id: entityId, enabled: true, components }] })
      await Promise.resolve()
    })

    const box = container.querySelector('[role="group"]')
    expect(box?.getAttribute('aria-label')).toBe('The view Broken.tsx cannot be drawn.')
    expect(box?.textContent).toContain('The count is broken.')
    expect(button()?.textContent).toBe('Count 2')
    expect(container.querySelector('#status')).not.toBeNull()
  })

  it('draws the view again when a field changes after a view error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Broken = ({ count }: CountProps) => {
      if (count === 13) {
        throw new Error('The count is broken.')
      }
      return <button type='button'>Count {count}</button>
    }
    const table = collectViews(
      { './Broken.view.json': { default: { kind: 'react', componentType: typeId, props: { count: fieldId } } } },
      { './Broken.tsx': { default: Broken } },
    )
    await draw(table)
    await welcome(0, 13)
    expect(container.querySelector('[role="group"]')).not.toBeNull()

    await act(async () => {
      socket(0).emit(
        'message',
        JSON.stringify({
          t: 'applied',
          input: { seq: 1, source: 'product-process', type: 'store/set-field' },
          parts: { store: storeWith(14) },
          patches: {},
        }),
      )
      await Promise.resolve()
    })

    expect(container.querySelector('[role="group"]')).toBeNull()
    expect(button()?.textContent).toBe('Count 14')
  })

  it('shows Connecting before the first welcome and draws nothing', async () => {
    await draw()

    expect(status()).toBe('Connecting')
    expect(button()).toBeNull()
  })

  it('opens one link at the given address with one output and one input subsystem', async () => {
    await draw()
    await act(async () => {
      await Promise.resolve()
    })

    expect(socket(0).url).toBe('ws://example.test/link')
    const hello = JSON.parse(socket(0).sent[0] ?? '{}') as { subsystems: { id: string; kind: string }[] }
    expect(hello.subsystems.map(({ kind }) => kind).sort()).toEqual(['input', 'output'])
    expect(new Set(hello.subsystems.map(({ id }) => id)).size).toBe(2)
  })

  it('shows no status text while the link is open and draws the picture', async () => {
    await draw()
    await welcome(0, 3)

    expect(status()).toBe('')
    expect(button()?.textContent).toBe('Count 3')
  })

  it('shows the text of the loss and keeps the last picture', async () => {
    await draw()
    await welcome(0, 3)

    await act(async () => {
      socket(0).emit('close')
      await Promise.resolve()
    })

    expect(status()).toBe('No link. The page tries again.')
    expect(button()?.textContent).toBe('Count 3')
  })

  it('shows the same text when the first attempt fails', async () => {
    await draw()
    await act(async () => {
      socket(0).emit('error')
      socket(0).emit('close')
      await Promise.resolve()
    })

    expect(status()).toBe('No link. The page tries again.')
  })

  it('gives the views the input port', async () => {
    await draw()
    await welcome(0, 3)

    await act(async () => {
      button()?.click()
      await Promise.resolve()
    })

    const submits = socket(0)
      .sent.map(
        (text) =>
          JSON.parse(text) as { t: string; input?: { type: string; payload: { component: string; value: number } } },
      )
      .filter(({ t }) => t === 'submit')
    expect(submits).toHaveLength(1)
    expect(submits[0]?.input?.type).toBe('store/set-field')
    expect(submits[0]?.input?.payload.component).toBe(componentId)
    expect(submits[0]?.input?.payload.value).toBe(4)
  })

  it('submits update/send with the component and the name when a view calls wishem.send', async () => {
    await draw(sendViews)
    await welcome(0, 3)

    await act(async () => {
      button()?.click()
      await Promise.resolve()
    })

    const submits = socket(0)
      .sent.map((text) => JSON.parse(text) as { t: string; input?: { type: string; payload: unknown } })
      .filter(({ t }) => t === 'submit')
    expect(submits).toHaveLength(1)
    expect(submits[0]?.input).toEqual({ type: 'update/send', payload: { component: componentId, name: 'generate' } })
  })

  it('submits update/send with the values when a view calls wishem.send with values', async () => {
    await draw(moveViews)
    await welcome(0, 3)

    await act(async () => {
      button()?.click()
      await Promise.resolve()
    })

    const submits = socket(0)
      .sent.map((text) => JSON.parse(text) as { t: string; input?: { type: string; payload: unknown } })
      .filter(({ t }) => t === 'submit')
    expect(submits).toHaveLength(1)
    expect(submits[0]?.input).toEqual({
      type: 'update/send',
      payload: { component: componentId, name: 'move', values: { x: 1, y: 0 } },
    })
  })

  it('draws the picture of a new welcome after a loss, with no reload', async () => {
    await draw()
    await welcome(0, 3)
    await act(async () => {
      socket(0).emit('close')
      await Promise.resolve()
    })
    await waitForSocket(1)

    await welcome(1, 9)

    expect(status()).toBe('')
    expect(button()?.textContent).toBe('Count 9')
  })

  it('gives each subsystem an ID with the prefix product-page and its own suffix', async () => {
    await draw()
    await act(async () => {
      await Promise.resolve()
    })

    const hello = JSON.parse(socket(0).sent[0] ?? '{}') as { subsystems: { id: string; kind: string }[] }
    const byKind = Object.fromEntries(hello.subsystems.map(({ id, kind }) => [kind, id]))
    expect(byKind.output).toMatch(/^product-page.*-view/)
    expect(byKind.input).toMatch(/^product-page.*-input/)
  })

  it('has the elements root-views and status that the page styles use', async () => {
    await draw()
    await welcome(0, 3)

    expect(container.querySelector('#root-views button')).not.toBeNull()
    expect(container.querySelector('p#status')?.getAttribute('role')).toBe('status')
  })

  it('closes the link of the old address and opens a link at a new address', async () => {
    const createSocket = (address: string) => new FakeWebSocket(address)
    const page = (url: string) => (
      <ProductPage url={url} createSocket={createSocket} views={views} firstDelayMs={1} maxDelayMs={1} />
    )
    await act(async () => {
      root.render(page('ws://example.test/link'))
      await Promise.resolve()
    })
    await welcome(0, 3)

    await act(async () => {
      root.render(
        <ProductPage
          url='ws://other.test/link'
          createSocket={createSocket}
          views={views}
          firstDelayMs={1}
          maxDelayMs={1}
        />,
      )
      await Promise.resolve()
    })
    await waitForSocket(1)

    expect(socket(0).readyState).toBe(3)
    expect(socket(1).url).toBe('ws://other.test/link')
  })

  it('writes the refusal of the hub to the console, one time', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await draw()
      await act(async () => {
        await Promise.resolve()
        socket(0).emit(
          'message',
          JSON.stringify({ t: 'refused', reason: 'version', message: 'Not supported.', supported: [2] }),
        )
        await Promise.resolve()
      })
      await act(async () => {
        await vi.waitFor(() => {
          expect(spy).toHaveBeenCalled()
        })
      })

      expect(spy).toHaveBeenCalledWith('wishem: the hub refused the link (version). Not supported.')
    } finally {
      spy.mockRestore()
    }
  })

  it('has a status element with the role status', async () => {
    await draw()

    expect(container.querySelector('p[role="status"]')).not.toBeNull()
  })

  it('closes the link when the page unmounts', async () => {
    await draw()
    await welcome(0, 3)

    act(() => {
      root.unmount()
    })

    expect(socket(0).readyState).toBe(3)
    root = createRoot(container)
  })

  describe('the start control', () => {
    const paused = (ticks: number) => ({ time: { now: ticks * 500, ticks, running: false }, update: { fault: null } })
    const running = (ticks: number) => ({ time: { now: ticks * 500, ticks, running: true }, update: { fault: null } })

    interface Sent {
      t: string
      request: number
      subsystem: string
      input?: { type: string; payload: unknown }
    }

    const joined = async (parts: Record<string, unknown>, count = 0, extraStore: Record<string, unknown> = {}) => {
      await act(async () => {
        socket(0).welcome({ ...storeWith(count), ...extraStore }, parts)
        await Promise.resolve()
      })
    }

    const cover = () => container.querySelector('.start-cover')
    const start = () => container.querySelector<HTMLButtonElement>('#start')
    const rootViews = () => container.querySelector<HTMLElement>('#root-views')

    const submits = () =>
      socket(0)
        .sent.map((text) => JSON.parse(text) as Sent)
        .filter(({ t }) => t === 'submit')

    const reply = async (message: unknown) => {
      await act(async () => {
        socket(0).emit('message', JSON.stringify(message))
        await Promise.resolve()
      })
    }

    const appliedRunning = () =>
      reply({
        t: 'applied',
        input: { seq: 1, source: 'product-process', type: 'time/set-running', payload: { running: true } },
        parts: running(1),
        patches: {},
      })

    const click = async () => {
      await act(async () => {
        start()?.click()
        await Promise.resolve()
      })
    }

    it('shows no cover while connecting', async () => {
      await draw()

      expect(cover()).toBeNull()
      expect(status()).toBe('Connecting')
    })

    it('shows no cover while the time runs', async () => {
      await draw()
      await joined(running(4))

      expect(cover()).toBeNull()
      expect(start()).toBeNull()
      expect(rootViews()?.hasAttribute('inert')).toBe(false)
    })

    it('default-prevents a mousedown on the cover so the button keeps the focus', async () => {
      await draw()
      await joined(paused(0))

      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      await act(async () => {
        cover()?.dispatchEvent(event)
        await Promise.resolve()
      })

      expect(event.defaultPrevented).toBe(true)
    })

    it('shows Start with 0 ticks next to the first picture', async () => {
      await draw()
      await joined(paused(0))

      expect(start()?.textContent).toBe('Start')
      expect(container.querySelector('#root-views button')?.textContent).toBe('Count 0')
    })

    it('shows Resume with ticks and the count of the hub, with no new game', async () => {
      await draw()
      await joined(paused(7), 7)

      expect(start()?.textContent).toBe('Resume')
      expect(container.querySelector('#root-views button')?.textContent).toBe('Count 7')
    })

    it('shows no cover for a store with a game-over field while the time runs', async () => {
      await draw()
      await joined(running(12), 3, { gameOver: true })

      expect(cover()).toBeNull()
    })

    it('shows no cover when the welcome holds only the part store', async () => {
      await draw()
      await welcome(0, 3)

      expect(cover()).toBeNull()
      expect(rootViews()?.hasAttribute('inert')).toBe(false)
    })

    it('gives the button the focus when the cover shows', async () => {
      await draw()
      await joined(paused(0))

      expect(document.activeElement).toBe(start())
    })

    it('makes the button the first stop of the Tab key', async () => {
      await draw()
      await joined(paused(0))

      const first = container.querySelector('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      expect(first).toBe(start())
    })

    it('sets inert on the views while the cover shows and removes it with the cover', async () => {
      await draw()
      await joined(paused(0))
      expect(rootViews()?.hasAttribute('inert')).toBe(true)

      await appliedRunning()

      expect(rootViews()?.hasAttribute('inert')).toBe(false)
      expect(cover()).toBeNull()
    })

    it('moves the focus to the views when the cover goes', async () => {
      await draw()
      await joined(paused(0))

      await appliedRunning()

      expect(document.activeElement).toBe(rootViews())
    })

    it('sends time/set-running with true on a click and disables the button', async () => {
      await draw()
      await joined(paused(0))

      await click()

      expect(submits()).toHaveLength(1)
      expect(submits()[0]?.input).toEqual({ type: 'time/set-running', payload: { running: true } })
      expect(submits()[0]?.subsystem).toMatch(/^product-page-[0-9a-f]{16}-input$/)
      expect(start()?.disabled).toBe(true)
    })

    it('sends one input for a double click', async () => {
      await draw()
      await joined(paused(0))

      await act(async () => {
        start()?.click()
        start()?.click()
        await Promise.resolve()
      })
      await click()

      expect(submits()).toHaveLength(1)
    })

    it('shows the text of a refusal with the first problem and enables the button', async () => {
      await draw()
      await joined(paused(0))
      await click()

      await reply({
        t: 'result',
        request: submits()[0]?.request,
        result: { ok: false, reason: 'invalid', problems: [{ message: 'boom' }] },
      })

      expect(status()).toBe('The game did not start: boom')
      expect(start()?.disabled).toBe(false)
    })

    it('shows the reason when the refusal has no problem', async () => {
      await draw()
      await joined(paused(0))
      await click()

      await reply({
        t: 'result',
        request: submits()[0]?.request,
        result: { ok: false, reason: 'not-running', problems: [] },
      })

      expect(status()).toBe('The game did not start: not-running')
    })

    it('shows the fault text and no cover', async () => {
      await draw()
      await joined({ time: { now: 500, ticks: 1, running: false }, update: { fault: { script: 'count', seq: 3 } } })

      expect(cover()).toBeNull()
      expect(status()).toBe('The game stopped because a script failed. See the terminal of run.mjs.')
    })

    it('names the log of the page address in the fault text, as text and not as HTML', async () => {
      vi.stubGlobal('location', { search: '?log=C%3A%5CUsers%5Cana%5C%3Cb%3Egame.log' })
      await draw()
      await joined({ time: { now: 500, ticks: 1, running: false }, update: { fault: { script: 'count', seq: 3 } } })

      expect(cover()).toBeNull()
      expect(status()).toBe('The game stopped because a script failed. See the log: C:\\Users\\ana\\<b>game.log')
      expect(container.querySelector('b')).toBeNull()
    })

    it('shows no cover and the text of the link when the link of a paused page goes down', async () => {
      await draw()
      await joined(paused(0))

      await act(async () => {
        socket(0).emit('close')
        await Promise.resolve()
      })

      expect(cover()).toBeNull()
      expect(status()).toBe('No link. The page tries again.')
    })

    const inputMaps: readonly InputMap[] = [
      {
        componentType: typeId,
        event: 'player-input',
        actions: {
          move: {
            direction: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] },
          },
        },
      },
    ]

    /**
     * Sends a key event to the element that has the focus.
     */
    const key = async (type: 'keydown' | 'keyup', code: string) => {
      await act(async () => {
        document.activeElement?.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }))
        await Promise.resolve()
      })
    }

    const sent = (moveX: number, moveY: number) => ({
      type: 'update/send',
      payload: { component: componentId, name: 'player-input', values: { moveX, moveY } },
    })

    const inputs = () => submits().map(({ input }) => input)

    it('sends the keys of an input map after Start, with no click', async () => {
      await draw(views, inputMaps)
      await joined(paused(0))
      await appliedRunning()

      await key('keydown', 'ArrowRight')
      await key('keyup', 'ArrowRight')

      expect(inputs()).toEqual([sent(1, 0), sent(0, 0)])
    })

    it('sends no key while the cover shows', async () => {
      await draw(views, inputMaps)
      await joined(paused(0))

      await key('keydown', 'ArrowRight')
      await key('keyup', 'ArrowRight')

      expect(inputs()).toEqual([])
    })

    it('sends the released values one time when the time pauses', async () => {
      await draw(views, inputMaps)
      await joined(paused(0))
      await appliedRunning()
      await key('keydown', 'ArrowRight')
      await key('keydown', 'ArrowUp')

      await reply({
        t: 'applied',
        input: { seq: 2, source: 'product-process', type: 'time/set-running', payload: { running: false } },
        parts: paused(2),
        patches: {},
      })

      expect(document.activeElement).toBe(start())
      expect(inputs().slice(2)).toEqual([sent(0, 0)])
    })

    it('takes no key with no input map', async () => {
      await draw()
      await joined(paused(0))
      await appliedRunning()

      const event = new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true, cancelable: true })
      await act(async () => {
        rootViews()?.dispatchEvent(event)
        await Promise.resolve()
      })

      expect(event.defaultPrevented).toBe(false)
      expect(inputs()).toEqual([])
    })

    it('does not give the key events of the button to a listener on window', async () => {
      const seen: string[] = []
      const listener = (event: KeyboardEvent) => {
        seen.push(event.type)
      }
      window.addEventListener('keydown', listener)
      window.addEventListener('keyup', listener)
      try {
        await draw()
        await joined(paused(0))
        expect(start()).not.toBeNull()

        await act(async () => {
          for (const type of ['keydown', 'keyup']) {
            start()?.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', bubbles: true }))
          }
          await Promise.resolve()
        })

        expect(seen).toEqual([])
      } finally {
        window.removeEventListener('keydown', listener)
        window.removeEventListener('keyup', listener)
      }
    })
  })
})
