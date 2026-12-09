import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import {
  createChannelPair,
  createHub,
  hubInputs,
  openLink,
  serveLink,
  type Port,
  type RemoteLink,
} from '@thrashplay/wishem-hub'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { collectViews, type ViewProps } from './collect-views.js'
import { Renderer, type PortReader } from './Renderer.js'
import type { ViewTools } from './view-tools.js'

const SPRITE = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const IMAGE = 'ct_aaaaaaaa-0000-4000-8000-000000000002'
const F_IMAGE = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const F_HASH = 'fld_aaaaaaaa-0000-4000-8000-000000000012'
const F_TITLE = 'fld_aaaaaaaa-0000-4000-8000-000000000013'
const E1 = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E2 = 'e_aaaaaaaa-0000-4000-8000-000000000022'
const A1 = 'a_aaaaaaaa-0000-4000-8000-000000000031'
const C_SPRITE = 'c_00000000-0000-4000-8000-000000000041'
const C_IMAGE = 'c_00000000-0000-4000-8000-000000000042'
const C_TITLE = 'c_00000000-0000-4000-8000-000000000043'
const H1 = `sha256-${'1'.repeat(64)}`
const H2 = `sha256-${'2'.repeat(64)}`
const ADDRESS_1 = 'ws://127.0.0.1:4747/link'
const ADDRESS_2 = 'ws://127.0.0.1:4748/link'

const inputs = storeInputs()

const model: Model = {
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: F_IMAGE, label: 'image', type: 'string' }] },
    { id: IMAGE, label: 'Image', fields: [{ id: F_HASH, label: 'bytes', type: 'string' }] },
    {
      id: 'ct_aaaaaaaa-0000-4000-8000-000000000003',
      label: 'Note',
      fields: [{ id: F_TITLE, label: 'title', type: 'string' }],
    },
  ],
  entities: [
    { id: E1, enabled: true, components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: { [F_IMAGE]: A1 } }] },
    {
      id: E2,
      enabled: true,
      components: [
        {
          id: C_TITLE,
          type: 'ct_aaaaaaaa-0000-4000-8000-000000000003',
          enabled: true,
          fields: { [F_TITLE]: 'One' },
        },
      ],
    },
  ],
  assets: [
    {
      id: A1,
      enabled: true,
      components: [{ id: C_IMAGE, type: IMAGE, enabled: true, fields: { [F_HASH]: H1 } }],
    },
  ],
}

interface Seen {
  wishem: ViewTools
  hash: unknown
  url: string | undefined
}

const views = (seen: Seen[]) =>
  collectViews(
    {
      './views/Sprite.view.json': { default: { kind: 'react', componentType: SPRITE, props: { image: F_IMAGE } } },
    },
    {
      './views/Sprite.tsx': {
        default: ({ image, wishem }: ViewProps) => {
          const hash = wishem.assetComponent(image as string, IMAGE)?.fields[F_HASH]
          const url = wishem.bytesUrl(hash)
          seen.push({ wishem, hash, url })
          return <span>{`${hash as string}|${String(url)}`}</span>
        },
      },
    },
  )

const startHub = () => {
  const hub = createHub({ subsystems: [createStore({ model })] })
  hub.start()
  return hub
}

interface World {
  output: PortReader
  input: Port
  close: () => void
}

const direct = (): Promise<World> => {
  const hub = startHub()
  return Promise.resolve({
    output: hub.attach({ id: 'screen', kind: 'output' }),
    input: hub.attach({ id: 'tester', kind: 'input' }),
    close: () => undefined,
  })
}

const remote = async (address: string): Promise<World> => {
  const hub = startHub()
  const [client, server] = createChannelPair()
  serveLink(hub, server)
  const link: RemoteLink = await openLink(
    client,
    [
      { id: 'screen', kind: 'output' },
      { id: 'tester', kind: 'input' },
    ],
    { url: address },
  )
  return {
    output: link.ports.screen,
    input: link.ports.tester,
    close: () => {
      link.close()
    },
  }
}

