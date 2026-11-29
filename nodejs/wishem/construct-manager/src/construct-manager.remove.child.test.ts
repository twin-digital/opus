import { rmSync } from 'node:fs'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStore } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port } from '@thrashplay/wishem-hub'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COUNT_FIELD,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { childProcessLauncher } from './launchers.js'

const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

/** The limit of a wait for a start or a reload: at least 3 times the expected time of less than 3 seconds. */
const WAIT_MS = 10000
/** The limit of a wait for the result of a send: at least 3 times the expected time of less than 1 second. */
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

const colorOf = (state: State): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.id === COLOR_COMPONENT)?.fields[COLOR_FIELD]

describe('a product construct process whose script folder loses a script', () => {
  let hub: Hub
  let tester: Port
  let manager: ConstructManager
  let lines: string[]
  let pids: number[]
  let folder = ''
  let scripts = ''

  const setup = async () => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-manager-remove-'))
    scripts = join(folder, 'scripts')
    await cp(SAMPLE_SCRIPTS, scripts, { recursive: true })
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

  const send = async (input: Input) => {
    const result = await tester.submit(constructInputs.send('play', input))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry()?.lastSend?.seq === seq, 'the result of the send', SEND_MS)
  }

  it('stops the removed script and keeps the other script', { timeout: 35000 }, async () => {
    await setup()
    expect((await tester.submit(constructInputs.start('play', { running: false }))).ok).toBe(true)
    await eventually(() => entry()?.status === 'running' || entry()?.status === 'failed', 'the start')
    expect(entry()?.status).toBe('running')
    await send(advance)
    expect(countOf(stateOf())).toBe(1)
    expect(colorOf(stateOf())).toBe('#b91c1c')
    // One tick of the event loop: the watch sees the two removals as one change.
    rmSync(join(scripts, 'Count.ts'))
    rmSync(join(scripts, 'Count.script.json'))
    await eventually(() => updateOf(stateOf()).version === 2, 'version 2')
    const reloaded = 'wishem: construct play: the scripts are loaded again (version 2): Count'
    await eventually(() => lines.includes(reloaded), 'the line of the reload')
    expect(lines).toContain(reloaded)
    await send(advance)
    await send(advance)
    expect(countOf(stateOf())).toBe(1)
    expect(colorOf(stateOf())).toBe('#a16207')
    expect(entry()?.status).toBe('running')
  })
})
