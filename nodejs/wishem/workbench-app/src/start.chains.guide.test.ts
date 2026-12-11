// @vitest-environment node
// Runs steps 1 to 6 of the test guide of the change 1264-task-chains with real processes and the in-process fake service.
// The clicks and the panel edits are link inputs, because the test has no browser.
// Limits: each start 25 s (expected 8 s), the link 10 s, each of 12 task or state waits 8 s (2 s), each stop wait 5 s (1 s). Sum 201 s, test timeout 240 s.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storeInputs } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { connectLink } from '@thrashplay/wishem-hub'
import type { HubEvent, Port, RecordedInput } from '@thrashplay/wishem-hub'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'chains')
const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')

const KEY = 'test-key'
const E_A = 'e_b2000000-0000-4000-8000-00000000000a'
const A = 'c_c3000000-0000-4000-8000-00000000000a'
const B = 'c_c3000000-0000-4000-8000-00000000000b'
const F_SERVICE = 'fld_a1000000-0000-4000-8000-000000000001'
const F_ROUND = 'fld_a1000000-0000-4000-8000-000000000003'
const F_SEEN = 'fld_a1000000-0000-4000-8000-000000000004'
const F_NEXT = 'fld_a1000000-0000-4000-8000-000000000005'

const START_MS = 25_000
const TASK_MS = 8_000
const STOP_MS = 5_000
const LINK_MS = 10_000
const TEST_MS = 240_000

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
  /**
   * Resolves when `count` lines hold `text` (a line that includes it): now, and after each new chunk.
   */
  lineWhen: (text: string, count: number, ms: number) => Promise<void>
  countOf: (text: string) => number
}

/**
 * Rejects after `ms`. The limit of one wait.
 */
const within = <T>(promise: Promise<T>, what: string, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Resolves when `check` holds for the state of the port: now, and after each event.
 */
const stateWhen = (port: Port, check: (state: Record<string, unknown>) => boolean, what: string, ms: number) => {
  let off: () => void = () => undefined
  return within(
    new Promise<void>((resolve) => {
      if (check(port.read())) {
        resolve()
        return
      }
      off = port.subscribe(() => {
        if (check(port.read())) {
          resolve()
        }
      })
    }),
    what,
    ms,
  ).finally(() => {
    off()
  })
}

const tasksOf = (port: Port) => port.read().tasks as Partial<TasksPart>
const faultOf = (port: Port) => (port.read().update as UpdatePart).fault

const fieldOf = (port: Port, component: string, field: string): unknown => {
  const model = port.read().store as { entities: { components: { id: string; fields: Record<string, unknown> }[] }[] }
  return model.entities.flatMap((entity) => entity.components).find((item) => item.id === component)?.fields[field]
}

/**
 * The pids of the processes whose command line holds `folder`.
 */
const processesOf = (folder: string) =>
  readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name) && Number(name) !== process.pid)
    .filter((name) => {
      try {
        return readFileSync(`/proc/${name}/cmdline`, 'utf8').includes(folder)
      } catch {
        return false
      }
    })
    .map(Number)

/**
 * Resolves with the pids that still run after the stop, at most after `ms`.
 */
const leftAfter = async (folder: string, ms: number) => {
  let left = processesOf(folder)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        left = processesOf(folder)
        if (left.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: ms, interval: 25 },
    )
    .catch(() => undefined)
  return left
}

