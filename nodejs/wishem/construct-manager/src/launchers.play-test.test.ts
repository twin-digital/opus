import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TimePart } from '@thrashplay/wishem-clock'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Input, RecordedInput, RemoteLink } from '@thrashplay/wishem-hub'
import {
  COLOR_COMPONENT,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { childProcessLauncher, inProcessLauncher } from './launchers.js'
import type {
  InProcessConstruct,
  LaunchedConstruct,
  ProductConstructLauncher,
  ProductConstructStart,
} from './launchers.js'
import { collector, writeWhole } from './script-host/attach-test-support.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

const TEST_MS = 120_000
/**
 * The limit of a start of a construct process.
 */
const START_MS = 15_000
/**
 * The limit of each wait for an event.
 */
const WAIT_MS = 10_000
const INPUT = 'wish-1'

const countBy = (step: number) =>
  `export default { 'time/advance': ({ count }) => ({ count: Number(count) + ${String(step)} }) }\n`

const PING = `const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 30 } })
export default {
  ping: task(async (_props, { bytes }) => {
    await bytes.put(new Uint8Array([1, 2, 3]), 'application/octet-stream')
  }),
}
`

const advance: Input = { type: 'time/advance', payload: { ms: 50 } }
const setRunning: Input = { type: 'time/set-running', payload: { running: true } }
const setCount: Input = {
  type: 'store/set-field',
  payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 7 },
}
const ping: Input = { type: 'update/send', payload: { component: COLOR_COMPONENT, name: 'ping' } }

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const folders: string[] = []
const launched: LaunchedConstruct[] = []
const links: RemoteLink[] = []

afterEach(async () => {
  try {
    for (const link of links.splice(0)) {
      link.close()
    }
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    for (const folder of folders) {
      expect(await untilNone(folder, WAIT_MS)).toEqual([])
    }
  } finally {
    for (const folder of folders.splice(0)) {
      for (const pid of processesOf(folder)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      rmSync(folder, { recursive: true, force: true })
    }
  }
}, 30_000)

/**
 * Copies the sample scripts to `scripts` in a new temporary folder.
 */
const copyScripts = (): string => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-scripts-load-play-test-')))
  folders.push(root)
  const scripts = join(root, 'scripts')
  cpSync(SAMPLE_SCRIPTS, scripts, { recursive: true })
  return scripts
}

const open = async (launch: ProductConstructLauncher, playTest: boolean) => {
  const start: ProductConstructStart = {
    id: playTest ? 'play-test-1' : 'play',
    model,
    running: false,
    bytes: {},
    ...(playTest ? { playTest: { input: INPUT } } : {}),
  }
  const construct = await launch(start)
  launched.push(construct)
  const applied = collector<RecordedInput>(WAIT_MS)
  const times = collector<number>(WAIT_MS)
  construct.reader.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
      times.push((construct.reader.read().time as TimePart).now)
    }
  })
  const submit = async (input: Input): Promise<number> => {
    const result = await construct.input.submit(input)
    if (!result.ok) {
      throw new Error(JSON.stringify(result))
    }
    await applied.until((item) => item.seq === result.seq)
    return result.seq
  }
  const countOf = () =>
    (construct.reader.read().store as Model).entities
      .find((entity) => entity.id === SAMPLE_ENTITY)
      ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]
  const timeOf = () => construct.reader.read().time as TimePart
  const updateOf = () => construct.reader.read().update as UpdatePart
  const taskOf = () => (construct.reader.read().tasks as TasksPart)[COLOR_COMPONENT]
  return { construct, applied, times, submit, countOf, timeOf, updateOf, taskOf }
}

const typesOf = (inputs: readonly RecordedInput[]) => inputs.map((input) => input.type)

/**
 * `make` gives a launcher. `onScan` gets each scan of an in-process watch.
 */
const launchers = [
  [
    'inProcessLauncher',
    (productScripts: string, onScan?: () => void) =>
      inProcessLauncher({ productScripts, ...(onScan === undefined ? {} : { onScriptsScan: onScan }) }),
  ],
  ['childProcessLauncher', (productScripts: string) => childProcessLauncher({ productScripts, startMs: START_MS })],
] as const

