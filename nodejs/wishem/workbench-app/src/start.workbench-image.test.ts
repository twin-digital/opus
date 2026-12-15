// @vitest-environment node
/**
 * A hash of putImage for the workbench goes from a pure handler of the workbench into a product asset.
 * Limits: start 10 s, each step 10 s, close 8 s. The timeout of each test exceeds the sum of its waits.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { startWorkbench } from '../scripts/start.js'
import type { Workbench } from '../scripts/start.js'

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))
const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const wishem = join(import.meta.dirname, '..', '..')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'refs-write')

const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const PORTRAIT = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const A_PRODUCT = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const C_ASSET = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
/**
 * The hash of the PNG file that the prompt `b` of the fixture names.
 */
const H2 = 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184'
const PIXELS = { palette: { '.': 'transparent', a: '#5b6068' }, rows: ['.a', 'a.'], scale: 2 }

const START_LIMIT_MS = 10_000
const STEP_LIMIT_MS = 10_000
const CLOSE_LIMIT_MS = 8000
const NONE_LIMIT_MS = 5000

const within = <T>(promise: Promise<T>, limitMs: number, what: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${what} did not end in ${String(limitMs)} ms`))
    }, limitMs)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const processesOf = (text: string): number[] =>
  spawnSync('pgrep', ['-f', text], { encoding: 'utf8', timeout: NONE_LIMIT_MS })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

interface Assets {
  assets: { id: string; components: { id: string; fields: Record<string, unknown> }[] }[]
}

describe('a workbench image in the product', () => {
  let folder = ''
  let starting: Promise<Workbench> | undefined
  let client: Client | undefined

  beforeEach(() => {
    vite.createServer.mockReset()
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
    })
    folder = mkdtempSync(join(tmpdir(), 'workbench-image-'))
    cpSync(join(wishem, 'workbench', 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(fixture, 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(wishem, 'sample-product', 'model'), join(folder, 'product'), { recursive: true })
    cpSync(join(fixture, 'product'), join(folder, 'product'), { recursive: true })
    cpSync(join(fixture, 'scripts'), join(folder, 'scripts'), { recursive: true })
    cpSync(join(wishem, 'sample-product', 'scripts'), join(folder, 'product-scripts'), { recursive: true })
    cpSync(join(fixture, 'product-scripts'), join(folder, 'product-scripts'), { recursive: true })
  })

  afterEach(async () => {
    const workbench = starting
    const connected = client
    starting = undefined
    client = undefined
    try {
      if (connected !== undefined) {
        await within(connected.close(), CLOSE_LIMIT_MS, 'the close of the client')
      }
    } finally {
      try {
        if (workbench !== undefined) {
          await within(
            workbench.then((started) => started.close()),
            CLOSE_LIMIT_MS,
            'the close of the workbench',
          )
        }
        await vi.waitFor(
          () => {
            expect(processesOf(folder)).toEqual([])
          },
          { timeout: NONE_LIMIT_MS, interval: 100 },
        )
      } finally {
        rmSync(folder, { recursive: true, force: true })
      }
    }
  }, 30_000)

  /**
   * Starts the workbench with a tool session, and points the field `target` at the component of the product asset.
   */
  const start = async () => {
    starting = startWorkbench({
      model: join(folder, 'model'),
      scripts: join(folder, 'scripts'),
      product: join(folder, 'product'),
      productScripts: join(folder, 'product-scripts'),
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: () => undefined,
    })
    const workbench = await within(starting, START_LIMIT_MS, 'the start of the workbench')
    const construct = (await hostModule.startConstruct.mock.results.at(-1)?.value) as Construct
    const session = workbench.tools.openSession(newWishId())
    client = new Client({ name: 'test', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      STEP_LIMIT_MS,
      'the connect of the client',
    )
    const connected = client
    const call = async <T = Record<string, unknown>>(name: string, args: Record<string, unknown>) => {
      const result = await within(connected.callTool({ name, arguments: args }), STEP_LIMIT_MS, `the call of ${name}`)
      expect(result.isError, JSON.stringify(result.content)).not.toBe(true)
      return result.structuredContent as T
    }
    const setGenerator = (field: string, value: string) =>
      call('setField', { target: 'workbench', component: C_GENERATOR, field, value })
    const fault = () => (construct.hub.read().update as { fault: unknown }).fault
    const productImage = () =>
      (construct.hub.read().product as Assets).assets
        .find((asset) => asset.id === A_PRODUCT)
        ?.components.find((component) => component.id === C_ASSET)?.fields[IMAGE]
    await setGenerator(TARGET, C_ASSET)
    return { construct, call, setGenerator, fault, productImage }
  }

  it('writes a hash of putImage for the workbench into a product asset', { timeout: 60_000 }, async () => {
    const { construct, call, setGenerator, fault, productImage } = await start()

    const { hash } = await call<{ hash: string }>('putImage', { target: 'workbench', pixels: PIXELS })
    await setGenerator(PROMPT, hash)

    expect(fault()).toBeNull()
    expect(productImage()).toBe(hash)
    expect(Object.keys(construct.hub.read().bytes as object)).toContain(hash)
    expect(Object.keys(construct.hub.read()['product-bytes'] as object)).toContain(hash)
  })

  it('writes the image of a different product asset after a removed asset', { timeout: 90_000 }, async () => {
    const { call, setGenerator, fault, productImage } = await start()

    const { hash } = await call<{ hash: string }>('putImage', { target: 'product', pixels: PIXELS })
    const { asset } = await call<{ asset: string }>('addAsset', {
      target: 'product',
      components: [{ type: PORTRAIT, fields: { [IMAGE]: hash } }],
    })
    await setGenerator(PROMPT, 'a')
    await call('removeAsset', { target: 'product', asset })
    await setGenerator(PROMPT, 'b')

    expect(fault()).toBeNull()
    expect(productImage()).toBe(H2)
  })
})
