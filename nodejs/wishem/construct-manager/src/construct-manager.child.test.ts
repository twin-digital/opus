import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TIME_ID } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { byteIndexInputs, createByteIndex, createStore } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Entity, Model } from '@thrashplay/wishem-core'
import { PRODUCT_BYTES_ID, readModelFolder, serveHub } from '@thrashplay/wishem-host-nodejs'
import type { HubServer } from '@thrashplay/wishem-host-nodejs'
import { createHub, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port, RecordedInput, RemoteLink } from '@thrashplay/wishem-hub'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { childProcessLauncher } from './launchers.js'
import type { ChildProcessLauncherOptions } from './launchers.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

// The default start limit of the launcher is 10 seconds. The wait is longer, so a slow start shows its own message.
const eventually = async (check: () => boolean, ms = 12000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 10 },
  )
}

// eslint-disable-next-line wishem/no-fixed-wait -- for quiet windows only, which have no event
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const canListen = (port: number) =>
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

type State = Readonly<Record<string, unknown>>

const timeOf = (state: State) => state[TIME_ID] as TimePart

const colorOf = (state: State) =>
  (state.store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

const countOf = (state: State) =>
  (state.store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const setColor = (value: string): Input => ({
  type: 'product/set-field',
  payload: { component: COLOR_COMPONENT, field: COLOR_FIELD, value },
})

const SECOND = 'e_22222222-2222-4222-8222-222222222222'

const secondEntity = (): Entity => ({
  id: SECOND,
  enabled: true,
  components: [
    {
      id: 'c_22222222-2222-4222-8222-222222222222',
      type: COUNTER_TYPE,
      enabled: true,
      fields: { [COUNT_FIELD]: 1000 },
    },
  ],
})

const idsOf = (state: State) => (state.store as Model).entities.map((e) => e.id)

const pause: Input = { type: 'time/set-running', payload: { running: false } }

const advance: Input = { type: 'time/advance', payload: { ms: 50 } }

describe('attachConstructManager with product construct processes', () => {
  let hub: Hub
  let tester: Port
  let manager: ConstructManager
  let lines: string[]
  let pids: number[]
  let links: RemoteLink[]
  let sockets: WebSocket[]
  let workbench: HubServer | undefined
  let folder = ''

  const setup = (
    options: ChildProcessLauncherOptions = { productScripts: SAMPLE_SCRIPTS },
    bytes?: { model: Model; entries: ByteIndexPart },
  ) => {
    lines = []
    pids = []
    links = []
    sockets = []
    hub = createHub({
      subsystems:
        bytes === undefined ?
          [createStore(), createStore({ id: 'product', model }), createConstructList()]
        : [
            createStore(),
            createByteIndex({ id: PRODUCT_BYTES_ID, entries: bytes.entries }),
            createStore({ id: 'product', model: bytes.model, byteIndex: PRODUCT_BYTES_ID }),
            createConstructList(),
          ],
    })
    hub.start()
    tester = hub.attach({ id: 'tester', kind: 'input' })
    const launch = childProcessLauncher(options)
    manager = attachConstructManager({
      hub,
      log: (line) => lines.push(line),
      launch: (start, hooks) =>
        launch(start, {
          ...hooks,
          onProcess: (pid) => {
            pids.push(pid)
            hooks?.onProcess?.(pid)
          },
        }),
    })
  }

  const folderOf = async () => {
    folder = folder === '' ? await mkdtemp(join(tmpdir(), 'wishem-manager-child-')) : folder
    return folder
  }

  afterEach(async () => {
    for (const link of links) {
      link.close()
    }
    for (const socket of sockets) {
      socket.close()
    }
    await manager.close()
    await workbench?.close()
    workbench = undefined
    if (hub.status === 'running') {
      hub.stop()
    }
    const left = pids.filter(alive)
    for (const pid of left) {
      process.kill(pid, 'SIGKILL')
    }
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
      folder = ''
    }
    expect(left).toEqual([])
  })

  const entry = (id: string): ConstructEntry | undefined => (hub.read().constructs as ConstructList).constructs[id]

  const construct = (id: string) => {
    const found = manager.running.get(id)
    if (!found) {
      throw new Error(`The construct ${id} does not run.`)
    }
    return found
  }

  const stateOf = (id: string) => construct(id).reader.read()

  const start = async (id = 'play', running?: boolean) => {
    const result = await tester.submit(constructInputs.start(id, running === undefined ? {} : { running }))
    expect(result.ok).toBe(true)
    await eventually(() => {
      const status = entry(id)?.status
      return status === 'running' || status === 'failed'
    })
  }

  const stop = async (id = 'play') => {
    await tester.submit(constructInputs.stop(id))
    await eventually(() => entry(id)?.status === 'stopped')
  }

  const send = async (input: Input, id = 'play') => {
    const result = await tester.submit(constructInputs.send(id, input))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry(id)?.lastSend?.seq === seq)
    return entry(id)?.lastSend
  }

  const stepBack = async (ticks: number) => {
    const result = await tester.submit(constructInputs.rewind({ construct: 'play', ticks }))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry('play')?.lastSend?.seq === seq)
    return entry('play')?.lastSend
  }

  const open = async (link: string) => {
    const socket = new WebSocket(link)
    sockets.push(socket)
    const remote = await openLink(await webSocketChannel(socket), [{ id: 'viewer', kind: 'output' }])
    links.push(remote)
    return remote.ports.viewer
  }

  /**
   * The inputs that a construct applies from now on, in order.
   */
  const appliedOf = (id: string) => {
    const applied: RecordedInput[] = []
    construct(id).reader.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
    })
    return applied
  }

  it(
    'gives play the byte index at its start, and a new version as bytes/add and store/set-field',
    { timeout: 45000 },
    async () => {
      const hash1 = `sha256-${'e3b0c442'.padEnd(64, '0')}`
      const hash2 = `sha256-${'ba7816bf'.padEnd(64, '0')}`
      const component = 'c_44444444-4444-4444-8444-444444444444'
      const type = 'ct_ffffffff-ffff-4fff-8fff-ffffffffffff'
      const field = 'fld_ffffffff-ffff-4fff-8fff-ffffffffffff'
      const picture = { mediaType: 'image/png', size: 100, width: 4, height: 4 }
      const withAsset: Model = {
        ...structuredClone(model),
        definitions: [
          ...structuredClone(model.definitions),
          { id: type, label: 'Bytes', fields: [{ id: field, label: 'hash', type: 'bytes', accept: ['image/*'] }] },
        ],
        assets: [
          {
            id: 'a_44444444-4444-4444-8444-444444444444',
            enabled: true,
            components: [{ id: component, type, enabled: true, fields: { [field]: hash1 } }],
          },
        ],
      }
      const hashOfLink = (state: State) => (state.store as Model).assets[0]?.components[0]?.fields[field]
      setup({ productScripts: SAMPLE_SCRIPTS }, { model: withAsset, entries: { [hash1]: picture } })
      await start('play', false)
      const viewer = await open(entry('play')?.link ?? '')
      // Wait 1: the part bytes of the link of play.
      await eventually(() => Object.hasOwn(viewer.read(), 'bytes'), 10000)
      expect(viewer.read().bytes).toEqual({ [hash1]: picture })
      // Wait 2: the bytes/add of the workbench is accepted.
      const added = await tester.submit(byteIndexInputs(PRODUCT_BYTES_ID).add({ hash: hash2, ...picture }))
      expect(added.ok).toBe(true)
      await tester.submit({
        type: 'product/set-field',
        payload: { component, field, value: hash2 },
      })
      // Wait 3: the part of the link of play with the new hash.
      await eventually(() => hashOfLink(viewer.read()) === hash2, 10000)
      expect((viewer.read().bytes as ByteIndexPart)[hash2]).toEqual(picture)
    },
  )

  it(
    'reports running with a link that gives welcome, and logs the process before the link',
    { timeout: 20000 },
    async () => {
      setup()
      await start()
      expect(entry('play')?.status).toBe('running')
      const viewer = await open(entry('play')?.link ?? '')
      expect(Object.keys(viewer.read())).toContain(TIME_ID)
      const processLine = lines.indexOf(`wishem: construct play runs in the process ${construct('play').pid}`)
      const linkLine = lines.indexOf(`wishem: construct play runs, link at ${entry('play')?.link}`)
      expect(processLine).toBeGreaterThanOrEqual(0)
      expect(linkLine).toBeGreaterThan(processLine)
    },
  )

  it('starts a product construct process when the option launch is not set', { timeout: 20000 }, async () => {
    setup()
    await manager.close()
    manager = attachConstructManager({ hub, log: (line) => lines.push(line) })
    await start()
    expect(entry('play')?.status).toBe('running')
    const { pid } = construct('play')
    pids.push(pid)
    expect(pid).not.toBe(process.pid)
  })

  it('runs play and check in two processes with two addresses', { timeout: 20000 }, async () => {
    setup()
    await start('play')
    await start('check')
    const [play, check] = [construct('play'), construct('check')]
    expect(play.pid).not.toBe(process.pid)
    expect(check.pid).not.toBe(process.pid)
    expect(play.pid).not.toBe(check.pid)
    expect(play.linkUrl).not.toBe(check.linkUrl)
    expect(entry('play')?.link).toBe(play.linkUrl)
    expect(entry('check')?.link).toBe(check.linkUrl)
  })

  describe('the time of a construct', () => {
    it('pauses and steps', { timeout: 20000 }, async () => {
      setup()
      await start('play', false)
      expect(entry('play')?.time).toBe('paused')
      await send(advance)
      expect(timeOf(stateOf('play')).ticks).toBe(1)
      expect(countOf(stateOf('play'))).toBe(1)
      await send(advance)
      expect(timeOf(stateOf('play')).ticks).toBe(2)
    })

    it('steps back across the processes with the changes of the product', { timeout: 30000 }, async () => {
      setup()
      await start('play', false)
      for (let i = 0; i < 12; i++) {
        await send(advance)
      }
      expect(timeOf(stateOf('play')).ticks).toBe(12)
      const applied = appliedOf('play')
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(stateOf('play')) === '#b91c1c')
      const last = await stepBack(1)
      expect(last?.result).toMatchObject({ ok: true })
      expect(timeOf(stateOf('play')).ticks).toBe(11)
      expect(colorOf(stateOf('play'))).toBe('#b91c1c')
      const types = applied.map((input) => input.type)
      const at = types.indexOf('hub/rewind')
      expect(at).toBeGreaterThanOrEqual(0)
      expect(types.slice(at)).not.toContain('time/advance')
    })

    it('adds an entity before a step back across the processes', { timeout: 30000 }, async () => {
      setup()
      await start('play', false)
      for (let i = 0; i < 12; i++) {
        await send(advance)
      }
      const applied = appliedOf('play')
      await tester.submit({ type: 'product/add-entity', payload: { entity: secondEntity() } })
      await eventually(() => idsOf(stateOf('play')).length === 2)
      const last = await stepBack(1)
      expect(last?.result).toMatchObject({ ok: true })
      expect(timeOf(stateOf('play')).ticks).toBe(11)
      expect(idsOf(stateOf('play'))).toEqual([SAMPLE_ENTITY, SECOND])
      const types = applied.map((input) => input.type)
      const at = types.indexOf('hub/rewind')
      expect(at).toBeGreaterThanOrEqual(0)
      const rest = types.slice(at)
      expect(rest).not.toContain('time/advance')
      expect(rest.slice(0, 3)).toEqual(['hub/rewind', 'time/set-running', 'store/add-entity'])
    })

    it('adds a field before a step back across the processes', { timeout: 30000 }, async () => {
      const STEP_FIELD = 'fld_00000000-0000-4000-8000-000000000917'
      setup()
      await start('play', false)
      for (let i = 0; i < 11; i++) {
        await send(advance)
      }
      const afterEleven = countOf(stateOf('play'))
      await send(advance)
      expect(afterEleven).not.toBe(0)
      expect(countOf(stateOf('play'))).not.toBe(afterEleven)
      const applied = appliedOf('play')
      await tester.submit({
        type: 'product/add-field',
        payload: { componentType: COUNTER_TYPE, field: { id: STEP_FIELD, label: 'step', type: 'number' } },
      })
      const hasStep = () =>
        (stateOf('play').store as Model).definitions
          .find((definition) => definition.id === COUNTER_TYPE)
          ?.fields.some((field) => field.id === STEP_FIELD) === true
      await eventually(hasStep)
      const last = await stepBack(1)
      expect(last?.result).toMatchObject({ ok: true })
      expect(timeOf(stateOf('play')).ticks).toBe(11)
      expect(hasStep()).toBe(true)
      expect(countOf(stateOf('play'))).toBe(afterEleven)
      expect(applied.some((input) => input.type === 'store/replace-model')).toBe(false)
    })

    it('steps back n - 1 ticks to 1 tick after a run', { timeout: 30000 }, async () => {
      setup()
      await start('play')
      await eventually(() => timeOf(stateOf('play')).ticks >= 3)
      await send(pause)
      await eventually(() => entry('play')?.time === 'paused')
      const ticks = timeOf(stateOf('play')).ticks
      expect(ticks).toBeGreaterThanOrEqual(2)
      await stepBack(ticks - 1)
      expect(timeOf(stateOf('play')).ticks).toBe(1)
      expect(entry('play')?.time).toBe('paused')
    })
  })

  it('sends add-entity with the index 0 for an entity before the sample entity', { timeout: 30000 }, async () => {
    setup()
    await start('play', false)
    await send({
      type: 'store/set-field',
      payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 25 },
    })
    const applied = appliedOf('play')
    const sample = model.entities.find((e) => e.id === SAMPLE_ENTITY) as Entity
    await tester.submit({
      type: 'product/replace-model',
      payload: { model: { ...structuredClone(model), entities: [secondEntity(), structuredClone(sample)] } },
    })
    await eventually(() => idsOf(stateOf('play')).length === 2)
    const adds = applied.filter((input) => input.type === 'store/add-entity')
    expect(adds).toHaveLength(1)
    expect(adds[0]).toMatchObject({ source: 'construct-manager', payload: { index: 0 } })
    expect(applied.some((input) => input.type === 'store/replace-model')).toBe(false)
    expect(idsOf(stateOf('play'))).toEqual([SECOND, SAMPLE_ENTITY])
    expect(countOf(stateOf('play'))).toBe(25)
  })

  it('gives a product/set-field to the construct with the source construct-manager', { timeout: 20000 }, async () => {
    setup()
    await start('play', false)
    const applied = appliedOf('play')
    await tester.submit(setColor('#15803d'))
    await eventually(() => colorOf(stateOf('play')) === '#15803d')
    expect(applied.find((input) => input.type === 'store/set-field')).toMatchObject({ source: 'construct-manager' })
  })

  it(
    'stops a construct: stopping, a free port, the end of the process, the status stopped',
    {
      timeout: 20000,
    },
    async () => {
      setup()
      await start()
      const { pid, linkUrl } = construct('play')
      const viewer = await open(linkUrl)
      const events: string[] = []
      viewer.subscribe((event) => events.push(event.type))
      await stop()
      await eventually(() => events.includes('stopping'))
      await eventually(() => !alive(pid))
      expect(await canListen(Number(new URL(linkUrl).port))).toBe(true)
      expect(manager.running.size).toBe(0)
      expect(entry('play')?.status).toBe('stopped')
    },
  )

  it('gives a new process and a record that starts at 0 after a stop and a start', { timeout: 20000 }, async () => {
    setup()
    await start('play')
    await eventually(() => timeOf(stateOf('play')).ticks >= 3)
    const first = construct('play').pid
    await stop()
    await tester.submit(constructInputs.start('play', { running: false }))
    await eventually(() => entry('play')?.status === 'running')
    expect(construct('play').pid).not.toBe(first)
    expect(timeOf(stateOf('play')).ticks).toBe(0)
  })

  describe('with product scripts', () => {
    /**
     * Writes the script `Counter` of the type Counter. `code` is the text of `Counter.ts`.
     */
    const writeScripts = async (code: string) => {
      const scripts = join(await folderOf(), 'scripts')
      await mkdir(scripts, { recursive: true })
      await writeFile(
        join(scripts, 'Counter.script.json'),
        JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
      )
      await writeFile(join(scripts, 'Counter.ts'), code)
      return scripts
    }

    const stepCode = (step: number) =>
      `export default { 'time/advance': ({ count }) => ({ count: Number(count) + ${step} }) }\n`

    const handlerCode = (body: string) => `export default { 'time/advance': () => { ${body} } }\n`

    it('runs the sample scripts in the process of the construct', { timeout: 20000 }, async () => {
      setup({ productScripts: SAMPLE_SCRIPTS, stepMs: 20 })
      await start()
      expect(entry('play')?.status).toBe('running')
      await eventually(() => Number(countOf(stateOf('play'))) > 2)
      expect((stateOf('play').update as { begun: boolean }).begun).toBe(true)
      expect(timeOf(stateOf('play')).running).toBe(true)
    })

    it(
      'restores a count step that differs from the current one after a stop and a start',
      { timeout: 45000 },
      async () => {
        const scripts = await writeScripts(stepCode(1))
        setup({ productScripts: scripts })
        await start('play', false)
        const { pid } = construct('play')
        const before = Number(countOf(stateOf('play')))
        await send(advance)
        expect(Number(countOf(stateOf('play')))).toBe(before + 1)

        // One step: a temporary file outside the folder, and a rename.
        await writeFile(join(await folderOf(), 'Counter.ts.tmp'), stepCode(10))
        await rename(join(await folderOf(), 'Counter.ts.tmp'), join(scripts, 'Counter.ts'))
        await eventually(() => (stateOf('play').update as { version: number }).version === 2, 10000)
        await send(advance)
        expect(Number(countOf(stateOf('play')))).toBe(before + 11)
        expect(construct('play').pid).toBe(pid)

        await stop()
        await tester.submit(constructInputs.start('play', { running: false }))
        await eventually(() => entry('play')?.status === 'running')
        const restarted = Number(countOf(stateOf('play')))
        await send(advance)
        expect(Number(countOf(stateOf('play')))).toBe(restarted + 10)
      },
    )

    it(
      'reports failed with a message that names the file of a script that cannot be loaded',
      { timeout: 20000 },
      async () => {
        const scripts = await writeScripts('export default {\n')
        setup({ productScripts: scripts })
        await start()
        expect(entry('play')?.status).toBe('failed')
        expect(entry('play')?.message).toContain('Counter.ts')
        expect(manager.running.size).toBe(0)
      },
    )

    it('reports failed and leaves no process for two scripts of one component type', { timeout: 20000 }, async () => {
      const scripts = await writeScripts(stepCode(1))
      await writeFile(
        join(scripts, 'Other.script.json'),
        JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
      )
      await writeFile(join(scripts, 'Other.ts'), stepCode(2))
      setup({ productScripts: scripts })
      await start()
      expect(entry('play')?.status).toBe('failed')
      expect(entry('play')?.message).toContain('Other.script.json')
      expect(manager.running.size).toBe(0)
    })

    it(
      'reports failed for a handler that calls process.exit(3), and runs again after a stop and a start',
      { timeout: 30000 },
      async () => {
        const scripts = await writeScripts(handlerCode('process.exit(3)'))
        setup({ productScripts: scripts, stepMs: 20 })
        workbench = await serveHub(hub, { port: 0 })
        await start()
        await eventually(() => entry('play')?.status === 'failed')
        expect(entry('play')?.message).toBe('The process of the construct ended with the exit code 3.')
        const viewer = await open(workbench.linkUrl)
        expect(Object.keys(viewer.read())).toContain('constructs')
        await tester.submit(constructInputs.stop('play'))
        await writeFile(join(scripts, 'Counter.ts'), handlerCode('return undefined'))
        await tester.submit(constructInputs.start('play'))
        await eventually(() => entry('play')?.status === 'running')
        await wait(300)
        expect(entry('play')?.status).toBe('running')
      },
    )

    it('reports failed for a handler that does not end, and the workbench answers', { timeout: 40000 }, async () => {
      const scripts = await writeScripts(handlerCode('for (;;) {}'))
      setup({ productScripts: scripts, stepMs: 20, pingMs: 200, answerMs: 3000 })
      await start('play')
      const begin = Date.now()
      const result = await tester.submit(setColor('#b91c1c'))
      expect(result.ok).toBe(true)
      expect(Date.now() - begin).toBeLessThan(1000)
      await eventually(() => entry('play')?.status === 'failed', 20000)
      expect(entry('play')?.message).toBe('The construct did not answer in 3 seconds.')
    })

    it(
      'ends a process whose handler does not end in less than 3 seconds after a stop',
      { timeout: 30000 },
      async () => {
        const scripts = await writeScripts(handlerCode(`console.log('blocks'); for (;;) {}`))
        setup({ productScripts: scripts, stepMs: 20, pingMs: 20000, answerMs: 20000 })
        await start('play')
        const { pid } = construct('play')
        await eventually(() => lines.some((line) => line.includes('blocks')))
        const begin = Date.now()
        await stop()
        expect(Date.now() - begin).toBeLessThan(3000)
        expect(alive(pid)).toBe(false)
      },
    )

    it('logs a line that a handler writes, with the ID of the construct', { timeout: 20000 }, async () => {
      const scripts = await writeScripts(
        handlerCode(`if (!globalThis.said) { globalThis.said = true; console.log('hello') }`),
      )
      setup({ productScripts: scripts, stepMs: 20 })
      await start('play')
      await eventually(() => lines.includes('wishem: construct play: hello'))
    })

    it('logs the fault line of a handler that throws, and the pass of the tick is ok', { timeout: 20000 }, async () => {
      const scripts = await writeScripts(handlerCode("throw new Error('boom')"))
      setup({ productScripts: scripts })
      await start('play', false)
      const sent = await send(advance)
      expect(sent?.result).toMatchObject({ ok: true })
      expect((stateOf('play').update as { fault: { script: string } | null }).fault?.script).toBe('Counter')
      await eventually(() =>
        lines.includes('wishem: construct play: the script Counter failed at the event time/advance: boom'),
      )
      expect(lines.filter((line) => line.includes('failed at the event'))).toHaveLength(1)
    })

    it('logs the fault line of a start that throws', { timeout: 20000 }, async () => {
      const scripts = await writeScripts("export default { start: () => { throw new Error('startboom') } }\n")
      setup({ productScripts: scripts })
      await start('play', false)
      await eventually(() =>
        lines.includes('wishem: construct play: the script Counter failed at the event start: startboom'),
      )
    })

    it('logs the line of the process that a script writes when it loads', { timeout: 20000 }, async () => {
      const scripts = await writeScripts(`console.log(\`pid \${process.pid}\`)\n${handlerCode('return undefined')}`)
      setup({ productScripts: scripts })
      await start('play', false)
      const { pid } = construct('play')
      expect(lines).toContain(`wishem: construct play: pid ${pid}`)
      expect(pid).not.toBe(process.pid)
    })
  })

  it('ends each process on close()', { timeout: 20000 }, async () => {
    setup()
    await start('play')
    await start('check')
    const [first, second] = [construct('play').pid, construct('check').pid]
    await manager.close()
    expect(alive(first)).toBe(false)
    expect(alive(second)).toBe(false)
    expect(manager.running.size).toBe(0)
  })
})
