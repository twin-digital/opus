// @vitest-environment node
import { createServer } from 'node:net'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { TIME_ID, timeInputs } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { ModelError } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { task } from '@thrashplay/wishem-scripts'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { HubEvent, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RING, RING2, RING2_HASH, RING_HASH } from './asset-product.js'
import { makeFixtureBuild } from './fixture-build.js'
import { PAGE_INPUT_SUFFIX, PAGE_PREFIX, PAGE_VIEW_SUFFIX } from '../link-ids.js'
import { PLAYER_LINE, createPageTracker, startProductProcess } from './product-process.js'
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
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 20 },
  )
}

const connect = async (product: ProductProcess) => {
  const link = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [
    { id: 'viewer', kind: 'output' },
    { id: 'input', kind: 'input' },
  ])
  links.push(link)
  return link
}

/**
 * Starts the time of a run that waits for the player.
 */
const play = async (link: RemoteLink) => {
  expect(await link.ports.input.submit(timeInputs.setRunning(true))).toMatchObject({ ok: true })
}

const PAGE_A = '00000000000000a1'
const PAGE_B = '00000000000000b2'

const pageView = (hex: string) => `${PAGE_PREFIX}-${hex}${PAGE_VIEW_SUFFIX}`
const pageInput = (hex: string) => `${PAGE_PREFIX}-${hex}${PAGE_INPUT_SUFFIX}`

/**
 * Opens a link with the subsystems of a page, with the hex part `hex`.
 */
const connectPage = async (product: ProductProcess, hex: string) => {
  const link = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [
    { id: pageView(hex), kind: 'output' },
    { id: pageInput(hex), kind: 'input' },
  ])
  links.push(link)
  return link
}

const timeOf = (link: RemoteLink) => link.ports.viewer.read()[TIME_ID] as TimePart

/**
 * Resolves at the next `time/set-running` with `running` false that the hub applies. Gives its source.
 */
const pausedBy = (link: RemoteLink, ms = 5000): Promise<string> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('no pause'))
    }, ms)
    const off = link.ports.viewer.subscribe((event) => {
      if (
        event.type === 'applied' &&
        event.input.type === 'time/set-running' &&
        !(event.input.payload as { running: boolean }).running
      ) {
        clearTimeout(timer)
        off()
        resolve(event.input.source)
      }
    })
  })

/**
 * Tells if the hub applied a `time/set-running` with `running` false after this call.
 */
const watchPause = (link: RemoteLink): (() => boolean) => {
  let seen = false
  pausedBy(link).then(
    () => {
      seen = true
    },
    () => undefined,
  )
  return () => seen
}

/**
 * The window in which a pause must not come (a pause comes in under 100 ms).
 */
const NO_PAUSE_MS = 300
// eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
const quiet = () => new Promise((resolve) => setTimeout(resolve, NO_PAUSE_MS))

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
      PLAYER_LINE,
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
      await play(link)
      await until(
        () => events.some((event) => event.type === 'applied'),
        () => JSON.stringify(events),
      )
    },
  )

  it(
    'gives the parts time, bytes, update, store, and tasks, and the entry of the hash, for a build with bytes.json',
    { timeout: TEST_MS },
    async () => {
      const { product } = await start(await build({ asset: true }))
      const link = await connect(product)

      const parts = link.ports.viewer.read()
      expect(Object.keys(parts).sort()).toEqual(['bytes', 'store', 'tasks', 'time', 'update'])
      expect(parts.bytes).toEqual({ [RING_HASH]: { mediaType: 'image/png', size: RING.length, width: 2, height: 2 } })
      expect(JSON.stringify(parts.store)).toContain(RING_HASH)
    },
  )

  it('gives no part bytes for a build with no bytes.json', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const link = await connect(product)

    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'tasks', 'time', 'update'])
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

    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 1500))

    expect((link.ports.viewer.read()[TIME_ID] as TimePart).ticks).toBe(0)
    expect(lines).toContain('wishem: the time of the product starts paused')
  })

  it('runs the time from the start with no page and without paused', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ page: false }))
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

