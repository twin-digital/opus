import { rm } from 'node:fs/promises'
import { connect } from 'node:net'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { InputRefusedError, createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { InputProblem, ModelSubsystem, Port, RecordedInput } from '@thrashplay/wishem-hub'
import { task } from '@thrashplay/wishem-scripts'
import type { Handler, LoadedScript, PropValue, ScriptSet } from '@thrashplay/wishem-scripts'
import { createScriptLibrary, createTasks, createUpdateSubsystem, createWritesStore } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { attachScriptHost } from './attach.js'
import type { ScriptHost } from './host.js'
import { BAR, C1, TITLE, freePort, handlers, makeModel, makeScripts, startWorkbench } from './attach-test-support.js'
import type { Workbench, WorkbenchOptions } from './attach-test-support.js'
import { untilNone } from './host-test-support.js'

const TEST_LIMIT_MS = 12_000
const HOOK_LIMIT_MS = 7000

/**
 * The result of a connect to a port on the local host.
 */
const tryConnect = (port: number): Promise<string> =>
  new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve('connected')
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      resolve(error.code ?? 'error')
    })
  })

describe('attachScriptHost', () => {
  const benches: Workbench[] = []
  const folders: string[] = []
  const scriptFolders: string[] = []

  const open = async (code?: string, options: Partial<WorkbenchOptions> = {}) => {
    const scripts = await makeScripts(code)
    scriptFolders.push(scripts)
    const model = await makeModel()
    folders.push(scripts, model)
    const bench = await startWorkbench({ scripts, model, ...options })
    benches.push(bench)
    const client = bench.construct.hub.attach({ id: 'client', kind: 'input' })
    return { bench, client }
  }

  const types = (bench: Workbench) => bench.construct.hub.record().map((input) => input.type)
  const titleOf = (client: Port) =>
    (client.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]
      ?.components[0]?.fields[TITLE]

  afterEach(async () => {
    for (const bench of benches.splice(0)) {
      await bench.construct.close()
      await bench.host.close()
    }
    for (const folder of scriptFolders.splice(0)) {
      expect(await untilNone(folder, 5000)).toEqual([])
    }
    for (const folder of folders.splice(0)) {
      await rm(folder, { recursive: true, force: true })
    }
  }, HOOK_LIMIT_MS)

  it(
    'starts the scripts before the other inputs, with the first input in the call',
    async () => {
      const { bench } = await open()
      expect(bench.recordAtCall).toEqual(['scripts:update/start'])
      expect(bench.construct.hub.record()[0]).toMatchObject({ source: 'scripts', type: 'update/start' })
    },
    TEST_LIMIT_MS,
  )

  it(
    'keeps the link closed while the start is held, and serves the first input after update/start',
    async () => {
      const port = await freePort()
      let release: () => void = () => undefined
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      let reached: () => void = () => undefined
      const atHold = new Promise<void>((resolve) => {
        reached = resolve
      })
      const scripts = await makeScripts()
      const model = await makeModel()
      scriptFolders.push(scripts)
      folders.push(scripts, model)
      const starting = startWorkbench({
        scripts,
        model,
        port,
        attach: { holdScriptsStart: hold },
        onHub: () => {
          reached()
        },
      })
      await atHold
      expect(await tryConnect(port)).toBe('ECONNREFUSED')
      release()
      const bench = await starting
      benches.push(bench)
      expect(await tryConnect(port)).toBe('connected')
      const client = bench.construct.hub.attach({ id: 'client', kind: 'input' })
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      expect(types(bench).slice(0, 2)).toEqual(['update/start', 'store/set-field'])
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints one line for a fault, and none for the inputs that the fault holds',
    async () => {
      const { bench, client } = await open()
      await client.submit({ type: 'update/send', payload: { component: C1, name: 'boom' } })
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T3' }))
      expect(bench.lines.filter((line) => line.includes('failed at'))).toEqual([
        'wishem: the script AppBar failed at the event boom: boom',
      ])
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints one line for a new wait of a workbench script, and no fault line',
    async () => {
      const missing = 'fld_33333333-3333-4333-8333-333333333333'
      const scripts = await makeScripts(handlers(), JSON.stringify({ componentType: BAR, props: { phase: missing } }))
      const model = await makeModel()
      scriptFolders.push(scripts)
      folders.push(scripts, model)
      const bench = await startWorkbench({ scripts, model })
      benches.push(bench)
      const client = bench.construct.hub.attach({ id: 'client', kind: 'input' })
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T3' }))
      expect(bench.lines).toEqual([`wishem: the script AppBar waits for the field ${missing} of the prop "phase"`])
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints the line of a fault of a handler of start',
    async () => {
      const { bench } = await open(`
export default {
  start: () => {
    throw new Error('nope')
  },
}
`)
      expect(bench.lines).toContain('wishem: the script AppBar failed at the event start: nope')
      expect(bench.construct.hub.record()[0]?.type).toBe('update/start')
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints the lines of the writes of a handler, and none after a rewind',
    async () => {
      const { bench, client } = await open()
      await client.submit({ type: 'update/send', payload: { component: C1, name: 'reset' } })
      const resetSeq = bench.construct.hub.seq
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T9' }))
      await client.submit({ type: 'update/send', payload: { component: C1, name: 'clear' } })
      const clearSeq = bench.construct.hub.seq
      const writes = () => bench.lines.filter((line) => /the script AppBar (set|cleared) /.test(line))
      expect(writes()).toEqual([
        `wishem: the script AppBar set title of ${C1} (input ${String(resetSeq)}, update/send)`,
        `wishem: the script AppBar set renames of ${C1} (input ${String(resetSeq + 1)}, store/set-field)`,
        `wishem: the script AppBar cleared title of ${C1} (input ${String(clearSeq)}, update/send)`,
      ])
      const before = bench.lines.length
      await client.submit(hubInputs.rewind(resetSeq))
      expect(titleOf(client)).toBe('reset')
      await client.submit(hubInputs.rewind(clearSeq))
      expect(titleOf(client)).toBeUndefined()
      expect(bench.lines.length).toBe(before)
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints the failure of the script process one time and closes the scripts port',
    async () => {
      const { bench, client } = await open()
      const down = new Promise<string>((resolve) => bench.host.onDown(resolve))
      process.kill(bench.host.pid, 'SIGKILL')
      await down
      const stops = bench.lines.filter((line) => line.includes('the workbench scripts stopped'))
      expect(stops).toEqual([
        'wishem: the workbench scripts stopped: The workbench script process ended with the signal SIGKILL.' +
          ' Restart the workbench to run scripts again.',
      ])
      await client.submit(hubInputs.rewind(0))
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      expect(types(bench).filter((type) => type === 'update/start')).toEqual(['update/start'])
      expect(bench.lines.filter((line) => line.includes('failed at'))).toEqual([])
    },
    TEST_LIMIT_MS,
  )
})

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const C_SPRITE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'

const workbenchModel: Model = {
  assets: [],
  definitions: [
    {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C_GENERATOR, type: GENERATOR, enabled: true, fields: { [TARGET]: C_SPRITE } }],
    },
  ],
}

const productModel: Model = {
  assets: [],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: 'e_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: {} }],
    },
  ],
}

const generator: LoadedScript = {
  name: 'Generator',
  code: '',
  componentType: GENERATOR,
  props: { target: TARGET, prompt: PROMPT },
  handlers: {
    changed: ({ prompt }) => ({ through: { target: { image: prompt === 'a' ? H1 : undefined } } }),
  },
}

const scriptSet: ScriptSet = { scripts: [generator], digests: { Generator: 'v1:Generator' }, digest: 'v1' }

type Refusal = (input: RecordedInput, problems: readonly InputProblem[]) => void

describe('attachScriptHost with the product', () => {
  /**
   * A hub of the workbench with the store `product`, and a host that only has the listeners.
   */
  const open = async (target: Model = productModel) => {
    const store = createStore({ model: workbenchModel })
    const product = createStore({ id: 'product', model: target })
    const refusals = new Set<Refusal>()
    const real = createUpdateSubsystem({
      store,
      library: createScriptLibrary(scriptSet),
      targets: [product],
      invalidReference: 'refuse',
    })
    const update: ModelSubsystem<UpdatePart> = {
      ...real,
      apply: (part, input, context) => {
        try {
          return real.apply(part, input, context)
        } catch (error) {
          if (error instanceof InputRefusedError) {
            for (const listener of refusals) {
              listener(input, error.problems)
            }
          }
          throw error
        }
      },
    }
    const hub = createHub({
      subsystems: [
        update,
        createWritesStore(store),
        createWritesStore(product, { owner: 'store', inputs: update.inputs }),
      ],
      checkpointInterval: 1000,
    })
    const client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    const host = {
      isCurrentScan: () => true,
      onScan: () => () => undefined,
      onWatchLine: () => () => undefined,
      onDown: () => () => undefined,
      onRefused: (listener: Refusal) => {
        refusals.add(listener)
        return () => refusals.delete(listener)
      },
      tasks: { execute: () => Promise.resolve({ result: undefined }) },
    } as unknown as ScriptHost
    const lines: string[] = []
    const attached = await attachScriptHost(hub, host, { onLine: (line) => lines.push(line) })
    return {
      hub,
      client,
      lines,
      attached,
      refuse: (input: RecordedInput, problems: InputProblem[]) => {
        for (const listener of refusals) {
          listener(input, problems)
        }
      },
    }
  }

  const setPrompt = (value: string) => storeInputs().setField({ component: C_GENERATOR, field: PROMPT, value })

  it('prints the label of the field of the target from the part product', async () => {
    const { hub, client, lines, attached } = await open()
    await client.submit(setPrompt('a'))
    const seq = hub.seq
    await client.submit(setPrompt('b'))
    const clearSeq = hub.seq
    attached.close()
    expect(lines.filter((line) => line.includes('in the product'))).toEqual([
      `wishem: the script Generator set image of ${C_SPRITE} in the product (input ${String(seq)}, store/set-field)`,
      `wishem: the script Generator cleared image of ${C_SPRITE} in the product (input ${String(clearSeq)}, store/set-field)`,
    ])
  })

  it('prints the label of a field of a product asset', async () => {
    const { hub, client, lines, attached } = await open({
      ...productModel,
      entities: [],
      assets: productModel.entities.map((entity) => ({ ...entity, id: 'a_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c' })),
    })
    await client.submit(setPrompt('a'))
    const seq = hub.seq
    attached.close()
    expect(lines.filter((line) => line.includes('in the product'))).toEqual([
      `wishem: the script Generator set image of ${C_SPRITE} in the product (input ${String(seq)}, store/set-field)`,
    ])
  })

  it('prints the refusal line of a write through a reference that is not valid', async () => {
    const { client, lines, attached } = await open()
    await client.submit({
      type: 'product/remove-component',
      payload: { component: C_SPRITE },
    })
    const result = await client.submit(setPrompt('c'))
    attached.close()
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(lines.filter((line) => line.includes('is refused'))).toEqual([
      `wishem: The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: no component has the ID ${C_SPRITE}. The input store/set-field is refused.`,
    ])
  })

  it('prints a refusal line with the type of update/reload and of store/replace-model, and none for another problem', async () => {
    const { lines, attached, refuse } = await open()
    const problem = { message: 'The script Generator cannot write.', path: ['through', C_GENERATOR, 'target'] }
    refuse({ seq: 0, source: 'scripts', type: 'update/reload', payload: null }, [problem])
    refuse({ seq: 0, source: 'files', type: 'store/replace-model', payload: null }, [problem])
    refuse({ seq: 0, source: 'page', type: 'store/set-field', payload: null }, [
      { message: 'The value is not a string.', path: ['payload', 'value'] },
    ])
    attached.close()
    expect(lines.filter((line) => line.includes('is refused'))).toEqual([
      'wishem: The script Generator cannot write. The input update/reload is refused.',
      'wishem: The script Generator cannot write. The input store/replace-model is refused.',
    ])
  })

  it('prints no refusal line after the attachment closes', async () => {
    const { lines, attached, refuse } = await open()
    attached.close()
    refuse({ seq: 0, source: 'scripts', type: 'update/reload', payload: null }, [
      { message: 'No.', path: ['through', C_GENERATOR, 'target'] },
    ])
    expect(lines.filter((line) => line.includes('is refused'))).toEqual([])
  })
})

const C_MAKER = 'c_3a1f6d2b-9c47-4e85-b0a3-7d5e1f8c2b96'
const MAKER = 'ct_5b8e2c74-1a9d-4f36-8e0b-2c4a7d9f1e63'
const CANDIDATE = 'a_1d4c7e9a-3b52-4f08-9a6c-8e0f2b5d7a14'
const ADDED = 'a_8f2b5d7a-6c19-4e3d-b704-1a9e3c5f8d20'

const newAsset = (id: string, component: string) => ({ id, components: [{ id: component, type: MAKER, fields: {} }] })

const makerModel: Model = {
  assets: [],
  definitions: [{ id: MAKER, label: 'Generator', fields: [] }],
  entities: [
    {
      id: 'e_4c9a1e7d-2f58-4b63-90d4-6e1b8a3c5f72',
      enabled: true,
      components: [{ id: C_MAKER, type: MAKER, enabled: true, fields: {} }],
    },
  ],
}

describe('attachScriptHost with the new assets of a task result', () => {
  /**
   * A hub with the store `product` and the tasks, and a host whose task gives one candidate and one product asset.
   */
  const open = async () => {
    const maker: LoadedScript = {
      name: 'Generator',
      code: '',
      componentType: MAKER,
      props: {},
      handlers: { generate: task(() => Promise.resolve(undefined)) as unknown as Handler<Record<string, PropValue>> },
    }
    const store = createStore({ model: makerModel })
    const product = createStore({ id: 'product', model: { ...makerModel, entities: [] } })
    const update = createUpdateSubsystem({
      store,
      library: createScriptLibrary({ scripts: [maker], digests: { Generator: 'v1:Generator' }, digest: 'v1' }),
      targets: [product],
    })
    const hub = createHub({
      subsystems: [
        update,
        createWritesStore(store),
        createWritesStore(product, { owner: 'store', inputs: update.inputs }),
        createTasks({ inputs: update.inputs }),
      ],
      checkpointInterval: 1000,
    })
    const client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    const result = {
      newAssets: [
        newAsset(CANDIDATE, 'c_6e1b8a3c-7d20-4a95-8c4f-3b9e5d1a7f08'),
        { ...newAsset(ADDED, 'c_9d3f5a7c-0e82-4b16-a5d9-4f7c2e8b1a35'), product: true },
      ],
    }
    const host = {
      isCurrentScan: () => true,
      onScan: () => () => undefined,
      onWatchLine: () => () => undefined,
      onDown: () => () => undefined,
      onRefused: () => () => undefined,
      tasks: { execute: () => Promise.resolve({ result }) },
    } as unknown as ScriptHost
    const lines: string[] = []
    let ended: () => void = () => undefined
    const done = new Promise<void>((resolve) => {
      ended = resolve
    })
    const attached = await attachScriptHost(hub, host, {
      onLine: (line) => {
        lines.push(line)
        if (line.endsWith(' ended') || line.includes(' failed: ')) {
          ended()
        }
      },
    })
    const added = () => lines.filter((line) => line.includes(' added the asset '))
    const generate = async () => {
      await client.submit({ type: 'update/send', payload: { component: C_MAKER, name: 'generate' } })
      await done
      return hub.record().findLast((input) => input.type === 'tasks/result')?.seq ?? -1
    }
    return { hub, client, lines, attached, added, generate }
  }

  it('prints one line for the candidate and one for the product asset', async () => {
    const { added, generate, attached } = await open()
    const seq = await generate()
    attached.close()
    expect(added()).toEqual([
      `wishem: the script Generator added the asset ${CANDIDATE} (input ${String(seq)}, tasks/result)`,
      `wishem: the script Generator added the asset ${ADDED} in the product (input ${String(seq)}, tasks/result)`,
    ])
  })

  it('prints no line of an asset after a rewind', async () => {
    const { hub, client, lines, added, generate, attached } = await open()
    const seq = await generate()
    const before = lines.length
    await client.submit(hubInputs.rewind(seq - 1))
    expect((hub.read().store as Model).assets).toEqual([])
    await client.submit(hubInputs.rewind(seq))
    expect((hub.read().store as Model).assets.map((asset) => asset.id)).toEqual([CANDIDATE])
    attached.close()
    expect(added()).toHaveLength(2)
    expect(lines).toHaveLength(before)
  })
})
