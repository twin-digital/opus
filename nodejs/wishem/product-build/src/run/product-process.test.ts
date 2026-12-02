// @vitest-environment node
import { createServer } from 'node:net'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { TIME_ID } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { ModelError } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { HubEvent, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { RING, RING2, RING2_HASH, RING_HASH } from './asset-product.js'
import { makeFixtureBuild } from './fixture-build.js'
import { startProductProcess } from './product-process.js'
import type { ProductProcess } from './product-process.js'

const TEST_MS = 30_000
const WAIT_MS = 10_000

const started: ProductProcess[] = []
const folders: string[] = []
const links: RemoteLink[] = []

afterEach(async () => {
  for (const link of links.splice(0)) {
    link.close()
  }
  await Promise.all(started.splice(0).map((product) => product.close()))
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const build = async (options: Parameters<typeof makeFixtureBuild>[0] = {}) => {
  const root = await makeFixtureBuild(options)
  folders.push(root)
  return root
}

const start = async (root: string, options: Partial<Parameters<typeof startProductProcess>[0]> = {}) => {
  const lines: string[] = []
  const product = await startProductProcess({
    root,
    port: 0,
    log: (line) => lines.push(line),
    ...options,
  })
  started.push(product)
  return { product, lines }
}

const until = async (check: () => boolean, describeState: () => string, ms = WAIT_MS) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${describeState()}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

const connect = async (product: ProductProcess) => {
  const link = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [
    { id: 'viewer', kind: 'output' },
  ])
  links.push(link)
  return link
}

const portOf = (url: string) => Number(new URL(url).port)

const isFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => {
      resolve(false)
    })
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolve(true)
      })
    })
  })

describe('startProductProcess', () => {
  it('prints the lines of the product', { timeout: TEST_MS }, async () => {
    const { product, lines } = await start(await build())
    const port = portOf(product.linkUrl)

    expect(lines).toEqual([
      'wishem: product fixture',
      'wishem: 4 component types, 1 entity',
      `wishem: page at http://127.0.0.1:${String(port)}/`,
      `wishem: link at ws://127.0.0.1:${String(port)}/link`,
    ])
  })

  it('serves the page and the link on one port that is not 0', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())

    expect(portOf(product.linkUrl)).toBeGreaterThan(0)
    expect(product.pageUrl).toBe(`http://127.0.0.1:${String(portOf(product.linkUrl))}/`)
    const page = await fetch(product.pageUrl ?? '')
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('<title>fixture</title>')
  })

  it(
    'gives a client of the link welcome with time and store, and applied after each tick',
    { timeout: TEST_MS },
    async () => {
      const { product } = await start(await build())
      const link = await connect(product)
      const events: HubEvent[] = []
      link.ports.viewer.subscribe((event) => events.push(event))

      expect(Object.keys(link.ports.viewer.read())).toEqual(expect.arrayContaining([TIME_ID, 'store']))
      await until(
        () => events.some((event) => event.type === 'applied'),
        () => JSON.stringify(events),
      )
    },
  )

  it(
    'gives the parts time, bytes, update, and store, and the entry of the hash, for a build with bytes.json',
    { timeout: TEST_MS },
    async () => {
      const { product } = await start(await build({ asset: true }))
      const link = await connect(product)

      const parts = link.ports.viewer.read()
      expect(Object.keys(parts).sort()).toEqual(['bytes', 'store', 'time', 'update'])
      expect(parts.bytes).toEqual({ [RING_HASH]: { mediaType: 'image/png', size: RING.length, width: 2, height: 2 } })
      expect(JSON.stringify(parts.store)).toContain(RING_HASH)
    },
  )

  it('gives no part bytes for a build with no bytes.json', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const link = await connect(product)

    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'time', 'update'])
  })

  it('serves no page and no page line for a build with no page', { timeout: TEST_MS }, async () => {
    const { product, lines } = await start(await build({ page: false }))

    expect(product.pageUrl).toBeUndefined()
    expect(lines.some((line) => line.includes('page at'))).toBe(false)
    const origin = `http://127.0.0.1:${String(portOf(product.linkUrl))}`
    expect((await fetch(`${origin}/`)).status).toBe(404)
  })

  it('holds 0 ticks for 1500 milliseconds with paused', { timeout: TEST_MS }, async () => {
    const { product, lines } = await start(await build(), { paused: true })
    const link = await connect(product)

    await new Promise((resolve) => setTimeout(resolve, 1500))

    expect((link.ports.viewer.read()[TIME_ID] as TimePart).ticks).toBe(0)
    expect(lines).toContain('wishem: the time of the product starts paused')
  })

  it('runs the time from the start without paused', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const link = await connect(product)

    await until(
      () => (link.ports.viewer.read()[TIME_ID] as TimePart).ticks > 0,
      () => JSON.stringify(link.ports.viewer.read()[TIME_ID]),
      2500,
    )
  })

  it('prints no pause line without paused', { timeout: TEST_MS }, async () => {
    const { lines } = await start(await build())

    expect(lines.some((line) => line.includes('paused'))).toBe(false)
  })

  it(
    'rejects with the problems of a model that is not correct and starts no server',
    { timeout: TEST_MS },
    async () => {
      const root = await build()
      await writeFile(join(root, 'model', 'state.json'), '{')
      const probe = createServer()
      await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
      const port = (probe.address() as { port: number }).port
      await new Promise((resolve) => probe.close(resolve))
      const lines: string[] = []

      const error: unknown = await startProductProcess({ root, port, log: (line) => lines.push(line) }).catch(
        (caught: unknown) => caught,
      )

      expect(error).toBeInstanceOf(ModelError)
      expect((error as ModelError).problems.map((problem) => problem.source)).toContain('state.json')
      expect(lines.some((line) => line.includes('link at'))).toBe(false)
      expect(await isFree(port)).toBe(true)
    },
  )

  it('rejects with EADDRINUSE when the port is in use', { timeout: TEST_MS }, async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const port = (blocker.address() as { port: number }).port
    try {
      const error: unknown = await startProductProcess({ root: await build(), port, log: () => undefined }).catch(
        (caught: unknown) => caught,
      )

      expect((error as NodeJS.ErrnoException).code).toBe('EADDRINUSE')
    } finally {
      await new Promise((resolve) => blocker.close(resolve))
    }
  })

  it('rejects with a line that names a product.json that is not correct', { timeout: TEST_MS }, async () => {
    const root = await build()
    await writeFile(join(root, 'product.json'), '{"name": 1}')

    await expect(startProductProcess({ root, port: 0, log: () => undefined })).rejects.toThrow(/product\.json/)
  })

  it(
    'sends stopping and frees the port on close, and gives the same promise on each call',
    { timeout: TEST_MS },
    async () => {
      const { product } = await start(await build())
      const port = portOf(product.linkUrl)
      const link = await connect(product)
      const events: HubEvent[] = []
      link.ports.viewer.subscribe((event) => events.push(event))

      const first = product.close()
      expect(product.close()).toBe(first)
      await first
      await link.closed

      expect(events.some((event) => event.type === 'stopping')).toBe(true)
      expect(await isFree(port)).toBe(true)
    },
  )
})

