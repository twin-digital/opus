import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStore } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { childProcessLauncher } from './launchers.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

/**
 * The limit of a wait for a start or a reload: at least 3 times the expected time of less than 3 seconds.
 */
const WAIT_MS = 10000
/**
 * The limit of a wait for the result of a send: at least 3 times the expected time of less than 1 second.
 */
const SEND_MS = 5000

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const eventually = async (check: () => boolean, what: string, ms = WAIT_MS) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${what}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

type State = Readonly<Record<string, unknown>>

const countOf = (state: State): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const updateOf = (state: State) => state.update as UpdatePart

const advance: Input = { type: 'time/advance', payload: { ms: 50 } }

const stepCode = (step: number) =>
  `export default { 'time/advance': ({ count }) => ({ count: Number(count) + ${String(step)} }) }\n`

describe('a product construct process that loads a changed script again', () => {
  let hub: Hub
  let tester: Port
  let manager: ConstructManager
  let lines: string[]
  let pids: number[]
  let folder = ''
  let scripts = ''

  const setup = async (code: string) => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-manager-reload-'))
    scripts = join(folder, 'scripts')
    await mkdir(scripts, { recursive: true })
    await writeFile(
      join(scripts, 'Counter.script.json'),
      JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
    )
    await writeFile(join(scripts, 'Counter.ts'), code)
    lines = []
    pids = []
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    hub.start()
    tester = hub.attach({ id: 'tester', kind: 'input' })
    const launch = childProcessLauncher({ productScripts: scripts })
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

  afterEach(async () => {
    await manager.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    const left = pids.filter(alive)
    for (const pid of left) {
      process.kill(pid, 'SIGKILL')
    }
    await rm(folder, { recursive: true, force: true })
    expect(left).toEqual([])
  })

  const entry = (): ConstructEntry | undefined => (hub.read().constructs as ConstructList).constructs.play

  const construct = () => {
    const found = manager.running.get('play')
    if (!found) {
      throw new Error('The construct play does not run.')
    }
    return found
  }

  const stateOf = () => construct().reader.read()

  const start = async (running: boolean) => {
    expect((await tester.submit(constructInputs.start('play', { running }))).ok).toBe(true)
    await eventually(() => entry()?.status === 'running' || entry()?.status === 'failed', 'the start')
    expect(entry()?.status).toBe('running')
  }

  const send = async (input: Input) => {
    const result = await tester.submit(constructInputs.send('play', input))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry()?.lastSend?.seq === seq, 'the result of the send', SEND_MS)
  }

  /**
   * Writes `Counter.ts` in one step: a temporary file outside the folder, and a rename.
   */
  const write = async (code: string) => {
    await writeFile(join(folder, 'Counter.ts.tmp'), code)
    await rename(join(folder, 'Counter.ts.tmp'), join(scripts, 'Counter.ts'))
  }

  const reloaded = (version: number) =>
    eventually(() => updateOf(stateOf()).version === version, `version ${String(version)}`)

  it('runs the new code in the same process', { timeout: 35000 }, async () => {
    await setup(stepCode(1))
    await start(false)
    const { pid } = construct()
    await send(advance)
    expect(countOf(stateOf())).toBe(1)
    await write(stepCode(10))
    await reloaded(2)
    expect(construct().pid).toBe(pid)
    expect(pids).toEqual([pid])
    await send(advance)
    expect(countOf(stateOf())).toBe(11)
  })

  it('keeps the live state', { timeout: 35000 }, async () => {
    await setup(stepCode(1))
    await start(false)
    await send({
      type: 'store/set-field',
      payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 7 },
    })
    expect(countOf(stateOf())).toBe(7)
    await write(stepCode(10))
    await reloaded(2)
    expect(countOf(stateOf())).toBe(7)
    await send(advance)
    expect(countOf(stateOf())).toBe(17)
  })

  it('keeps the status running for a file that does not load', { timeout: 30000 }, async () => {
    await setup(stepCode(1))
    await start(false)
    await write('export default {\n')
    await eventually(() => updateOf(stateOf()).reloadError !== null, 'reloadError')
    expect(updateOf(stateOf()).reloadError?.message).toContain('Counter.ts')
    expect(updateOf(stateOf()).version).toBe(1)
    expect(entry()?.status).toBe('running')
    await send(advance)
    expect(countOf(stateOf())).toBe(1)
  })

  it('shows the lines of a reload and of a failed reload in the terminal', { timeout: 35000 }, async () => {
    await setup(stepCode(1))
    await start(false)
    await write(stepCode(10))
    await eventually(
      () => lines.includes('wishem: construct play: the scripts are loaded again (version 2): Counter'),
      'the line of the reload',
    )
    await write('export default {\n')
    await eventually(
      () => lines.some((line) => line.startsWith('wishem: construct play: the scripts cannot be loaded again: ')),
      'the line of the failed reload',
    )
    const failure = lines.find((line) => line.includes('cannot be loaded again')) ?? ''
    expect(failure).toContain('Counter.ts: the code file cannot be loaded: ')
  })
})
