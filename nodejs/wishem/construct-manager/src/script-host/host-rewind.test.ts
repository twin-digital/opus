import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { storeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { C1, RENAMES, TITLE, collector, makeModel, makeScripts, startWorkbench } from './attach-test-support.js'
import type { Workbench } from './attach-test-support.js'
import { untilNone } from './host-test-support.js'

const TEST_LIMIT_MS = 30_000
const HOOK_LIMIT_MS = 10_000
const WAIT_LIMIT_MS = 10_000

interface Snapshot {
  title: unknown
  renames: unknown
  update: UpdatePart
}

interface StoredState {
  entities: { components: { fields: Record<string, unknown> }[] }[]
}

const fieldsOf = (state: StoredState): Record<string, unknown> => state.entities[0]?.components[0]?.fields ?? {}

/**
 * Keeps in `states` the state after each applied input of `hub`.
 */
const snapshots = (hub: Hub, states: Map<number, Snapshot>): void => {
  const watcher = hub.attach({ id: 'watcher', kind: 'output' })
  watcher.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const state = watcher.read()
    const fields = fieldsOf(state.store as StoredState)
    states.set(event.input.seq, {
      title: fields[TITLE],
      renames: fields[RENAMES],
      update: state.update as UpdatePart,
    })
  })
}

/**
 * A script that ends its process at the 6th call of `changed`.
 */
const ENDS_AT_CALL_6 = `
let calls = 0
export default {
  changed: (props) => {
    calls += 1
    if (calls === 6) {
      process.exit(3)
    }
    return { renames: (props.renames ?? 0) + 1 }
  },
}
`

