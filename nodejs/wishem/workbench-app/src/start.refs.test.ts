// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storeInputs, validateModel } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { startWorkbench } from '../scripts/start.js'
import type { Workbench } from '../scripts/start.js'

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})

const wishem = join(import.meta.dirname, '..', '..')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'refs-write')

const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const C_SPRITE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
/**
 * The hashes of the two PNG files in `product/.wishem/blobs/` of the fixture.
 */
const H1 = 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae'
const H2 = 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184'

/**
 * The limit of the start of `startWorkbench`.
 */
const START_LIMIT_MS = 10_000
/**
 * The limit of one step: an input and the write of the files that it changes.
 */
const STEP_LIMIT_MS = 10_000
const NONE_LIMIT_MS = 5000

type Idle = 'store' | 'product'

/**
 * Rejects when the promise does not settle in `limitMs`.
 */
const within = <T>(promise: Promise<T>, limitMs: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} did not end in ${String(limitMs)} ms`))
    }, limitMs)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * Waits at most `STEP_LIMIT_MS` until `read()` gives `expected`: an idle event can come before the write.
 */
const untilEqual = async <T>(read: () => T, expected: T) => {
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        if (read() !== expected) {
          throw new Error('not yet')
        }
      },
      { timeout: STEP_LIMIT_MS, interval: 10 },
    )
    .catch(() => undefined)
}

/**
 * The IDs of the processes that hold `text` in their command line.
 */
const processesOf = (text: string): number[] =>
  spawnSync('pgrep', ['-f', text], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

/**
 * Waits at most `limitMs` until no process holds `text` in its command line.
 */
const untilNone = async (text: string, limitMs: number): Promise<number[]> => {
  let found = processesOf(text)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        found = processesOf(text)
        if (found.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: limitMs, interval: 100 },
    )
    .catch(() => undefined)
  return found
}

interface Entities {
  entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
}

const componentOf = (state: unknown, id: string) =>
  (state as Entities).entities.flatMap((entity) => entity.components).find((component) => component.id === id)

describe('the fixture refs-write', () => {
  it('has a workbench model that is correct with the product as a target', { timeout: 5000 }, async () => {
    const workbench = join(mkdtempSync(join(tmpdir(), 'refs-write-check-')), 'model')
    try {
      cpSync(join(wishem, 'workbench', 'model'), workbench, { recursive: true })
      cpSync(join(fixture, 'model'), workbench, { recursive: true })
      const productFolder = join(workbench, '..', 'product')
      cpSync(join(wishem, 'sample-product', 'model'), productFolder, { recursive: true })
      cpSync(join(fixture, 'product'), productFolder, { recursive: true })
      const product = await readModelFolder(productFolder)
      const productChecked = validateModel(product.data)
      expect(productChecked.ok).toBe(true)
      const read = await readModelFolder(workbench)
      const checked = validateModel(read.data, { targets: productChecked.ok ? [productChecked.model] : [] })
      expect(checked.ok).toBe(true)
      expect(checked.ok ? checked.warnings : []).toEqual([])
      expect(checked.ok ? [] : checked.problems).toEqual([])
    } finally {
      rmSync(join(workbench, '..'), { recursive: true, force: true })
    }
  })
})

describe('the workbench writes into the product store', () => {
  let folder = ''
  let workbench: Workbench | undefined
  const lines: string[] = []
  const idle: Record<Idle, number> = { store: 0, product: 0 }
  const waiters: { store: Idle; resolve: () => void }[] = []

  /**
   * Gives a promise that ends at the next call of `onStorageIdle` for the store. Make it before the input.
   */
  const nextIdle = (store: Idle) =>
    new Promise<void>((resolve) => {
      waiters.push({ store, resolve })
    })

  const stateOf = (name: 'model' | 'product') =>
    JSON.parse(readFileSync(join(folder, name, 'state.json'), 'utf8')) as unknown
  const imageInFile = () => componentOf(stateOf('product'), C_SPRITE)?.fields[IMAGE]
  const promptInFile = () => componentOf(stateOf('model'), C_GENERATOR)?.fields[PROMPT]

  beforeEach(() => {
    lines.length = 0
    idle.store = 0
    idle.product = 0
    waiters.length = 0
    vite.createServer.mockReset()
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
    })
    folder = mkdtempSync(join(tmpdir(), 'refs-write-'))
    cpSync(join(wishem, 'workbench', 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(fixture, 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(wishem, 'sample-product', 'model'), join(folder, 'product'), { recursive: true })
    cpSync(join(fixture, 'product'), join(folder, 'product'), { recursive: true })
    cpSync(join(fixture, 'scripts'), join(folder, 'scripts'), { recursive: true })
    cpSync(join(wishem, 'sample-product', 'scripts'), join(folder, 'product-scripts'), { recursive: true })
    cpSync(join(fixture, 'product-scripts'), join(folder, 'product-scripts'), { recursive: true })
  })

  afterEach(async () => {
    await workbench?.close()
    workbench = undefined
    expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
    rmSync(folder, { recursive: true, force: true })
  }, 10_000)

  it('writes into the product, refuses a write that is not valid, and rewinds', { timeout: 105_000 }, async () => {
    workbench = await within(
      startWorkbench({
        model: join(folder, 'model'),
        scripts: join(folder, 'scripts'),
        product: join(folder, 'product'),
        productScripts: join(folder, 'product-scripts'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (line) => lines.push(line),
        onStorageIdle: (store) => {
          idle[store] += 1
          waiters
            .splice(0)
            .filter((waiter) => {
              if (waiter.store === store) {
                waiter.resolve()
                return false
              }
              return true
            })
            .forEach((waiter) => waiters.push(waiter))
        },
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    const link = await openLink(await webSocketChannel(new WebSocket(workbench.linkUrl)), [
      { id: 'page-input', kind: 'input' },
      { id: 'reader', kind: 'output' },
    ])
    try {
      const input = link.ports['page-input']
      const reader = link.ports.reader
      const setPrompt = (value: string) => storeInputs().setField({ component: C_GENERATOR, field: PROMPT, value })
      /**
       * Sends an input, and waits for it and for the write of the files of the stores.
       */
      const step = async (what: string, send: () => ReturnType<typeof input.submit>, writes: readonly Idle[]) => {
        const done = writes.map(nextIdle)
        const result = await within(
          (async () => {
            const outcome = await send()
            if (outcome.ok) {
              await Promise.all(done)
            }
            return outcome
          })(),
          STEP_LIMIT_MS,
          what,
        )
        return result
      }
      const imageInPart = () => componentOf(reader.read().product, C_SPRITE)?.fields[IMAGE]

      // Step 2: a write of the workbench into the product.
      const written = await step('the write of a', () => input.submit(setPrompt('a')), ['store', 'product'])
      if (!written.ok) {
        expect.fail(`the input a was refused: ${JSON.stringify(written)} ${lines.join('\n')}`)
      }
      expect(lines).toContain('wishem: scripts: target image before: no value')
      expect(lines).toContain(
        `wishem: the script Generator set image of ${C_SPRITE} in the product (input ${String(written.seq)}, store/set-field)`,
      )
      expect(imageInPart()).toBe(H1)
      await untilEqual(imageInFile, H1)
      await untilEqual(promptInFile, 'a')
      expect(imageInFile()).toBe(H1)
      expect(promptInFile()).toBe('a')
      expect(readFileSync(join(folder, 'model', 'state.json'), 'utf8')).not.toContain(H1)

      const second = await step('the write of b', () => input.submit(setPrompt('b')), ['store', 'product'])
      if (!second.ok) {
        expect.fail('the input b was refused')
      }
      expect(lines).toContain('wishem: scripts: target image before: ' + H1)
      expect(imageInPart()).toBe(H2)
      await untilEqual(imageInFile, H2)
      expect(imageInFile()).toBe(H2)

      // Step 4: a rewind restores H1, which differs from H2.
      const rewound = await step('the rewind to a', () => input.submit(hubInputs.rewind(written.seq)), [
        'store',
        'product',
      ])
      expect(rewound.ok).toBe(true)
      expect(imageInPart()).toBe(H1)
      await untilEqual(imageInFile, H1)
      await untilEqual(promptInFile, 'a')
      expect(imageInFile()).toBe(H1)
      expect(promptInFile()).toBe('a')

      // Step 6: the input is refused when the target is gone.
      const removed = await step(
        'the removal of the target',
        () => input.submit(storeInputs('product').removeComponent({ component: C_SPRITE })),
        ['product'],
      )
      if (!removed.ok) {
        expect.fail(`the removal was refused: ${JSON.stringify(removed)}`)
      }
      expect(componentOf(reader.read().product, C_SPRITE)).toBeUndefined()
      await untilEqual(imageInFile, undefined)
      expect(imageInFile()).toBeUndefined()
      const refused = await step('the write of c', () => input.submit(setPrompt('c')), [])
      const text = `The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: no component has the ID ${C_SPRITE}.`
      expect(refused).toEqual({
        ok: false,
        reason: 'invalid',
        problems: [{ message: text, path: ['through', C_GENERATOR, 'target'] }],
      })
      expect(lines).toContain(`wishem: ${text} The input store/set-field is refused.`)
      expect(promptInFile()).toBe('a')
      expect(componentOf(reader.read().store, C_GENERATOR)?.fields[PROMPT]).toBe('a')

      // Step 7: a rewind restores the component, and the write is valid again.
      const repaired = await step(
        'the rewind before the removal',
        () => input.submit(hubInputs.rewind(removed.seq - 1)),
        ['product'],
      )
      expect(repaired.ok).toBe(true)
      await untilEqual(imageInFile, H1)
      expect(imageInFile()).toBe(H1)
      const again = await step('the write of b after the repair', () => input.submit(setPrompt('b')), [
        'store',
        'product',
      ])
      expect(again.ok).toBe(true)
      await untilEqual(imageInFile, H2)
      await untilEqual(promptInFile, 'b')
      expect(imageInFile()).toBe(H2)
      expect(promptInFile()).toBe('b')
    } finally {
      link.close()
    }
  })
})