describe('the test guide: a chain of tasks and a cycle', () => {
  let folder = ''
  let service: FakeImageService | undefined
  const runs: Run[] = []
  const closers: (() => void)[] = []

  /**
   * Starts the workbench in its own process group.
   */
  const start = (): Run => {
    const child = spawn(
      'node',
      [
        script,
        '--model',
        join(folder, 'model'),
        '--scripts',
        join(folder, 'scripts'),
        '--views',
        join(folder, 'views'),
        '--no-view-types',
        '--port',
        '0',
        '--hub-port',
        '0',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
    )
    let text = ''
    const waiting: (() => void)[] = []
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
      waiting.splice(0).forEach((notify) => {
        notify()
      })
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    void exit.then(() => {
      waiting.splice(0).forEach((notify) => {
        notify()
      })
    })
    const lines = () => text.split('\n')
    const countOf = (what: string) => lines().filter((line) => line.includes(what)).length
    const lineWhen = (what: string, count: number, ms: number) =>
      within(
        new Promise<void>((resolve, reject) => {
          const check = () => {
            if (countOf(what) >= count) {
              resolve()
            } else if (child.exitCode !== null || child.signalCode !== null) {
              reject(new Error(`the process ended before the line ${what}:\n${text}`))
            } else {
              waiting.push(check)
            }
          }
          check()
        }),
        `the line ${what} ${String(count)} times:\n${text}`,
        ms,
      )
    const run = { child, output: () => text, exit, lineWhen, countOf }
    runs.push(run)
    return run
  }

  /**
   * Sends SIGTERM to the process group and waits for the exit. Exit code 0 is not expected (#1188).
   */
  const stop = async (run: Run) => {
    if (run.child.pid !== undefined) {
      process.kill(-run.child.pid, 'SIGTERM')
    }
    await within(run.exit, `the exit of the process group:\n${run.output()}`, STOP_MS)
    expect(await leftAfter(folder, STOP_MS)).toEqual([])
  }

  const open = async (url: string): Promise<Port> => {
    let first: ((port: Port) => void) | undefined
    const opened = new Promise<Port>((resolve) => {
      first = resolve
    })
    const client = connectLink({
      url,
      createSocket: (address) => new WebSocket(address),
      subsystems: [{ prefix: 'guide-page', kind: 'input' }],
      firstDelayMs: 50,
      maxDelayMs: 200,
      onLink: ([port]) => {
        first?.(port)
        first = undefined
      },
    })
    closers.push(() => {
      client.close()
    })
    return within(opened, `the link ${url}`, LINK_MS)
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-chains-guide-'))
    cpSync(fixture, folder, { recursive: true })
  })

  // The kill of each process group and the folder removal stay in the hook, also after a failure.
  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    try {
      service?.release()
      await within(service?.close() ?? Promise.resolve(), 'the stop of the service', STOP_MS)
    } finally {
      service = undefined
      for (const run of runs.splice(0)) {
        try {
          if (run.child.pid !== undefined) {
            process.kill(-run.child.pid, 'SIGKILL')
          }
        } catch {
          // The group is gone.
        }
      }
      processesOf(folder).forEach((pid) => {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      })
      rmSync(folder, { recursive: true, force: true })
    }
  }, 60_000)

  it(
    'does steps 1 to 6: a chain, a cycle, a refused write, and the warning at the start',
    { timeout: TEST_MS },
    async () => {
      // Step 1: the fake service. The URL of its path is the field `service`.
      service = await startFakeImageService({ key: KEY })
      const url = `${service.url}${FAKE_IMAGE_PATH}`

      // Step 2: the start.
      const first = start()
      await first.lineWhen('wishem: link at ', 1, START_MS)
      const linkUrl = /wishem: link at (\S+)/.exec(first.output())?.[1] ?? ''
      expect(first.output()).not.toContain('ExperimentalWarning')
      expect(first.output()).not.toContain('wishem: warning in state.json')
      const hub = await open(linkUrl)
      const record: RecordedInput[] = []
      closers.push(
        hub.subscribe((event: HubEvent) => {
          if (event.type === 'applied') {
            record.push(event.input)
          }
        }),
      )
      const started = (name: string, component: string) => `wishem: the task ${name} of ${component} started`
      const ended = (name: string, component: string) => `wishem: the task ${name} of ${component} ended`
      const setField = (component: string, field: string, value: string) =>
        hub.submit(storeInputs().setField({ component, field, value }))
      const idle = (component: string) =>
        stateWhen(hub, () => tasksOf(hub)[component]?.status === 'idle', `the task of ${component} is idle`, TASK_MS)

      // The change of `service` starts `changed` of A, which writes nothing.
      expect((await setField(A, F_SERVICE, url)).ok).toBe(true)
      await first.lineWhen(ended('changed', A), 1, TASK_MS)
      await idle(A)

      // Step 3: generate A. The chain ends in B, and the service gets one request.
      expect((await hub.submit({ type: 'update/send', payload: { component: A, name: 'generate' } })).ok).toBe(true)
      await first.lineWhen(ended('generate', A), 1, TASK_MS)
      await first.lineWhen(started('changed', B), 1, TASK_MS)
      await first.lineWhen(ended('changed', B), 1, TASK_MS)
      await stateWhen(hub, () => fieldOf(hub, B, F_SEEN) === 1, 'seen of B is 1', TASK_MS)
      await idle(B)
      expect(first.countOf(started('generate', A))).toBe(1)
      expect(fieldOf(hub, A, F_ROUND)).toBe(1)
      expect(fieldOf(hub, B, F_ROUND)).toBe(1)
      expect(service.requests()).toHaveLength(1)
      expect(tasksOf(hub)[B]?.path).toEqual([A, B])
      const resultOfB = record.find(
        (input) => input.type === 'tasks/result' && (input.payload as { component?: string }).component === B,
      )
      expect(resultOfB?.payload).toMatchObject({ component: B, path: [A, B] })
      expect(fieldOf(hub, A, 'fld_a1000000-0000-4000-8000-000000000002')).toBe(FAKE_PNG_HASH)

      // Step 4: `next` of B refers to A. The task of B writes nothing, because the event has no `round`.
      expect((await setField(B, F_NEXT, A)).ok).toBe(true)
      await first.lineWhen(started('changed', B), 2, TASK_MS)
      await first.lineWhen(ended('changed', B), 2, TASK_MS)
      await idle(B)
      const setNext = record.find(
        (input) =>
          input.type === 'store/set-field' &&
          JSON.stringify(input.payload).includes(F_NEXT) &&
          JSON.stringify(input.payload).includes(`"${A}"`),
      )
      expect(setNext).toBeDefined()
      expect(fieldOf(hub, B, F_SEEN)).toBe(1)
      expect(service.requests()).toHaveLength(1)

      // Step 5: generate A again. The write of B into A enters the cycle, and the task of B fails.
      const resultsBefore = record.filter((input) => input.type === 'tasks/result').length
      expect((await hub.submit({ type: 'update/send', payload: { component: A, name: 'generate' } })).ok).toBe(true)
      await first.lineWhen(
        `wishem: the task changed of ${B} failed: The write through the reference "next" enters a cycle: ${A} -> ${B} -> ${A}.`,
        1,
        TASK_MS,
      )
      await stateWhen(hub, () => tasksOf(hub)[B]?.status === 'failed', 'the task of B failed', TASK_MS)
      expect(tasksOf(hub)[B]).toMatchObject({ status: 'failed', cycle: [A, B, A], path: [A, B] })
      expect(tasksOf(hub)[A]).toMatchObject({ status: 'idle', cycle: [A, B, A] })
      expect(fieldOf(hub, A, F_ROUND)).toBe(2)
      expect(fieldOf(hub, B, F_ROUND)).toBe(2)
      expect(fieldOf(hub, B, F_SEEN)).toBe(1)
      expect(faultOf(hub)).toBeNull()
      const results = record.filter((input) => input.type === 'tasks/result').slice(resultsBefore)
      expect(results.map((input) => (input.payload as { component: string }).component)).toEqual([A, B])
      expect(results[1]?.payload).toMatchObject({ component: B, path: [A, B] })
      expect(service.requests()).toHaveLength(2)

      // Step 6: stop, and start again. The warning names the cycle.
      await stop(first)
      const second = start()
      await second.lineWhen(
        `: Entity ${E_A} has the field "next" of "Stage", which refers to the component "${B}", and the component references make a cycle: ${A} -> ${B} -> ${A}`,
        1,
        START_MS,
      )
      expect(second.output()).toMatch(/wishem: warning in state\.json:\d+:\d+: Entity /)
      await second.lineWhen('wishem: link at ', 1, START_MS)
      await stop(second)
    },
  )
})
