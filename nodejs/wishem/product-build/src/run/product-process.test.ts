// @vitest-environment node
import { createServer } from 'node:net'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { TIME_ID } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { ModelError } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { HubEvent, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { makeFixtureBuild, writeFakeGodot } from './fixture-build.js'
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
      'wishem: 2 component types, 1 entity',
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

describe('the Godot application of the product process', () => {
  const godotBuild = async () => build({ godot: true })

  it('starts the program with the pack, the arguments, and the link', { timeout: TEST_MS }, async () => {
    const root = await godotBuild()
    const program = await writeFakeGodot(root, 'exit')
    const { product, lines } = await start(root, {
      godot: { command: program, args: ['--rendering-driver', 'opengl3'] },
    })

    await product.godotEnded
    const args = lines.find((line) => line.startsWith('args '))
    expect(JSON.parse(args?.slice(5) ?? 'null')).toEqual([
      '--main-pack',
      join(root, 'godot', 'product.pck'),
      '--rendering-driver',
      'opengl3',
      '--',
      '--link',
      product.linkUrl,
    ])
  })

  it(
    'shows each line of the program and the line of the end, and godotEnded gives the exit code',
    { timeout: TEST_MS },
    async () => {
      const root = await godotBuild()
      const program = await writeFakeGodot(root, 'exit', 3)
      const { product, lines } = await start(root, { godot: { command: program, args: [] } })

      expect(await product.godotEnded).toBe(3)
      expect(lines).toContain('wishem-godot: hello')
      expect(lines.at(-1)).toBe('wishem: the Godot application ended (exit code 3)')
      expect(lines.some((line) => /^wishem: Godot runs in the process \d+$/.test(line))).toBe(true)
    },
  )

  it('rejects with the reason when the program cannot start, and frees the port', { timeout: TEST_MS }, async () => {
    const root = await godotBuild()
    const probe = createServer()
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
    const port = (probe.address() as { port: number }).port
    await new Promise((resolve) => probe.close(resolve))

    const error: unknown = await startProductProcess({
      root,
      port,
      godot: { command: join(root, 'missing-godot'), args: [] },
      log: () => undefined,
    }).catch((caught: unknown) => caught)

    expect((error as Error).message).toMatch(/^cannot start Godot: .*ENOENT/)
    expect(await isFree(port)).toBe(true)
  })

  it('refuses godot for a build with no Godot application', { timeout: TEST_MS }, async () => {
    const root = await build({ godot: false })

    const error: unknown = await startProductProcess({
      root,
      port: 0,
      godot: { command: 'godot', args: [] },
      log: () => undefined,
    }).catch((caught: unknown) => caught)

    expect(error).toMatchObject({ reason: 'no-godot', message: 'this build has no Godot application' })
  })

  it('sends SIGTERM to the program on close', { timeout: TEST_MS }, async () => {
    const root = await godotBuild()
    const program = await writeFakeGodot(root, 'wait')
    const { product, lines } = await start(root, { godot: { command: program, args: [] } })
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )

    await product.close()

    expect(lines).toContain('got SIGTERM')
    expect(await product.godotEnded).toBe(0)
  })

  it('sends SIGKILL when the program ignores SIGTERM', { timeout: TEST_MS }, async () => {
    const root = await godotBuild()
    const program = await writeFakeGodot(root, 'ignore-term')
    const { product, lines } = await start(root, { godot: { command: program, args: [] }, killAfterMs: 300 })
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )
    const began = Date.now()

    await product.close()

    expect(lines).toContain('got SIGTERM')
    expect(Date.now() - began).toBeGreaterThanOrEqual(250)
    expect(Date.now() - began).toBeLessThan(WAIT_MS)
  })
})
