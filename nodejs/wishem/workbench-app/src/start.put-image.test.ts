// @vitest-environment node
// The tool putImage of the tool server of the start script keeps the bytes through the byte storage of the construct.
// Limits: start 8 s, connect 5 s, call 5 s, close 8 s. The timeout of each test exceeds the sum of its waits.
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { startWorkbench } from '../scripts/start.js'

const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
const START_LIMIT_MS = 8000
const STEP_LIMIT_MS = 5000

const within = <T>(promise: Promise<T>, ms: number, what: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const PIXELS = { palette: { '.': 'transparent', a: '#5b6068' }, rows: ['.a', 'a.'], scale: 2 }
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>'

describe('putImage through the tool server of the start script', () => {
  let folder = ''
  const closers: (() => Promise<void> | void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-put-image-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    mkdirSync(join(folder, 'views'))
    cpSync(appBarSidecar, join(folder, 'views', 'AppBar.view.json'))
    cpSync(join(sample, 'model'), join(folder, 'product'), { recursive: true })
  })

  afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
      await close()
    }
    rmSync(folder, { recursive: true, force: true })
  })

  const startWith = async (withProduct: boolean) => {
    const workbench = await within(
      startWorkbench({
        model: join(folder, 'model'),
        views: join(folder, 'views'),
        ...(withProduct ? { product: join(folder, 'product') } : {}),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    closers.push(() => workbench.close())
    const construct = (await hostModule.startConstruct.mock.results.at(-1)?.value) as Construct
    const wish = newWishId()
    const session = workbench.tools.openSession(wish)
    const client = new Client({ name: 'test', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      STEP_LIMIT_MS,
      'the connect of the client',
    )
    closers.push(() => client.close())
    const call = (name: string, args: Record<string, unknown>) =>
      within(client.callTool({ name, arguments: args }), STEP_LIMIT_MS, `the call of ${name}`)
    return { construct, wish, call }
  }

  it('keeps the bytes of the product, and sends no input with the wish ID', { timeout: 30000 }, async () => {
    const { construct, wish, call } = await startWith(true)
    const before = construct.hub.record().length

    const result = await call('putImage', { target: 'product', name: 'iron-ring', pixels: PIXELS })

    expect(result.isError).not.toBe(true)
    const value = result.structuredContent as { ok: boolean; hash: string; mediaType: string; width: number }
    expect(value).toMatchObject({ ok: true, mediaType: 'image/png', width: 4, height: 4 })
    expect(value.hash).toMatch(/^sha256-[0-9a-f]{64}$/)
    const record = construct.hub.record()
    expect(record.slice(before).map((input) => input.type)).toEqual(['product-bytes/add'])
    expect(record.filter((input) => input.source === wish)).toEqual([])
    expect(Object.keys(construct.hub.read()['product-bytes'] as object)).toContain(value.hash)
    expect(
      Buffer.from((await construct.bytes.product.read(value.hash)) ?? [])
        .subarray(1, 4)
        .toString(),
    ).toBe('PNG')
  })

  it('keeps an SVG image of the workbench', { timeout: 30000 }, async () => {
    const { construct, wish, call } = await startWith(true)

    const result = await call('putImage', { target: 'workbench', svg: SVG })

    expect(result.isError).not.toBe(true)
    const value = result.structuredContent as { hash: string; mediaType: string }
    expect(value.mediaType).toBe('image/svg+xml')
    expect(Object.keys(construct.hub.read().bytes as object)).toContain(value.hash)
    expect(construct.hub.record().filter((input) => input.source === wish)).toEqual([])
  })

  it('gives the error text for a product that does not exist', { timeout: 30000 }, async () => {
    const { call } = await startWith(false)

    const result = await call('putImage', { target: 'product', svg: SVG })

    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain('The workbench has no product.')
  })
})
