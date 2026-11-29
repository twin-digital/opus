// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { collectViews } from '@thrashplay/wishem-renderer-react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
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

  welcome = (store: unknown) => {
    this.emit('message', JSON.stringify({ t: 'welcome', protocol: 1, status: 'running', seq: 0, state: { store } }))
  }
}

const readSample = (path: string): unknown =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../sample-product/model', path), 'utf8'))
const definition = readSample('definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json')
const entityId = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const typeId = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const fieldId = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const componentId = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'

/** The store of a welcome message, with one entity that has the component Counter. */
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

/** A view with a button that sends one input. */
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

/** A view with a button that sends a custom event. */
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
  })

  const draw = async (table = views) => {
    await act(async () => {
      root.render(
        <ProductPage
          url='ws://example.test/link'
          createSocket={(address) => new FakeWebSocket(address)}
          views={table}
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
      for (let i = 0; i < 20 && FakeWebSocket.instances.length <= index; i += 1) {
        await new Promise((r) => setTimeout(r, 5))
      }
    })
  }

  const status = () => container.querySelector('[role="status"]')?.textContent
  const button = () => container.querySelector('button')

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
        await new Promise((r) => setTimeout(r, 10))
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
})
