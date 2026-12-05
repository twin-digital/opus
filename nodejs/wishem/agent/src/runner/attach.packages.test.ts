import { PACKAGES_FILES_ID, createPackages, packagesInputs } from '@thrashplay/wishem-core'
import type { PackagesPart } from '@thrashplay/wishem-core'
import type { Hub, Input, Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import type { AgentAdapter } from '../adapters/types.js'
import { WRITE_COUNT, startAgentFixture, waitFor } from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { agentInputs } from '../wishes/wish-list.js'
import type { UndoEntry } from '../wishes/wish-list.js'

const TEST_TIMEOUT = 120_000
const WORKBENCH_FILE = '{\n  "name": "workbench"\n}\n'
const PRODUCT_FILE = '{\n  "name": "product-before"\n}\n'
const LOCK_BEFORE = 'lockfileVersion: before\n'
const LOCK_AFTER = 'lockfileVersion: after\n'

let fixture: AgentFixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
  ports.clear()
  vi.restoreAllMocks()
})

const packagesOf = (hub: Hub) => hub.read().packages as PackagesPart

const submitted = async (port: Port, input: Input) => {
  const result = await port.submit(input)
  if (!result.ok) {
    throw new Error(JSON.stringify(result.problems))
  }
  return result.seq
}

const sendLock = (hub: Hub) => {
  const { files } = packagesOf(hub)
  return submitted(
    hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' }),
    packagesInputs.lock({
      lockfile: LOCK_AFTER,
      basis: { workbench: files['workbench/package.json'], product: files['product/package.json'] },
    }),
  )
}

const ADD = packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' })

/**
 * The ports that the hub attached, by ID. The tool server attaches the port of a wish, and the test reuses it.
 */
const ports = new Map<string, Port>()

/**
 * An adapter that writes `Count`, then sends `packages/add` through the port of the wish, and lets the storage port
 * send the lockfile.
 */
const addingAdapter = (getHub: () => Hub): AgentAdapter => ({
  name: 'adding',
  run: async (request, options) => {
    const result = await createScriptedAdapter({ calls: [WRITE_COUNT], reply: 'ok' }).run(request, options)
    const hub = getHub()
    const wishPort = ports.get(request.wish)
    if (wishPort === undefined) {
      throw new Error('The port of the wish is not known.')
    }
    await submitted(wishPort, ADD)
    await sendLock(hub)
    return result
  },
})

const writeOnly: AgentAdapter = createScriptedAdapter({ calls: [WRITE_COUNT], reply: 'ok' })

const start = async (make: (getHub: () => Hub) => AgentAdapter) => {
  const holder: { hub?: Hub } = {}
  fixture = await startAgentFixture({
    adapter: make(() => {
      if (holder.hub === undefined) {
        throw new Error('The fixture is not ready.')
      }
      return holder.hub
    }),
    subsystems: [
      createPackages({
        files: {
          'workbench/package.json': WORKBENCH_FILE,
          'product/package.json': PRODUCT_FILE,
          'pnpm-lock.yaml': LOCK_BEFORE,
        },
      }),
    ],
  })
  holder.hub = fixture.hub
  const attach = fixture.hub.attach.bind(fixture.hub)
  vi.spyOn(fixture.hub, 'attach').mockImplementation((options) => {
    const port = attach(options)
    ports.set(options.id, port)
    return port
  })
  return fixture
}

const undo = async (f: AgentFixture, includeLater: number[] = []): Promise<UndoEntry> => {
  const before = f.hub.seq
  const result = await f.page.submit(agentInputs.undo({ includeLater }))
  expect(result.ok).toBe(true)
  return waitFor(f.page, () => {
    const entry = f.part().undo
    return entry !== undefined && entry.status !== 'pending' && entry.seq > before ? entry : undefined
  })
}

describe('the undo of a wish that changed the packages', () => {
  it(
    'rewinds to the position before the add and restores the package files',
    async () => {
      const f = await start(addingAdapter)
      await f.ended(await f.wish())
      expect(packagesOf(f.hub).files['product/package.json']).toContain('noise')
      expect(packagesOf(f.hub).files['pnpm-lock.yaml']).toBe(LOCK_AFTER)
      const result = await undo(f)
      expect(result.status).toBe('done')
      expect(packagesOf(f.hub).files).toEqual({
        'workbench/package.json': WORKBENCH_FILE,
        'product/package.json': PRODUCT_FILE,
        'pnpm-lock.yaml': LOCK_BEFORE,
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'is refused for an add of a person after the wish, and names the packages of the product',
    async () => {
      const f = await start(() => writeOnly)
      await f.ended(await f.wish())
      const seq = await submitted(f.hub.attach({ id: 'person', kind: 'input' }), ADD)
      const result = await undo(f)
      expect(result).toMatchObject({
        status: 'refused',
        problem:
          'The undo also removes 1 later change that the wish did not make: the packages of the product. Send the undo with includeLater to remove it.',
        later: ['the packages of the product'],
        laterSeqs: [seq],
      })
      expect(packagesOf(f.hub).files['product/package.json']).toContain('noise')
    },
    TEST_TIMEOUT,
  )

  it(
    'removes the add of a person and the lockfile with includeLater',
    async () => {
      const f = await start(() => writeOnly)
      await f.ended(await f.wish())
      const seq = await submitted(f.hub.attach({ id: 'person', kind: 'input' }), ADD)
      await sendLock(f.hub)
      const result = await undo(f, [seq])
      expect(result.status).toBe('done')
      expect(packagesOf(f.hub).files['product/package.json']).toBe(PRODUCT_FILE)
      expect(packagesOf(f.hub).files['pnpm-lock.yaml']).toBe(LOCK_BEFORE)
    },
    TEST_TIMEOUT,
  )
})
