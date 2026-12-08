import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { constructInputs, createConstructList } from './construct-list.js'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager } from './construct-manager.js'
import { childProcessLauncher } from './launchers.js'
import { collector } from './script-host/attach-test-support.js'
import type { Collector } from './script-host/attach-test-support.js'

/**
 * The limit of the start: at least 3 times the expected time of less than 3 seconds.
 */
const START_MS = 15000
/**
 * The limit of one wait: at least 3 times the expected time of less than 0.5 seconds.
 */
const WAIT_MS = 5000
/**
 * The limit of the stop: at least 3 times the expected time of less than 2 seconds.
 */
const STOP_MS = 10000

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const PHASE = 'fld_22222222-2222-4222-8222-222222222222'

const colorField = { id: COLOR, label: 'color', type: 'string' } as const
const phaseField = { id: PHASE, label: 'phase', type: 'number' } as const

const model: Model = {
  assets: [],
  definitions: [{ id: CT, label: 'Color', fields: [colorField] }],
  entities: [
    {
      id: 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2',
      enabled: true,
      components: [{ id: 'c_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2', type: CT, enabled: true, fields: {} }],
    },
  ],
}

const CODE = "export default { 'time/advance': ({ phase }) => ({ phase: Number(phase ?? 0) + 1 }) }\n"

/**
 * One applied input of `play`, with the values of the state after it.
 */
interface Applied {
  type: string
  running: boolean
  waiting: UpdatePart['waiting']
  fault: UpdatePart['fault']
  phase: FieldValue | undefined
}

const appliedOf = (port: Port, type: string): Applied => {
  const state = port.read()
  const update = state.update as UpdatePart
  const write = update.writes.find((item) => item.type === 'set-field' && item.payload.field === PHASE)
  return {
    type,
    running: (state.time as { running: boolean }).running,
    waiting: update.waiting,
    fault: update.fault,
    phase: write?.type === 'set-field' ? write.payload.value : undefined,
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

describe('a product construct process with a script that names a missing field', () => {
  let folder = ''
  let hub: Hub | undefined
  let manager: ConstructManager | undefined
  const pids: number[] = []

  afterEach(async () => {
    await manager?.close()
    hub?.stop()
    const left = pids.splice(0).filter(alive)
    for (const pid of left) {
      process.kill(pid, 'SIGKILL')
    }
    await rm(folder, { recursive: true, force: true })
    expect(left).toEqual([])
  }, STOP_MS)

  const setup = async (starts: Collector<string>, lines: Collector<string>, stops: Collector<string>) => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-manager-wait-'))
    await writeFile(join(folder, 'Color.script.json'), JSON.stringify({ componentType: CT, props: { phase: PHASE } }))
    await writeFile(join(folder, 'Color.ts'), CODE)
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    hub.start()
    const launch = childProcessLauncher({ productScripts: folder })
    manager = attachConstructManager({
      hub,
      log: (line) => {
        starts.push(line)
        lines.push(line)
        stops.push(line)
      },
      launch: (start, hooks) =>
        launch(start, {
          ...hooks,
          onProcess: (pid) => {
            pids.push(pid)
            hooks?.onProcess?.(pid)
          },
        }),
    })
    return { manager, tester: hub.attach({ id: 'tester', kind: 'input' }) }
  }

  it('waits with no fault, and runs the handler when the field comes', { timeout: 60000 }, async () => {
    const starts = collector<string>(START_MS)
    const lines = collector<string>(WAIT_MS)
    const stops = collector<string>(STOP_MS)
    const applied = collector<Applied>(WAIT_MS)
    const { manager, tester } = await setup(starts, lines, stops)
    const wait = `wishem: construct play: the script Color waits for the field ${PHASE} of the prop "phase"`

    await tester.submit(constructInputs.start('play', { running: true }))
    await starts.until((line) => line.startsWith('wishem: construct play runs, link at '))
    const reader = manager.running.get('play')?.reader as Port
    reader.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(appliedOf(reader, event.input.type))
      }
    })
    await lines.until((line) => line === wait)
    const ticks = () => applied.items.filter((item) => item.type === 'time/advance')
    await applied.until(() => ticks().length >= 3)
    expect(ticks().slice(0, 3)).toMatchObject(
      Array.from({ length: 3 }, () => ({
        running: true,
        fault: null,
        phase: undefined,
        waiting: [{ script: 'Color', componentType: CT, missing: [{ prop: 'phase', field: PHASE }] }],
      })),
    )

    await tester.submit(
      constructInputs.send(
        'play',
        storeInputs('store').replaceDefinitions({
          definitions: [{ id: CT, label: 'Color', fields: [colorField, phaseField] }],
        }),
      ),
    )
    await applied.until((item) => item.type === 'store/replace-definitions' && item.waiting.length === 0)
    const first = await applied.until((item) => item.phase !== undefined)
    expect(first).toMatchObject({ phase: 1, running: true, fault: null, waiting: [] })
    expect(lines.items.filter((line) => line.includes('waits for'))).toEqual([wait])
    expect(lines.items.filter((line) => line.includes('failed at'))).toEqual([])

    expect(pids).toHaveLength(1)
    await tester.submit(constructInputs.stop('play'))
    await stops.until((line) => line === 'wishem: construct play stopped')
    expect(pids.filter(alive)).toEqual([])
  })
})