describe.each([
  ['a direct port', direct, false],
  ['a remote port', remote, true],
] as const)('Renderer and the assets with %s', (_name, make, hasUrls) => {
  let container: HTMLDivElement
  let root: Root
  let world: World | undefined

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    world?.close()
    world = undefined
  })

  const urlOf = (hash: string, address = ADDRESS_1) =>
    hasUrls ? `http://${address.slice('ws://'.length, -'/link'.length)}/bytes/${hash}` : 'undefined'

  const start = async (seen: Seen[]) => {
    world = await make(ADDRESS_1)
    const port = world.output
    act(() => {
      root.render(<Renderer port={port} views={views(seen)} />)
    })
    return world
  }

  const setHash = async (input: Port, value: string) => {
    await act(async () => {
      const result = await input.submit(inputs.setField({ component: C_IMAGE, field: F_HASH, value }))
      expect(result.ok).toBe(true)
    })
  }

  it('draws the view again with the new component after a change of only the hash of the asset', async () => {
    const seen: Seen[] = []
    const { input } = await start(seen)
    expect(container.textContent).toBe(`${H1}|${urlOf(H1)}`)

    await setHash(input, H2)

    expect(container.textContent).toBe(`${H2}|${urlOf(H2)}`)
  })

  it('draws the old component after a rewind', async () => {
    const seen: Seen[] = []
    const { input } = await start(seen)
    let before = -1
    await act(async () => {
      const result = await input.submit(inputs.setField({ component: C_IMAGE, field: F_HASH, value: H2 }))
      before = result.ok ? result.seq - 1 : -1
    })
    expect(container.textContent).toBe(`${H2}|${urlOf(H2)}`)

    await act(async () => {
      expect((await input.submit(hubInputs.rewind(before))).ok).toBe(true)
    })

    expect(container.textContent).toBe(`${H1}|${urlOf(H1)}`)
  })

  // A remote port gives a new list of assets for each part, so only a port in the process keeps the object.
  it('gives the same wishem for a part with no change of the assets, with a port in the process', async () => {
    const seen: Seen[] = []
    const { input } = await start(seen)
    const first = seen.at(-1)
    const count = seen.length

    await act(async () => {
      const result = await input.submit(inputs.setField({ component: C_TITLE, field: F_TITLE, value: 'Two' }))
      expect(result.ok).toBe(true)
    })

    expect(seen.length).toBeGreaterThanOrEqual(count)
    expect(container.textContent).toBe(`${H1}|${urlOf(H1)}`)
    if (!hasUrls) {
      expect(seen.at(-1)?.wishem).toBe(first?.wishem)
    }
  })

  it('gives a new wishem and the same bytesUrl for a new list of assets', async () => {
    const seen: Seen[] = []
    const { input } = await start(seen)
    const first = seen.at(-1)

    await setHash(input, H2)

    const last = seen.at(-1)
    expect(last?.wishem).not.toBe(first?.wishem)
    expect(last?.wishem.bytesUrl).toBe(first?.wishem.bytesUrl)
  })

  it('gives a new bytesUrl for a new port that reads the same state', async () => {
    const seen: Seen[] = []
    const table = views(seen)
    world = await make(ADDRESS_1)
    const { output } = world
    act(() => {
      root.render(<Renderer port={output} views={table} />)
    })
    const other: PortReader = {
      read: () => output.read(),
      subscribe: (listener) => output.subscribe(listener),
      bytesUrl: (hash) => `other:${hash}`,
    }
    act(() => {
      root.render(<Renderer port={other} views={table} />)
    })
    expect(container.textContent).toBe(`${H1}|other:${H1}`)
  })

  it('gives a new bytesUrl for a new port', async () => {
    const seen: Seen[] = []
    await start(seen)
    const first = seen.at(-1)
    const other = await make(ADDRESS_2)
    try {
      act(() => {
        root.render(<Renderer port={other.output} views={views(seen)} />)
      })
      const last = seen.at(-1)
      expect(last?.wishem.bytesUrl).not.toBe(first?.wishem.bytesUrl)
      expect(container.textContent).toBe(`${H1}|${urlOf(H1, ADDRESS_2)}`)
    } finally {
      other.close()
    }
  })
})
