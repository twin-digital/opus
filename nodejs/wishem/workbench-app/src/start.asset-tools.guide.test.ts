// @vitest-environment node
// Steps 1, 2, 4, 5, and 6 of the test guide of the change 901: the asset tools through the tool server of the start script.
// Limits: start 15 s, connect 5 s, each call 5 s, each wait for a file 5 s, each rewind 5 s, close 10 s, step 6 start 15 s and exit 10 s.
// The expected time of each step is less than 1 second. The timeout of each test is above the sum of its limits.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { parseCalls, runCalls, type CallResult } from '../scripts/call-tools.js'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const callsFile = join(import.meta.dirname, '..', 'tests', 'fixtures', 'asset-calls.json')
const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')

const START_LIMIT_MS = 15_000
const STEP_LIMIT_MS = 5_000
const CLOSE_LIMIT_MS = 10_000
const EXIT_LIMIT_MS = 10_000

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

interface ProductState {
  entities: { components: { type: string }[] }[]
  assets: { id: string; components: { fields: Record<string, string> }[] }[]
}

const SPRITE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
const BYTES_FIELD = 'fld_88820135-b958-4773-8066-73a2691fafa5'

describe('the test guide of the asset tools', () => {
  let folder = ''
  const closers: (() => Promise<void> | void)[] = []
  const children: ChildProcess[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-asset-tools-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    cpSync(join(sample, 'model'), join(folder, 'product'), { recursive: true })
    cpSync(baseModel, join(folder, 'model-child'), { recursive: true })
    cpSync(join(sample, 'model'), join(folder, 'product-child'), { recursive: true })
  })

  afterEach(async () => {
    for (const child of children.splice(0)) {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, 'SIGKILL')
        }
      } catch {
        // The group is already gone.
      }
    }
    for (const close of closers.splice(0).reverse()) {
      await close()
    }
    rmSync(folder, { recursive: true, force: true })
  })

  const productFile = (...parts: string[]) => join(folder, 'product', ...parts)
  const stateOf = () => JSON.parse(readFileSync(productFile('state.json'), 'utf8')) as ProductState

  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  /**
   * Resolves when `check` holds: now, and after each end of a write of the storage.
   */
  const eventually = (check: () => boolean, what: string) =>
    within(
      new Promise<void>((resolve) => {
        const test = () => {
          let held = false
          try {
            held = check()
          } catch {
            // A file is not there yet.
          }
          if (held) {
            listeners.delete(test)
            resolve()
          }
        }
        listeners.add(test)
        test()
      }),
      STEP_LIMIT_MS,
      what,
    ).finally(() => {
      listeners.clear()
    })

  const startAll = async () => {
    const workbench: Workbench = await within(
      startWorkbench({
        model: join(folder, 'model'),
        product: join(folder, 'product'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
        onStorageIdle: notify,
        onAssetWrite: notify,
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    closers.push(() => within(workbench.close(), CLOSE_LIMIT_MS, 'the close of the workbench'))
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
    return { workbench, construct, wish, client }
  }

  const spawnCallTools = (args: string[]) => {
    const child = spawn('node', [callTools, ...args], { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    children.push(child)
    let output = ''
    const waiters: { text: string; resolve: () => void }[] = []
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
      for (const waiter of waiters.splice(0)) {
        if (output.includes(waiter.text)) {
          waiter.resolve()
        } else {
          waiters.push(waiter)
        }
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    const line = (text: string, ms: number) =>
      within(
        new Promise<void>((resolve) => {
          if (output.includes(text)) {
            resolve()
          } else {
            waiters.push({ text, resolve })
          }
        }),
        ms,
        `"${text}":\n${output}`,
      )
    return { child, exit, line, output: () => output }
  }

  // Sum: start 15, connect 5, 10 calls 50, wait 5, wait 5, connect 5, rewind 5, wait 5, wait 5, rewind 5, wait 5, close 10.
  it('steps 1, 2, 4, and 5: the calls, the asset files, and two rewinds', { timeout: 150_000 }, async () => {
    const { workbench, construct, wish, client } = await startAll()
    const before = construct.hub.record().length

    // Step 1
    const results: CallResult[] = []
    const lines: string[] = []
    await runCalls(
      parseCalls(readFileSync(callsFile, 'utf8'), callsFile),
      async (tool, args) => {
        const result = await within(
          client.callTool({ name: tool, arguments: args }),
          STEP_LIMIT_MS,
          `the call of ${tool}`,
        )
        const content = result.content as { type: string; text?: string }[]
        const value: CallResult = {
          isError: result.isError === true,
          text: content.map((part) => part.text ?? '').join('\n'),
          structured: result.structuredContent,
        }
        results.push(value)
        return value
      },
      (line) => lines.push(line),
    )
    expect(results).toHaveLength(10)
    expect(results.map((result) => (result.isError ? 'error' : 'ok'))).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
      'ok',
      'error',
      'error',
      'error',
      'ok',
      'ok',
    ])
    const structured = (index: number) => results[index - 1]?.structured as Record<string, unknown>
    expect(structured(2)).toMatchObject({ ok: true, width: 64, height: 64, mediaType: 'image/png' })
    const png = structured(2).hash as string
    const svg = structured(9).hash as string
    expect(png).toMatch(/^sha256-[0-9a-f]{64}$/)
    expect(svg).not.toBe(png)
    expect(lines[4]).toContain('"uses":1')
    expect(lines[4]).toContain(png)
    expect(results[5]?.text).toContain('row 3, column 1')
    expect(results[6]?.text).toContain('script')
    expect(results[7]?.text).toContain('The store refused the change.')
    expect(results[7]?.text).toContain(structured(4).entity as string)
    const s4 = structured(4).seq as number
    const s10 = structured(10).seq as number
    expect(s10 - 1).toBeGreaterThan(s4)

    // The storage subsystem sends the paths at the end of a write job, so their place in the record varies.
    const isPaths = (input: { type: string }) => input.type === 'product-asset-files/set'
    await eventually(() => construct.hub.record().slice(before).some(isPaths), 'the set of the paths')

    // Each input of a change has the wish ID as its source, and putImage sends none.
    const recorded = construct.hub.record().slice(before)
    expect(new Set(recorded.filter(isPaths).map((input) => input.source))).toEqual(new Set(['product-files']))
    const isReport = (input: { type: string }) => input.type === 'changes/report'
    const inputs = recorded.filter((input) => !isPaths(input) && !isReport(input))
    expect(inputs.map((input) => input.type)).toEqual([
      'product-bytes/add',
      'product/add-asset',
      'product/add-entity',
      'product-bytes/add',
      'product/set-field',
    ])
    expect(inputs.filter((input) => input.type === 'product-bytes/add').map((input) => input.source)).not.toContain(
      wish,
    )
    expect(inputs.filter((input) => input.source === wish).map((input) => input.type)).toEqual([
      'product/add-asset',
      'product/add-entity',
      'product/set-field',
    ])

    // Step 2
    await eventually(
      () =>
        existsSync(productFile('assets', 'iron-ring.svg')) &&
        stateOf().assets[0]?.components[0]?.fields[BYTES_FIELD] === svg,
      'the SVG asset file and the state file',
    )
    expect(existsSync(productFile('assets', 'iron-ring.png'))).toBe(false)
    expect(readFileSync(productFile('assets', 'iron-ring.svg'), 'utf8')).toContain('<circle')
    expect(stateOf().assets).toHaveLength(1)

    // Step 4: the value of the asset changes from the SVG hash to the PNG hash.
    const link = await within(
      webSocketChannel(new WebSocket(workbench.linkUrl)).then((channel) =>
        openLink(channel, [{ id: 'guide', kind: 'input' }]),
      ),
      STEP_LIMIT_MS,
      'the link of the rewinds',
    )
    closers.push(() => {
      link.close()
    })
    const port = link.ports.guide
    const hash = () => (port.read().product as Model).assets[0]?.components[0]?.fields[BYTES_FIELD]
    expect(hash()).toBe(svg)
    expect(await within(port.submit(hubInputs.rewind(s10 - 1)), STEP_LIMIT_MS, 'the rewind of step 4')).toMatchObject({
      ok: true,
    })
    expect(hash()).toBe(png)
    await eventually(
      () => existsSync(productFile('assets', 'iron-ring.png')) && !existsSync(productFile('assets', 'iron-ring.svg')),
      'the PNG asset file',
    )
    expect(readFileSync(productFile('assets', 'iron-ring.png')).subarray(1, 4).toString()).toBe('PNG')
    await eventually(
      () => stateOf().assets[0]?.components[0]?.fields[BYTES_FIELD] === png,
      'the PNG hash in the state file',
    )

    // Step 5: the entity of the sprite is gone, and the asset stays.
    const sprites = () =>
      (port.read().product as Model).entities.filter((entity) => entity.components.some((c) => c.type === SPRITE))
    expect(sprites()).toHaveLength(1)
    expect(await within(port.submit(hubInputs.rewind(s4 - 1)), STEP_LIMIT_MS, 'the rewind of step 5')).toMatchObject({
      ok: true,
    })
    expect(sprites()).toHaveLength(0)
    await eventually(() => !JSON.stringify(stateOf().entities).includes(SPRITE), 'no sprite in the state file')
    expect(stateOf().assets).toHaveLength(1)
    expect(stateOf().assets[0]?.components[0]?.fields[BYTES_FIELD]).toBe(png)
  })

  // Sum: start 15, calls 5, exit 10.
  it('step 6: call-tools stops with the exit code 0 after a SIGINT', { timeout: 60_000 }, async () => {
    const tools = spawnCallTools([
      '--model',
      join(folder, 'model-child'),
      '--product',
      join(folder, 'product-child'),
      '--calls',
      callsFile,
      '--port',
      '0',
      '--hub-port',
      '0',
      '--no-view-types',
    ])
    await tools.line('wishem: the calls are done', START_LIMIT_MS + STEP_LIMIT_MS)
    expect(tools.output()).toContain('wishem: call 10 setField: ok')
    tools.child.kill('SIGINT')
    expect(await within(tools.exit, EXIT_LIMIT_MS, tools.output())).toBe(0)
  })
})