describe.each(launchers)(
  '%s with playTest',
  (_name, make: (scripts: string, onScan?: () => void) => ProductConstructLauncher) => {
    it(
      'starts no clock',
      async () => {
        const launch = make(copyScripts())
        const test = await open(launch, true)
        expect(await test.submit(setRunning)).toBe(2)
        const control = await open(launch, false)
        await control.submit(setRunning)
        await control.times.until((now) => now >= 1000)
        // No input came between the two sends.
        expect(await test.submit(setRunning)).toBe(3)
        expect(test.timeOf()).toMatchObject({ running: true, ticks: 0 })
      },
      TEST_MS,
    )

    it(
      'runs the code of its start',
      async () => {
        const scripts = copyScripts()
        const onScan = vi.fn()
        const test = await open(make(scripts, onScan), true)
        const control = await open(make(scripts), false)
        await test.submit(setCount)
        // The two reloads of the control are the hold for the child process. In process, `onScan` is the check.
        for (const [step, version] of [
          [10, 2],
          [20, 3],
        ]) {
          await writeWhole(join(scripts, 'Count.ts'), countBy(step))
          await control.times.until(() => control.updateOf().version === version)
        }
        await test.submit(advance)
        expect(typesOf(test.applied.items)).toEqual(['store/set-field', 'time/advance'])
        expect(test.updateOf().version).toBe(1)
        expect(test.countOf()).toBe(8)
        expect(onScan).not.toHaveBeenCalled()
      },
      TEST_MS,
    )
  },
)

describe('inProcessLauncher with playTest', () => {
  it(
    'records the inputs from the source playTest.input and attaches no construct-manager input',
    async () => {
      const test = await open(inProcessLauncher({ productScripts: copyScripts() }), true)
      await test.submit(advance)
      const { hub } = test.construct as InProcessConstruct
      expect(hub.record().map((input) => [input.type, input.source])).toEqual([
        ['update/start', 'scripts'],
        ['time/advance', INPUT],
      ])
      expect(() => hub.attach({ id: INPUT, kind: 'input' })).toThrow('The subsystem ID "wish-1" is in use.')
      hub.attach({ id: 'construct-manager', kind: 'input' }).close()
    },
    TEST_MS,
  )

  it(
    'runs no task',
    async () => {
      const scripts = copyScripts()
      writeFileSync(join(scripts, 'Color.ts'), PING)
      const test = await open(inProcessLauncher({ productScripts: scripts }), true)
      await test.submit(ping)
      const { hub } = test.construct as InProcessConstruct
      hub.attach({ id: 'task-runner', kind: 'input' }).close()
      expect(test.taskOf()).toMatchObject({ status: 'working' })
      expect(typesOf(hub.record())).toEqual(['update/start', 'update/send'])
    },
    TEST_MS,
  )
})

describe('childProcessLauncher with playTest', () => {
  const attachByLink = async (linkUrl: string, id: string): Promise<void> => {
    const socket = new WebSocket(linkUrl)
    const timer = setTimeout(() => {
      socket.close()
    }, WAIT_MS)
    try {
      links.push(await openLink(await webSocketChannel(socket), [{ id, kind: 'input' }]))
    } finally {
      clearTimeout(timer)
    }
  }

  it(
    'sends from the source playTest.input in a process with the permission model, which close ends',
    async () => {
      const launch = childProcessLauncher({ productScripts: copyScripts(), startMs: START_MS })
      const test = await open(launch, true)
      const { pid, linkUrl } = test.construct
      expect(pid).not.toBe(process.pid)
      expect(execFileSync('ps', ['-o', 'args=', '-p', String(pid)], { encoding: 'utf8' })).toContain('--permission')
      // `update/start` is the one input before the tick.
      expect(await test.submit(advance)).toBe(2)
      expect(test.updateOf().begun).toBe(true)
      expect(test.applied.items.map((input) => [input.type, input.source])).toEqual([['time/advance', INPUT]])
      await expect(attachByLink(linkUrl, INPUT)).rejects.toMatchObject({
        reason: 'id-in-use',
        message: 'A subsystem ID is in use.',
      })
      await attachByLink(linkUrl, 'construct-manager')
      await test.construct.close()
      expect(() => process.kill(pid, 0)).toThrow('ESRCH')
    },
    TEST_MS,
  )

  it(
    'starts no task process and writes no bytes',
    async () => {
      const scripts = copyScripts()
      const controlScripts = copyScripts()
      writeFileSync(join(scripts, 'Color.ts'), PING)
      writeFileSync(join(controlScripts, 'Color.ts'), PING)
      const hash = `sha256-${'0'.repeat(64)}`
      const writeBytes = vi.fn(() => Promise.resolve(hash))
      const controlWrite = vi.fn(() => Promise.resolve(hash))
      const test = await open(childProcessLauncher({ productScripts: scripts, writeBytes, startMs: START_MS }), true)
      const control = await open(
        childProcessLauncher({ productScripts: controlScripts, writeBytes: controlWrite, startMs: START_MS }),
        false,
      )
      await test.submit(ping)
      await control.submit(ping)
      await control.applied.until((input) => input.type === 'tasks/result')
      expect(controlWrite).toHaveBeenCalledTimes(1)
      await test.submit(setCount)
      expect(typesOf(test.applied.items)).toEqual(['update/send', 'store/set-field'])
      expect(test.taskOf()).toMatchObject({ status: 'working' })
      expect(processesOf(scripts)).toEqual([test.construct.pid])
      expect(writeBytes).not.toHaveBeenCalled()
    },
    TEST_MS,
  )
})