describe('the manifest and the model of the product process', () => {
  const rejected = async (root: string) => {
    const error: unknown = await startProductProcess({ root, port: 0, log: () => undefined }).catch(
      (caught: unknown) => caught,
    )
    return error as Error & { reason?: string; problems?: { source?: string }[] }
  }

  it.each([
    ['no name', { stepMs: 50, page: true, godot: false }],
    ['a name that is not text', { name: 1, stepMs: 50, page: true, godot: false }],
    ['no step', { name: 'p', page: true, godot: false }],
    ['a step that is not a number', { name: 'p', stepMs: '50', page: true, godot: false }],
    ['a step of 0', { name: 'p', stepMs: 0, page: true, godot: false }],
    ['a step below 0', { name: 'p', stepMs: -5, page: true, godot: false }],
    ['no page flag', { name: 'p', stepMs: 50, godot: false }],
    ['a page flag that is not a boolean', { name: 'p', stepMs: 50, page: 'yes', godot: false }],
    ['no godot flag', { name: 'p', stepMs: 50, page: true }],
    ['a godot flag that is not a boolean', { name: 'p', stepMs: 50, page: true, godot: 0 }],
    ['the value null', null],
  ])('rejects a product.json with %s', { timeout: TEST_MS }, async (_name, manifest) => {
    const root = await build()
    await writeFile(join(root, 'product.json'), JSON.stringify(manifest))

    expect(await rejected(root)).toMatchObject({ reason: 'manifest', message: 'product.json is not correct' })
  })

  it(
    'rejects a product.json that cannot be read with the reason manifest and the cause',
    { timeout: TEST_MS },
    async () => {
      const root = await build()
      await rm(join(root, 'product.json'))

      const error = await rejected(root)

      expect(error.reason).toBe('manifest')
      expect(error.message).toMatch(/^product\.json cannot be read: .*ENOENT/)
    },
  )

  it('names the file of each problem of the model', { timeout: TEST_MS }, async () => {
    const root = await build()
    const file = join(root, 'model', 'state.json')
    const state = JSON.parse(await readFile(file, 'utf8')) as { entities: { components: unknown[] }[] }
    state.entities[0].components.push({
      id: 'c_00000000-0000-4000-8000-000000000001',
      type: 'ct_unknown',
      enabled: true,
      fields: {},
    })
    await writeFile(file, JSON.stringify(state))

    const error = await rejected(root)

    expect(error).toBeInstanceOf(ModelError)
    expect(error.problems?.length).toBeGreaterThan(0)
    expect(error.problems?.map((problem) => problem.source)).toEqual(error.problems?.map(() => 'state.json'))
  })

  it('prints the warnings of the model, with their files', { timeout: TEST_MS }, async () => {
    const root = await build()
    for (const name of await readdir(join(root, 'model', 'definitions'))) {
      const file = join(root, 'model', 'definitions', name)
      const definition = JSON.parse(await readFile(file, 'utf8')) as { label: string }
      definition.label = 'Same'
      await writeFile(file, JSON.stringify(definition))
    }

    const { lines } = await start(root)

    expect(lines.filter((line) => line.startsWith('wishem: warning in definitions/ct_'))).toHaveLength(3)
  })
})

