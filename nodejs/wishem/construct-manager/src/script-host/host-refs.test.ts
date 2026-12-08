import { createByteIndex, createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, InputProblem, RecordedInput } from '@thrashplay/wishem-hub'
import { createWritesStore } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { attachScriptHost } from './attach.js'
import type { AttachedScriptHost } from './attach.js'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import {
  C_GENERATOR,
  C_GONE,
  C_SPRITE,
  H1,
  H2,
  PROMPT,
  REFS_SCRIPTS,
  TARGET,
  imageOf,
  productModel,
  workbenchModel,
} from './refs-support.js'

const TEST_LIMIT_MS = 25_000
const LONG_TEST_LIMIT_MS = 28_000
const HOOK_LIMIT_MS = 6000
const START_LIMIT_MS = 5000

/**
 * Gives a promise its own limit, so a stuck wait fails with its name.
 */
const within = async <T>(promise: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} did not happen in ${String(ms)} ms.`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}
const ENTRY = { mediaType: 'image/png', size: 1 }

describe('the workbench script process with the product', () => {
  let host: ScriptHost | undefined
  let attached: AttachedScriptHost | undefined

  afterEach(async () => {
    attached?.close()
    attached = undefined
    if (host !== undefined) {
      const { pid } = host
      await host.close()
      host = undefined
      expect(() => process.kill(pid, 0)).toThrow()
    }
  }, HOOK_LIMIT_MS)

  const open = async (workbench: Model) => {
    const lines: string[] = []
    host = await startScriptHost({
      folder: REFS_SCRIPTS,
      byteIndex: 'bytes',
      targets: ['product'],
      onLine: (text) => lines.push(`scripts: ${text}`),
    })
    const refused: { input: RecordedInput; problems: readonly InputProblem[] }[] = []
    host.onRefused((input, problems) => refused.push({ input, problems }))
    const entries = { [H1]: ENTRY, [H2]: ENTRY }
    const product = createStore({ id: 'product', model: productModel, byteIndex: 'product-bytes' })
    const hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries }),
        host.update,
        createWritesStore(createStore({ model: workbench, byteIndex: 'bytes' })),
        createByteIndex({ id: 'product-bytes', entries }),
        createWritesStore(product, { owner: 'store', inputs: host.update.inputs }),
      ],
      checkpointInterval: 1000,
    })
    const client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    attached = await attachScriptHost(hub, host, { onLine: (line) => lines.push(line) })
    return { hub, client, lines, refused }
  }

  const part = (hub: Hub) => hub.read().update as UpdatePart
  const product = (hub: Hub) => hub.read().product as Model
  const setPrompt = (value: string) => storeInputs().setField({ component: C_GENERATOR, field: PROMPT, value })

  it(
    'writes into the product with the part product in the call',
    async () => {
      const { hub, client, lines } = await open(workbenchModel())
      expect((await client.submit(setPrompt('a'))).ok).toBe(true)
      const seq = hub.seq
      expect(imageOf(product(hub))).toBe(H1)
      expect(JSON.stringify(hub.read().store)).not.toContain(H1)
      expect((await client.submit(setPrompt('b'))).ok).toBe(true)
      expect(imageOf(product(hub))).toBe(H2)
      expect(lines).toContain('scripts: target image before: no value')
      expect(lines).toContain(`scripts: target image before: ${H1}`)
      expect(lines).toContain(
        `wishem: the script Generator set image of ${C_SPRITE} in the product (input ${String(seq)}, store/set-field)`,
      )
    },
    TEST_LIMIT_MS,
  )

  it(
    'clears the image of the target when the prompt is cleared',
    async () => {
      const { hub, client } = await open(workbenchModel())
      await client.submit(setPrompt('a'))
      expect(imageOf(product(hub))).toBe(H1)
      const cleared = await client.submit(storeInputs().clearField({ component: C_GENERATOR, field: PROMPT }))
      expect(cleared.ok).toBe(true)
      expect(imageOf(product(hub))).toBeUndefined()
    },
    TEST_LIMIT_MS,
  )

  it(
    'refuses an input whose write has a target that is gone',
    async () => {
      const { hub, client, lines, refused } = await open(workbenchModel(C_GONE))
      const before = hub.read()
      const count = hub.record().length
      const message = `The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: no component has the ID ${C_GONE}.`
      const result = await client.submit(setPrompt('c'))
      expect(result).toMatchObject({
        ok: false,
        reason: 'invalid',
        problems: [{ message, path: ['through', C_GENERATOR, 'target'] }],
      })
      expect(hub.record()).toHaveLength(count)
      expect(hub.read()).toEqual(before)
      expect(part(hub).fault).toBeNull()
      expect(refused).toHaveLength(1)
      expect(refused[0]?.input.type).toBe('store/set-field')
      expect(lines).toContain(`wishem: ${message} The input store/set-field is refused.`)
    },
    TEST_LIMIT_MS,
  )

  it(
    'gives a fault with reference at update/start, and starts after the repair and the resume',
    async () => {
      const { hub, client } = await open(workbenchModel(C_GONE, 'go'))
      expect(part(hub)).toMatchObject({
        begun: false,
        fault: { script: 'Generator', event: 'start', reference: 'target' },
      })
      expect(part(hub).fault?.message).toBe(`The reference "target" is not valid: no component has the ID ${C_GONE}.`)
      const started = new Promise<void>((resolve) => {
        const port = hub.attach({ id: 'watch', kind: 'output' })
        port.subscribe((event) => {
          if (event.type === 'applied' && event.input.type === 'update/start' && part(hub).begun) {
            port.close()
            resolve()
          }
        })
      })
      await client.submit(storeInputs().setField({ component: C_GENERATOR, field: TARGET, value: C_SPRITE }))
      expect((await client.submit({ type: 'update/resume' })).ok).toBe(true)
      await within(started, START_LIMIT_MS, 'The start of the scripts after the resume')
      expect(part(hub)).toMatchObject({ begun: true, fault: null })
      expect(imageOf(product(hub))).toBe(H1)
    },
    LONG_TEST_LIMIT_MS,
  )

  it(
    'rewinds the product with the workbench (H1 against H2)',
    async () => {
      const { hub, client } = await open(workbenchModel())
      await client.submit(setPrompt('a'))
      const first = hub.seq
      await client.submit(setPrompt('b'))
      expect(imageOf(product(hub))).toBe(H2)
      expect((await client.submit(hubInputs.rewind(first))).ok).toBe(true)
      expect(imageOf(product(hub))).toBe(H1)
      expect(JSON.stringify(hub.read().store)).toContain('"a"')
    },
    LONG_TEST_LIMIT_MS,
  )
})
