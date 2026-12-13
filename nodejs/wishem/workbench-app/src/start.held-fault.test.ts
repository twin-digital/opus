// @vitest-environment node
/**
 * The result of a tool call gives the fault that the part `update` holds.
 * Limits: start 10 s, each step 10 s, close 8 s. The timeout of each test exceeds the sum of its waits.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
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
const C_ASSET = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const NO_BYTES = `sha256-${'0'.repeat(64)}`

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

interface ToolValue {
  seq: number
  answer?: unknown
  fault?: { seq: number; message: string }
}

describe('a held fault in a tool result', () => {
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
   * Starts the workbench with a tool session.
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
    return async (name: string, args: Record<string, unknown>) => {
      const result = await within(connected.callTool({ name, arguments: args }), STEP_LIMIT_MS, `the call of ${name}`)
      expect(result.isError, JSON.stringify(result.content)).not.toBe(true)
      return result.structuredContent as ToolValue
    }
  }

  it('is in the result of the input that caused it, and of a later reload', { timeout: 90_000 }, async () => {
    const call = await start()
    const setGenerator = (field: string, value: string) =>
      call('setField', { target: 'workbench', component: C_GENERATOR, field, value })
    const code = readFileSync(join(fixture, 'scripts', 'Generator.ts'), 'utf8')

    const target = await setGenerator(TARGET, C_ASSET)
    const faulted = await setGenerator(PROMPT, NO_BYTES)
    const reloaded = await call('writeScript', { target: 'workbench', name: 'Generator', code: `${code}// reload\n` })

    expect(target.fault).toBeUndefined()
    expect(faulted.fault?.seq).toBe(faulted.seq)
    expect(faulted.fault?.message).toContain('the byte index "product-bytes" has no bytes with that hash')
    expect(reloaded.fault?.seq).toBe(faulted.seq)
    expect(reloaded.seq).toBeGreaterThan(faulted.seq)
  })

  it('is in the result of a reply', { timeout: 90_000 }, async () => {
    const call = await start()
    const setGenerator = (field: string, value: string) =>
      call('setField', { target: 'workbench', component: C_GENERATOR, field, value })
    const answer = {
      text: 'The script Generator is stopped. Press Resume.',
      changes: [{ target: 'workbench', text: 'The generator has a new prompt.' }],
      assumptions: [],
    }

    await setGenerator(TARGET, C_ASSET)
    const faulted = await setGenerator(PROMPT, NO_BYTES)
    const replied = await call('reply', answer)

    expect(replied.answer).toEqual(answer)
    expect(replied.fault?.seq).toBe(faulted.seq)
    expect(replied.fault?.message).toContain('the byte index "product-bytes" has no bytes with that hash')
  })
})