describe('the clock and the scripts of the product process', () => {
  const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
  const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'

  const countOf = (link: RemoteLink) => {
    const store = link.ports.viewer.read().store as {
      entities: { components: { type: string; fields: Record<string, unknown> }[] }[]
    }
    return store.entities[0]?.components.find((c) => c.type === 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d')?.fields[
      COUNT_FIELD
    ]
  }

  it('runs the scripts that it gets at each tick', { timeout: TEST_MS }, async () => {
    const scripts = await loadScripts(join(SAMPLE, 'scripts'))
    const { product } = await start(await build(), { scripts })
    const link = await connect(product)

    await until(
      () => Number(countOf(link)) > 0,
      () => JSON.stringify(countOf(link)),
    )
  })

  it('gives a client the parts time, update, and store in welcome', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build(), { scripts: await loadScripts(join(SAMPLE, 'scripts')) })
    const link = await connect(product)

    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'time', 'update'])
  })

  it('prints the fault line and pauses the time when a handler throws', { timeout: TEST_MS }, async () => {
    const [count] = await loadScripts(join(SAMPLE, 'scripts'))
    const failing: LoadedScript = {
      ...count,
      name: 'Boom',
      handlers: {
        'time/advance': () => {
          throw new Error('boom')
        },
      },
    }
    const { product, lines } = await start(await build(), { scripts: [failing] })
    const link = await connect(product)

    await until(
      () => lines.includes('wishem: the script Boom failed at the event time/advance: boom'),
      () => lines.join('\n'),
    )
    await until(
      () => !(link.ports.viewer.read()[TIME_ID] as TimePart).running,
      () => JSON.stringify(link.ports.viewer.read()[TIME_ID]),
    )
  })

  it('runs no script when it gets none', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const link = await connect(product)

    await until(
      () => (link.ports.viewer.read()[TIME_ID] as TimePart).ticks > 2,
      () => JSON.stringify(link.ports.viewer.read()[TIME_ID]),
    )

    expect(countOf(link)).toBe(0)
  })

  it('uses the step of product.json', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ stepMs: 100_000 }))
    const link = await connect(product)

    await new Promise((resolve) => setTimeout(resolve, 700))

    expect((link.ports.viewer.read()[TIME_ID] as TimePart).ticks).toBe(0)
  })

  it('listens on port 4770 when it gets no port', { timeout: TEST_MS }, async () => {
    const blocker = createServer()
    const held = await new Promise<boolean>((resolve) => {
      blocker.once('error', () => {
        resolve(false)
      })
      blocker.listen(4770, '127.0.0.1', () => {
        resolve(true)
      })
    })
    try {
      const error: unknown = await startProductProcess({ root: await build(), log: () => undefined }).catch(
        (caught: unknown) => caught,
      )

      expect((error as NodeJS.ErrnoException).code).toBe('EADDRINUSE')
    } finally {
      if (held) {
        await new Promise((resolve) => blocker.close(resolve))
      }
    }
  })
})

