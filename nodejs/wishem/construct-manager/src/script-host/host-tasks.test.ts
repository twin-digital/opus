import { rm } from 'node:fs/promises'
import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { TaskEntry, TasksPart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, E1, MODEL, input, makeScripts, send, untilNone } from './host-test-support.js'

/** A task is a function with the registry symbol `wishem.task`. */
const CODE = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 5 } })
export default {
  generate: task(async () => ({ title: 'made' })),
}
`

/** The limit of the start of the script process: at least 3 times the expected time of less than 3 seconds. */
const START_MS = 9000

describe('the part tasks in the workbench script process', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []

  afterEach(async () => {
    try {
      while (hosts.length > 0) {
        await hosts[0]?.close()
        hosts.shift()
      }
      for (const folder of folders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
    } finally {
      for (const host of hosts.splice(0)) {
        try {
          process.kill(host.pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      for (const folder of folders.splice(0)) {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }, 30_000)

  it('refuses a second update/send of a working task and applies the result of its mark', async () => {
    const folder = await makeScripts(CODE)
    folders.push(folder)
    const host = await startScriptHost({ folder, startTimeoutMs: START_MS })
    hosts.push(host)
    const read = (tasks: TasksPart) => ({ read: () => ({ store: MODEL, tasks }) })
    const started = host.update.apply(host.update.initial, input('update/start'), read({}))
    const marked = host.update.apply(started, send('generate'), read({}))
    const [mark] = marked.marks
    expect(mark).toMatchObject({ component: C1, entity: E1 })
    const { component: _component, ...rest } = mark
    const entry: TaskEntry = { ...rest, status: 'working', error: null, progress: null }
    const tasks: TasksPart = { [C1]: entry }

    let refused: unknown
    try {
      host.update.apply(marked, send('generate'), read(tasks))
    } catch (error) {
      refused = error
    }
    expect(refused).toBeInstanceOf(InputRefusedError)
    expect((refused as InputRefusedError).problems).toEqual([
      expect.objectContaining({ message: `The task of the component ${C1} is working.` }),
    ])

    const applied = host.update.apply(
      marked,
      input('tasks/result', { component: C1, seq: entry.seq, result: { title: 'made' } }),
      read(tasks),
    )
    expect(applied.fault).toBeNull()
    expect(applied.taskResult).toEqual({ seq: entry.seq, component: C1, error: null })
    expect(applied.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, value: 'made' } }])
  }, 60_000)
})