describe('the start mode of the product process', () => {
  const NO_TICK_MS = 1500
  const SAMPLE_SCRIPTS = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'scripts')

  const hold = (): { promise: Promise<void>; release: () => void } => {
    let release: () => void = () => undefined
    const promise = new Promise<void>((resolve) => {
      release = resolve
    })
    return { promise, release }
  }

  const countingScript = async (onStart: () => void): Promise<LoadedScript> => {
    const [count] = await loadScripts(SAMPLE_SCRIPTS)
    return {
      ...count,
      handlers: {
        start: () => {
          onStart()
          return undefined
        },
      },
    }
  }

  it(
    'holds 0 ticks with running false for 1500 milliseconds and prints PLAYER_LINE',
    { timeout: TEST_MS },
    async () => {
      const { product, lines } = await start(await build())
      const link = await connect(product)

      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, NO_TICK_MS))

      expect(timeOf(link)).toMatchObject({ ticks: 0, running: false })
      expect(lines.indexOf(PLAYER_LINE)).toBe(2)
      expect(lines[3]).toMatch(/^wishem: page at /)
    },
  )

  it('prints the paused line and PLAYER_LINE with paused, in that order', { timeout: TEST_MS }, async () => {
    const { lines } = await start(await build(), { paused: true })

    expect(lines.slice(0, 5)).toEqual([
      'wishem: product fixture',
      'wishem: 4 component types, 1 entity',
      'wishem: the time of the product starts paused',
      PLAYER_LINE,
      expect.stringMatching(/^wishem: page at /) as string,
    ])
  })

  it('runs at once with godot and prints no PLAYER_LINE', { timeout: TEST_MS }, async () => {
    const { product, lines } = await start(await build({ godot: true }), { godot: true })
    const link = await connect(product)

    expect(lines).not.toContain(PLAYER_LINE)
    await until(
      () => timeOf(link).ticks > 0,
      () => JSON.stringify(timeOf(link)),
      2500,
    )
  })

  it('runs at once with no page and prints no PLAYER_LINE', { timeout: TEST_MS }, async () => {
    const { product, lines } = await start(await build({ page: false }))
    const link = await connect(product)

    expect(lines).not.toContain(PLAYER_LINE)
    await until(
      () => timeOf(link).ticks > 0,
      () => JSON.stringify(timeOf(link)),
      2500,
    )
  })

  it('starts the ticks when a page link sends time/set-running true', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const page = await connectPage(product, PAGE_A)

    expect(await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))).toMatchObject({ ok: true })

    await until(
      () => (page.ports[pageView(PAGE_A)].read()[TIME_ID] as TimePart).ticks > 0,
      () => JSON.stringify(page.ports[pageView(PAGE_A)].read()[TIME_ID]),
      2500,
    )
  })

  it('pauses with the source product-process when the only page link closes', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const watcher = await connect(product)
    const page = await connectPage(product, PAGE_A)
    await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
    const paused = pausedBy(watcher)

    page.close()

    expect(await paused).toBe('product-process')
    expect(timeOf(watcher).running).toBe(false)
  })

  it('keeps the time when two page links are open and one closes', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const watcher = await connect(product)
    const first = await connectPage(product, PAGE_A)
    const second = await connectPage(product, PAGE_B)
    await first.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
    const paused = pausedBy(watcher)
    const pausedNow = watchPause(watcher)

    first.close()
    await first.closed
    await quiet()
    expect(pausedNow()).toBe(false)
    second.close()

    expect(await paused).toBe('product-process')
  })

  it('does not count a link with the output test-viewer', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const watcher = await connect(product)
    const viewer = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [
      { id: 'test-viewer', kind: 'output' },
    ])
    links.push(viewer)
    const page = await connectPage(product, PAGE_A)
    await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
    const paused = pausedBy(watcher)

    page.close()

    expect(await paused).toBe('product-process')
  })

  it('does not pause a time of a client with no page ID after a refused hello', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const client = await connect(product)
    await play(client)
    const pausedNow = watchPause(client)

    // The view attaches, then the hub refuses the input ID 'clock' as in use.
    const refused: unknown = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [
      { id: pageView(PAGE_A), kind: 'output' },
      { id: 'clock', kind: 'input' },
    ]).catch((error: unknown) => error)
    await quiet()
    expect(refused).toBeInstanceOf(Error)
    expect(pausedNow()).toBe(false)
  })

  it('does not pause with godot when the last page link closes', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ godot: true }), { godot: true })
    const client = await connect(product)
    const page = await connectPage(product, PAGE_A)
    const pausedNow = watchPause(client)

    page.close()
    await page.closed
    await quiet()

    expect(pausedNow()).toBe(false)
  })

  it(
    'counts only a view with 16 hexadecimal digits and the input of the same digits',
    { timeout: TEST_MS },
    async () => {
      const { product } = await start(await build())
      const watcher = await connect(product)
      const decoy = async (ids: [string, string]) => {
        const link = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [
          { id: ids[0], kind: 'output' },
          { id: ids[1], kind: 'input' },
        ])
        links.push(link)
      }
      await decoy([
        `${PAGE_PREFIX}-zzzzzzzzzzzzzzzz${PAGE_VIEW_SUFFIX}`,
        `${PAGE_PREFIX}-zzzzzzzzzzzzzzzz${PAGE_INPUT_SUFFIX}`,
      ])
      await decoy([pageView('00000000000000c3'), 'test-input-1'])
      await decoy([pageView('00000000000000d4'), pageInput('00000000000000e5')])
      await decoy(['test-viewer', 'test-input-2'])
      const page = await connectPage(product, PAGE_A)
      await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
      const paused = pausedBy(watcher)

      page.close()

      expect(await paused).toBe('product-process')
    },
  )

  it('sends no pause when a page closes while close() waits for update/start', { timeout: TEST_MS }, async () => {
    const held = hold()
    const { product } = await start(await build(), { holdScriptsStart: held.promise })
    const page = await connectPage(product, PAGE_A)
    const watcher = await connect(product)
    await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
    const inputs: string[] = []
    watcher.ports.viewer.subscribe((event) => {
      if (event.type === 'applied') {
        inputs.push(`${event.input.type}:${event.input.source}`)
      }
    })

    const closing = product.close()
    page.close()
    await page.closed
    await quiet()
    held.release()
    await closing

    expect(inputs.filter((input) => input.endsWith(':product-process'))).toEqual([])
  })

  it('submits no pause when a page closes and a client already paused the time', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const watcher = await connect(product)
    const page = await connectPage(product, PAGE_A)
    await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
    expect(await watcher.ports.input.submit(timeInputs.setRunning(false))).toMatchObject({ ok: true })
    const sources: string[] = []
    watcher.ports.viewer.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/set-running') {
        sources.push(event.input.source)
      }
    })

    page.close()
    await page.closed
    await quiet()

    expect(sources).toEqual([])
  })

  it('applies a start of a page link before update/start and runs start one time', { timeout: TEST_MS }, async () => {
    let starts = 0
    const held = hold()
    const { product } = await start(await build(), {
      scripts: [await countingScript(() => starts++)],
      holdScriptsStart: held.promise,
    })
    const page = await connectPage(product, PAGE_A)
    expect(await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))).toMatchObject({ ok: true })
    expect(starts).toBe(0)
    expect((page.ports[pageView(PAGE_A)].read()[TIME_ID] as TimePart).ticks).toBe(0)

    held.release()

    await until(
      () => (page.ports[pageView(PAGE_A)].read()[TIME_ID] as TimePart).ticks > 0,
      () => JSON.stringify(page.ports[pageView(PAGE_A)].read()[TIME_ID]),
      2500,
    )
    expect(starts).toBe(1)
  })

  it('pauses when a page link starts and closes before update/start', { timeout: TEST_MS }, async () => {
    let starts = 0
    const held = hold()
    const { product } = await start(await build(), {
      scripts: [await countingScript(() => starts++)],
      holdScriptsStart: held.promise,
    })
    const watcher = await connect(product)
    const page = await connectPage(product, PAGE_A)
    await page.ports[pageInput(PAGE_A)].submit(timeInputs.setRunning(true))
    const paused = pausedBy(watcher)

    page.close()
    expect(await paused).toBe('product-process')
    expect(starts).toBe(0)
    held.release()
    await until(
      () => starts === 1,
      () => String(starts),
    )

    expect(timeOf(watcher).running).toBe(false)
    expect(starts).toBe(1)
  })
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

    await play(link)
    await until(
      () => Number(countOf(link)) > 0,
      () => JSON.stringify(countOf(link)),
    )
  })

  it('gives a client the parts time, update, store, and tasks in welcome', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build(), { scripts: await loadScripts(join(SAMPLE, 'scripts')) })
    const link = await connect(product)

    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'tasks', 'time', 'update'])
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

    await play(link)
    await until(
      () => lines.includes('wishem: the script Boom failed at the event time/advance: boom'),
      () => lines.join('\n'),
    )
    await until(
      () => !(link.ports.viewer.read()[TIME_ID] as TimePart).running,
      () => JSON.stringify(link.ports.viewer.read()[TIME_ID]),
    )
  })

  describe('with a task executor', () => {
    const execute = () => Promise.resolve({ result: {} })

    it('starts the byte index empty for a build with no bytes.json', { timeout: TEST_MS }, async () => {
      const { product } = await start(await build(), { execute })
      const link = await connect(product)

      expect(link.ports.viewer.read().bytes).toEqual({})
    })

    it('keeps the byte index of bytes.json', { timeout: TEST_MS }, async () => {
      const { product } = await start(await build({ asset: true }), { execute })
      const link = await connect(product)

      expect(Object.keys(link.ports.viewer.read().bytes as object)).toEqual([RING_HASH])
    })

    it('starts no byte index without it', { timeout: TEST_MS }, async () => {
      const { product } = await start(await build())
      const link = await connect(product)

      expect(link.ports.viewer.read()).not.toHaveProperty('bytes')
    })

    it('gives the runner and the file reader to the store of the bytes', { timeout: TEST_MS }, async () => {
      const calls: unknown[] = []
      const taskBytes = {
        read: () => undefined,
        attach: (...args: unknown[]) => calls.push(args),
        answer: () => Promise.resolve(undefined),
      }

      await start(await build({ asset: true }), { execute, taskBytes })

      expect(calls).toHaveLength(1)
      const [runner, fallback] = calls[0] as [{ addBytes: unknown }, (hash: string) => Promise<Uint8Array | undefined>]
      expect(typeof runner.addBytes).toBe('function')
      expect(await fallback(RING_HASH)).toEqual(RING)
    })

    it('serves the bytes of the store before the files', { timeout: TEST_MS }, async () => {
      const memory = new Uint8Array([7, 7])
      const taskBytes = {
        read: (hash: string) => (hash === RING_HASH ? memory : undefined),
        attach: () => undefined,
        answer: () => Promise.resolve(undefined),
      }
      const { product } = await start(await build({ asset: true }), { execute, taskBytes })

      const response = await fetch(
        `${product.linkUrl.replace(/^ws:/, 'http:').replace(/\/link$/, '')}/bytes/${RING_HASH}`,
      )

      expect(new Uint8Array(await response.arrayBuffer())).toEqual(memory)
    })

    it('prints a line for a task on time/advance', { timeout: TEST_MS }, async () => {
      const [count] = await loadScripts(join(SAMPLE, 'scripts'))
      const handler = task(() => Promise.resolve(undefined))
      const ticking: LoadedScript = { ...count, name: 'Ticker', handlers: { 'time/advance': handler as never } }

      const { lines } = await start(await build(), { scripts: [ticking], execute })

      expect(lines).toContain('wishem: the script Ticker runs a task at each tick of time/advance')
    })
  })

  it('runs no script when it gets none', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build())
    const link = await connect(product)

    await play(link)
    await until(
      () => (link.ports.viewer.read()[TIME_ID] as TimePart).ticks > 2,
      () => JSON.stringify(link.ports.viewer.read()[TIME_ID]),
    )

    expect(countOf(link)).toBe(0)
  })

  it('uses the step of product.json', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ stepMs: 100_000, page: false }))
    const link = await connect(product)

    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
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
      expect(Object.keys((await connect(product)).ports.viewer.read()).sort()).toEqual([
        'store',
        'tasks',
        'time',
        'update',
      ])
    },
  )

  it('serves no file outside the page and the bytes', { timeout: TEST_MS }, async () => {
    const { product } = await start(await build({ asset: true }))

    expect((await get(product, '/model/assets/ring.png')).status).toBe(404)
    expect((await get(product, '/bytes.json')).status).toBe(404)
  })
})

describe('the page tracker of the product process', () => {
  const ids = (...hexes: string[]) => hexes.flatMap((hex) => [pageView(hex), pageInput(hex)])

  it('pauses when the last page closed and no page is open now', () => {
    const tracker = createPageTracker()
    tracker.change(ids(PAGE_A))
    tracker.change([])

    expect(tracker.takePause(true)).toBe(true)
    expect(tracker.takePause(true)).toBe(false)
  })

  it('keeps the time when a page opened after the last page closed', () => {
    const tracker = createPageTracker()
    tracker.change(ids(PAGE_A))
    tracker.change([])
    tracker.change(ids(PAGE_B))

    expect(tracker.takePause(true)).toBe(false)
  })

  it('pauses when the second page closes after the first page closed and the second opened', () => {
    const tracker = createPageTracker()
    tracker.change(ids(PAGE_A))
    tracker.change([])
    tracker.change(ids(PAGE_B))
    tracker.takePause(true)
    tracker.change([])

    expect(tracker.takePause(true)).toBe(true)
  })

  it('does not pause when the time is not running', () => {
    const tracker = createPageTracker()
    tracker.change(ids(PAGE_A))
    tracker.change([])

    expect(tracker.takePause(false)).toBe(false)
  })
})