describe('the bytes of the product process', () => {
  const rejected = async (root: string) => {
    const error: unknown = await startProductProcess({ root, port: 0, log: () => undefined }).catch(
      (caught: unknown) => caught,
    )
    return error as Error & { reason?: string }
  }

  it('rejects a bytes.json that is not correct with the reason bytes', { timeout: TEST_MS }, async () => {
    const root = await build()
    await writeFile(join(root, 'bytes.json'), '{ not json')

    expect(await rejected(root)).toMatchObject({ reason: 'bytes', message: 'bytes.json is not correct' })
  })

  it('rejects a bytes.json that cannot be read with the reason bytes', { timeout: TEST_MS }, async () => {
    const root = await build()
    await mkdir(join(root, 'bytes.json'))

    const error = await rejected(root)

    expect(error.reason).toBe('bytes')
    expect(error.message).toMatch(/^bytes\.json cannot be read: .*EISDIR/)
  })

  const origin = (product: ProductProcess) => `http://127.0.0.1:${String(portOf(product.linkUrl))}`
  const get = (product: ProductProcess, path: string, init: RequestInit = {}) =>
    fetch(`${origin(product)}${path}`, { signal: AbortSignal.timeout(WAIT_MS), ...init })
  const replace = async (file: string, data: Uint8Array) => {
    const temporary = join(join(file, '..'), '.ring.tmp')
    await writeFile(temporary, data)
    await rename(temporary, file)
  }

  it('serves the bytes of an asset file, with the page beside', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ asset: true }))

    const response = await get(product, `/bytes/${RING_HASH}`)

    expect(response.status).toBe(200)
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('vary')).toBe('Origin')
    const page = await get(product, '/')
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('<title>fixture</title>')
  })

  it('serves the bytes of a build with no page, and 404 for the page', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ asset: true, page: false }))

    const bytes = await get(product, `/bytes/${RING_HASH}`)
    const page = await get(product, '/')

    expect(bytes.status).toBe(200)
    expect(new Uint8Array(await bytes.arrayBuffer())).toEqual(RING)
    expect(page.status).toBe(404)
  })

  it('answers HEAD for the bytes with no body', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ asset: true }))

    const response = await get(product, `/bytes/${RING_HASH}`, { method: 'HEAD' })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe(String(RING.length))
    expect((await response.arrayBuffer()).byteLength).toBe(0)
  })

  it('gives 404 for a changed asset file and 200 after its restore', { timeout: TEST_MS }, async () => {
    const root = await build({ asset: true })
    const { product } = await start(root)
    const file = join(root, 'model', 'assets', 'ring.png')

    await replace(file, RING2)
    const changed = await get(product, `/bytes/${RING_HASH}`)
    await replace(file, RING)
    const restored = await get(product, `/bytes/${RING_HASH}`)

    expect(changed.status).toBe(404)
    expect(await changed.json()).toEqual({ error: 'No bytes for this hash' })
    expect(restored.status).toBe(200)
    expect(new Uint8Array(await restored.arrayBuffer())).toEqual(RING)
  })

  it('serves the bytes of a hash of an entity from bytes/<hash>', { timeout: TEST_MS }, async () => {
    const root = await build({ asset: true })
    const entry = { mediaType: 'image/png', size: RING2.length, width: 3, height: 1 }
    await writeFile(
      join(root, 'bytes.json'),
      JSON.stringify({ [RING_HASH]: { ...entry, size: RING.length, width: 2, height: 2 }, [RING2_HASH]: entry }),
    )
    await mkdir(join(root, 'bytes'))
    await writeFile(join(root, 'bytes', RING2_HASH), RING2)
    const { product } = await start(root)

    const response = await get(product, `/bytes/${RING2_HASH}`)

    expect(response.status).toBe(200)
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING2)
  })

  it('gives 404 for bytes/<hash> that holds other bytes', { timeout: TEST_MS }, async () => {
    const root = await build({ asset: true })
    await writeFile(
      join(root, 'bytes.json'),
      JSON.stringify({ [RING2_HASH]: { mediaType: 'image/png', size: RING2.length, width: 3, height: 1 } }),
    )
    await mkdir(join(root, 'bytes'))
    await writeFile(join(root, 'bytes', RING2_HASH), RING)
    const { product } = await start(root)

    expect((await get(product, `/bytes/${RING2_HASH}`)).status).toBe(404)
  })

  it(
    'gives 404 with no-store for a build with no bytes.json, and keeps the page and the link',
    { timeout: TEST_MS },
    async () => {
      const { product } = await start(await build())

      const response = await get(product, `/bytes/${RING_HASH}`)

      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect((await get(product, '/')).status).toBe(200)
      expect(Object.keys((await connect(product)).ports.viewer.read()).sort()).toEqual(['store', 'time', 'update'])
    },
  )

  it('serves no file outside the page and the bytes', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ asset: true }))

    expect((await get(product, '/model/assets/ring.png')).status).toBe(404)
    expect((await get(product, '/bytes.json')).status).toBe(404)
  })
})