describe('a rewind with the script host', () => {
  let bench: Workbench | undefined
  const folders: string[] = []
  let scripts = ''

  afterEach(async () => {
    if (bench !== undefined) {
      await bench.construct.close()
      await bench.host.close()
      bench = undefined
    }
    expect(await untilNone(scripts, 5000)).toEqual([])
    for (const folder of folders.splice(0)) {
      await rm(folder, { recursive: true, force: true })
    }
  }, HOOK_LIMIT_MS)

  /**
   * Waits until `count` lines are in `lines`. The wait ends at the arrival of a line.
   */
  const lineWaiter = () => {
    const lines: string[] = []
    const waiting: { count: number; resolve: () => void }[] = []
    return {
      lines,
      push: (line: string) => {
        lines.push(line)
        for (const wait of waiting.filter((candidate) => lines.length >= candidate.count)) {
          wait.resolve()
        }
      },
      until: (count: number) =>
        lines.length >= count ?
          Promise.resolve()
        : new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => {
              reject(new Error(`Only ${String(lines.length)} lines came, not ${String(count)}.`))
            }, WAIT_LIMIT_MS)
            waiting.push({
              count,
              resolve: () => {
                clearTimeout(timer)
                resolve()
              },
            })
          }),
    }
  }

  it(
    'restores the state before and after the failure of the script process, with no new input of the scripts',
    async () => {
      scripts = await makeScripts()
      const model = await makeModel()
      folders.push(scripts, model)
      const output = lineWaiter()
      let hub: Hub | undefined
      const states = new Map<number, Snapshot>()
      bench = await startWorkbench({
        scripts,
        model,
        host: { onLine: output.push },
        onHub: (started) => {
          hub = started
          snapshots(started, states)
        },
      })
      const live = hub as Hub
      const client = live.attach({ id: 'client', kind: 'input' })
      const rename = (value: string) => client.submit(storeInputs().setField({ component: C1, field: TITLE, value }))

      // 1. The start and three renames.
      expect(states.get(1)?.update.begun).toBe(true)
      for (const title of ['T2', 'T3', 'T4']) {
        expect((await rename(title)).ok).toBe(true)
      }
      expect(states.get(4)).toMatchObject({ title: 'T4', renames: 3 })

      // 2. A rewind while the process runs: the handlers run again.
      await output.until(3)
      expect(await client.submit(hubInputs.rewind(3))).toEqual({ ok: true, seq: 5 })
      expect(states.get(5)).toMatchObject({ title: 'T3', renames: 2 })
      await output.until(5)
      expect(output.lines).toEqual(['changed T2', 'changed T3', 'changed T4', 'changed T2', 'changed T3'])

      // 3. Two renames, and the failure of the script process.
      await rename('T6')
      await rename('T7')
      expect(states.get(7)).toMatchObject({ title: 'T7', renames: 4 })
      const down = new Promise<string>((resolve) => bench?.host.onDown(resolve))
      process.kill(bench.host.pid, 'SIGKILL')
      await down

      // 4. Two renames after the failure: the title changes, `renames` stays, the part holds the fault.
      await rename('T8')
      await rename('T9')
      expect(states.get(9)).toMatchObject({ title: 'T9', renames: 4 })
      expect(states.get(9)?.update.fault).toMatchObject({ script: 'workbench scripts' })

      // 5. A rewind to a position before the failure.
      expect(await client.submit(hubInputs.rewind(3))).toEqual({ ok: true, seq: 10 })
      expect(states.get(10)).toMatchObject({ title: 'T3', renames: 2 })
      expect(states.get(10)?.update.fault).toBeNull()
      expect(states.get(10)?.update).toEqual(states.get(3)?.update)

      // 6. A rewind to a position after the failure.
      expect(await client.submit(hubInputs.rewind(8))).toEqual({ ok: true, seq: 11 })
      expect(states.get(11)).toMatchObject({ title: 'T8', renames: 4 })
      expect(states.get(11)?.update.fault).toMatchObject({ script: 'workbench scripts' })
      expect(states.get(11)?.update).toEqual(states.get(8)?.update)

      // 7. The record.
      const record = live.record()
      expect(record.filter((input) => input.type === 'hub/rewind').map((input) => input.seq)).toEqual([5, 10, 11])
      expect(record.filter((input) => input.source === 'scripts' && input.seq > 7)).toEqual([])
      expect(live.status).toBe('running')
    },
    TEST_LIMIT_MS,
  )

  it(
    'restores the first run after the failure of the script process during a replay',
    async () => {
      scripts = await makeScripts(ENDS_AT_CALL_6)
      const model = await makeModel()
      folders.push(scripts, model)
      let hub: Hub | undefined
      const states = new Map<number, Snapshot>()
      bench = await startWorkbench({
        scripts,
        model,
        onHub: (started) => {
          hub = started
          snapshots(started, states)
        },
      })
      const live = hub as Hub
      const client = live.attach({ id: 'client', kind: 'input' })
      const downs = collector<string>(WAIT_LIMIT_MS)
      bench.host.onDown((message) => {
        downs.push(message)
      })
      for (const title of ['T2', 'T3', 'T4', 'T5']) {
        expect((await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: title }))).ok).toBe(
          true,
        )
      }
      expect(states.get(5)).toMatchObject({ title: 'T5', renames: 4 })

      // The replay of the input 3 is the 6th call.
      expect(await client.submit(hubInputs.rewind(4))).toEqual({ ok: true, seq: 6 })
      await downs.until(() => true)
      expect(states.get(6)).toMatchObject({ title: 'T4', renames: 3 })
      expect(states.get(6)?.update).toEqual(states.get(4)?.update)

      expect(await client.submit(hubInputs.rewind(3))).toEqual({ ok: true, seq: 7 })
      expect(states.get(7)).toMatchObject({ title: 'T3', renames: 2 })
      expect(states.get(7)?.update).toEqual(states.get(3)?.update)
      expect(states.get(7)?.update.fault).toBeNull()

      await vi.waitFor(
        async () => {
          const stored = JSON.parse(await readFile(join(model, 'state.json'), 'utf8')) as StoredState
          expect(fieldsOf(stored)).toMatchObject({ [TITLE]: 'T3', [RENAMES]: 2 })
        },
        { timeout: WAIT_LIMIT_MS, interval: 50 },
      )

      expect(downs.items).toEqual(['The workbench script process ended with the exit code 3.'])
      expect(bench.lines.filter((line) => line.startsWith('wishem: the workbench scripts stopped:'))).toHaveLength(1)
      expect(live.record().filter((input) => input.source === 'scripts' && input.seq > 5)).toEqual([])
      expect(live.status).toBe('running')
    },
    TEST_LIMIT_MS,
  )
})
