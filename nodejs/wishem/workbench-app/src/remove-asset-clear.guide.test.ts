// @vitest-environment node
// Steps 1 to 3 of the test guide of the change 2049: `removeAsset` with `clear`, through the tool server and the hub
// of the start script, with the calls of `call-tools.ts`.
// Limits: start 15 s, connect 5 s, each call 5 s, close 10 s. The test of step 3 has 9 calls and 1 input.
// The expected time of each test is less than 1 second. The timeout of each test is the sum of its limits plus 20 %.
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { inputSender, runCalls, type CallItem, type CallResult } from '../scripts/call-tools.js'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')

const START_LIMIT_MS = 15_000
const STEP_LIMIT_MS = 5_000
const CLOSE_LIMIT_MS = 10_000

const within = <T>(promise: Promise<T>, ms: number, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

interface Query {
  entities: { id: string; components: { fields: { value: unknown }[] }[] }[]
  assets: { id: string; uses: number }[]
}

const product = 'product'
// A component type with an `asset` field, an asset, an entity that names it, and a removal with no `clear`.
const SETUP: CallItem[] = [
  {
    tool: 'addComponentType',
    arguments: { target: product, label: 'Holder', fields: [{ label: 'item', type: 'asset' }] },
  },
  { tool: 'addAsset', arguments: { target: product } },
  {
    tool: 'addEntity',
    arguments: {
      target: product,
      components: [{ type: '$1.componentType', fields: { '$1.fields.0': '$2.asset' } }],
    },
  },
  { tool: 'removeAsset', arguments: { target: product, asset: '$2.asset' } },
]
const CLEAR: CallItem[] = [
  { tool: 'removeAsset', arguments: { target: product, asset: '$2.asset', clear: true } },
  { tool: 'query', arguments: { target: product } },
]

describe('the test guide of removeAsset with clear', () => {
  let folder = ''
  const closers: (() => Promise<void> | void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-remove-asset-clear-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    cpSync(join(sample, 'model'), join(folder, 'product'), { recursive: true })
  })

  afterEach(async () => {
    try {
      for (const close of closers.splice(0).reverse()) {
        await close()
      }
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  /**
   * Runs `calls` and gives the result of each call, with the text of an error.
   */
  const results = async (calls: CallItem[]) => {
    const out: CallResult[] = []
    const workbench: Workbench = await within(
      startWorkbench({
        model: join(folder, 'model'),
        product: join(folder, 'product'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    closers.push(() => within(workbench.close(), CLOSE_LIMIT_MS, 'the close of the workbench'))
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'remove-asset-clear-guide', version: '1.0.0' })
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
    const inputs = inputSender(workbench.hub)
    closers.push(() => {
      inputs.close()
    })
    await within(
      runCalls(
        calls,
        async (tool, args) => {
          const result = await client.callTool({ name: tool, arguments: args })
          const content = result.content as { type: string; text?: string }[]
          const value: CallResult = {
            isError: result.isError === true,
            text: content.map((part) => part.text ?? '').join('\n'),
            structured: result.structuredContent,
          }
          out.push(value)
          return value
        },
        () => undefined,
        {
          send: async (input) => {
            const value = await inputs.send(input)
            out.push(value)
            return value
          },
        },
      ),
      STEP_LIMIT_MS * calls.length,
      'the calls',
    )
    return { out, workbench, client, inputs }
  }

  const queryOf = (result: CallResult | undefined) => result?.structured as unknown as Query

  // Sum: start 15, connect 5, 4 calls 20, close 10. Timeout: 50 s plus 20 %.
  it('step 1: a removal with no clear of a used asset is refused', { timeout: 60_000 }, async () => {
    const { out } = await results(SETUP)
    expect(out.map((result) => result.isError)).toEqual([false, false, false, true])
    const entity = (out[2]?.structured as { entity: string }).entity
    expect(out[3]?.text).toContain(entity)
    expect(out[3]?.text).toContain('item')
  })

  // Sum: start 15, connect 5, 6 calls 30, close 10. Timeout: 60 s plus 20 %.
  it('step 2: a removal with clear removes the asset and clears the use', { timeout: 72_000 }, async () => {
    const { out } = await results([...SETUP, ...CLEAR])
    expect(out.map((result) => result.isError)).toEqual([false, false, false, true, false, false])
    const asset = (out[1]?.structured as { asset: string }).asset
    const entity = (out[2]?.structured as { entity: string }).entity
    const after = queryOf(out[5])
    expect(after.assets.map((item) => item.id)).not.toContain(asset)
    const holder = after.entities.find((item) => item.id === entity)
    expect(holder?.components[0]?.fields[0]?.value).toBeUndefined()
  })

  // Sum: start 15, connect 5, 8 calls and inputs 40, close 10. Wait 5. Timeout: 75 s plus 20 %.
  it('step 3: a rewind restores the asset and the use', { timeout: 90_000 }, async () => {
    const { out, client, inputs } = await results([...SETUP, ...CLEAR])
    const asset = (out[1]?.structured as { asset: string }).asset
    const entity = (out[2]?.structured as { entity: string }).entity
    const cleared = queryOf(out[5])
    // The rewind goes to the sequence number before the removal with clear.
    const seq = (out[4]?.structured as { seq: number }).seq - 1
    const rewound = await within(inputs.send({ type: 'hub/rewind', payload: { seq } }), STEP_LIMIT_MS, 'the rewind')
    expect(rewound.isError).toBe(false)
    let restored = cleared
    await vi.waitFor(
      async () => {
        const result = await client.callTool({ name: 'query', arguments: { target: product } })
        restored = result.structuredContent as unknown as Query
        expect(restored.assets.map((item) => item.id)).toContain(asset)
      },
      { timeout: STEP_LIMIT_MS, interval: 100 },
    )
    expect(restored.assets.find((item) => item.id === asset)?.uses).toBe(1)
    const holder = restored.entities.find((item) => item.id === entity)
    expect(holder?.components[0]?.fields[0]?.value).toBe(asset)
    expect(cleared.entities.find((item) => item.id === entity)?.components[0]?.fields[0]?.value).toBeUndefined()
  })
})
