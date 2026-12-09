import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import path from 'node:path'
import { constructInputs, createConstructList } from '@thrashplay/wishem-construct-manager'
import { attachConstructManager, inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import type { ConstructManager, InProcessConstruct } from '@thrashplay/wishem-construct-manager/node'
import { createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  baseArgs,
  cleanup,
  copyProject,
  COUNTER,
  COUNT_FIELD,
  countTest,
  CREATURE_BODY,
  DEFEATED_FIELD,
  HERO_BEACON,
  keep,
  run,
  snapshot,
  start,
  X_FIELD,
  HERO_BODY,
  HERO_SWORD,
} from '../test-support/kept-play-test.ts'

/**
 * Measured (plain run): a command with two play-tests takes 0.5 s, the line of the construct process comes in 0.3 s,
 * and the end of the command after Ctrl+C takes 2.1 s (the construct process stops in the limit of its stop).
 * Each limit is at least 3 times the measured time. Each wait has its own limit, below the test timeout.
 */
const RUN_MS = 15_000
const LINE_MS = 15_000
const ENTER_MS = 15_000
const EXIT_MS = 15_000
const GONE_MS = 10_000
const PLAY_MS = 10_000
const TEST_MS = 90_000

const BEACON_SERVICE = 'http://fake-image.invalid'
const ENTERED = 'entered the handler'
const PROCESS_LINE = /^wishem: test: construct process (\d+)$/

afterEach(async () => {
  await cleanup()
}, 30_000)

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * A handler that prints a line and waits until the marker file exists. The test never writes the marker.
 */
const hold = (marker: string) =>
  `import { existsSync } from 'node:fs'
export default {
  'time/advance': () => {
    console.log('${ENTERED}')
    while (!existsSync(${JSON.stringify(marker)})) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
    return undefined
  },
}
`

describe('wishem test changes nothing', { timeout: TEST_MS }, () => {
  let service: Server | undefined
  let manager: ConstructManager | undefined
  let hub: Hub | undefined

  afterEach(async () => {
    await manager?.close()
    hub?.stop()
    manager = undefined
    hub = undefined
    await new Promise<void>((resolve) => {
      if (service === undefined) {
        resolve()
      } else {
        service.close(() => {
          resolve()
        })
      }
    })
    service = undefined
  }, 30_000)

  const fight = async () => {
    const project = await copyProject('agent/fixtures/play-test')
    await keep(project, 'a-ping', {
      rule: 'a ping of the beacon changes no value',
      steps: [{ send: { component: HERO_BEACON, name: 'ping' } }, { advance: { ticks: 2 } }],
      expect: [{ step: 2, component: CREATURE_BODY, field: DEFEATED_FIELD, value: false }],
    })
    await keep(project, 'b-defeat', {
      rule: 'a hero at x 4 that swings defeats the creature',
      steps: [
        { set: { component: HERO_BODY, field: X_FIELD, value: 4 } },
        { send: { component: HERO_SWORD, name: 'swing' } },
        { advance: { ticks: 1 } },
      ],
      expect: [{ step: 3, component: CREATURE_BODY, field: DEFEATED_FIELD, value: true }],
    })
    return project
  }

  it('changes no file of the project, also none of .wishem/, and runs no task', async () => {
    const requests: string[] = []
    service = createServer((request, response) => {
      requests.push(`${request.method ?? ''} ${request.url ?? ''}`)
      response.end('{}')
    })
    await new Promise<void>((resolve) => service?.listen(0, '127.0.0.1', resolve))
    const address = service.address()
    const url = `http://127.0.0.1:${String(typeof address === 'object' && address !== null ? address.port : 0)}`
    const project = await fight()
    const beacon = path.join(project.scripts, 'Beacon.ts')
    const code = await readFile(beacon, 'utf8')
    expect(code).toContain(BEACON_SERVICE)
    await writeFile(beacon, code.replaceAll(BEACON_SERVICE, url))
    const before = await snapshot(project.root)

    const result = await run(baseArgs(project), RUN_MS)

    expect(result.stdout.slice(1)).toEqual(['pass a-ping', 'pass b-defeat', 'wishem: 2 passed, 0 failed'])
    expect(result.code).toBe(0)
    expect(await snapshot(project.root)).toEqual(before)
    expect(requests).toEqual([])
  })

  it('keeps the record and the values of a construct play that is paused', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'count-adds-three', countTest(3))
    const model = (await readModelFolder(project.model)).data as Model
    hub = createHub({ subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()] })
    hub.start()
    const launch = inProcessLauncher({ productScripts: project.scripts })
    let play: InProcessConstruct | undefined
    manager = attachConstructManager({
      hub,
      log: () => undefined,
      launch: async (start_, hooks) => {
        play = (await launch(start_, hooks)) as InProcessConstruct
        return play
      },
    })
    const tester = hub.attach({ id: 'tester', kind: 'input' })
    await tester.submit(constructInputs.start('play', { running: false }))
    await vi.waitFor(
      () => {
        expect(play).toBeDefined()
        expect(hub?.record().some((input) => input.type === 'constructs/report')).toBe(true)
      },
      { timeout: PLAY_MS },
    )
    const playHub = play?.hub
    expect(playHub).toBeDefined()
    const player = playHub?.attach({ id: 'tester', kind: 'input' })
    await player?.submit({ type: 'store/set-field', payload: { component: COUNTER, field: COUNT_FIELD, value: 7 } })
    const values = () => JSON.stringify(playHub?.read().store ?? playHub?.read())
    const [playRecord, record, playValues] = [playHub?.record(), hub.record(), values()]
    expect(playValues).toContain('7')

    const result = await run(baseArgs(project), RUN_MS)

    expect(result.code).toBe(0)
    expect(playHub?.record()).toEqual(playRecord)
    expect(values()).toBe(playValues)
    expect(hub.record()).toEqual(record)
  })
})

describe('wishem test with Ctrl+C', { timeout: TEST_MS }, () => {
  it('ends the command, leaves no process, and changes no file', async () => {
    {
      const project = await copyProject('sample-product')
      await writeFile(path.join(project.scripts, 'Count.ts'), hold(path.join(project.scripts, 'release.marker')))
      await keep(project, 'count-adds-three', countTest(3))
      const before = await snapshot(project.root)

      const running = start(baseArgs(project), { WISHEM_TEST_PROCESS_LINES: '1' })
      let pid = 0
      await vi.waitFor(
        () => {
          const line = running.stdout().find((candidate) => PROCESS_LINE.test(candidate))
          expect(line).toBeDefined()
          pid = Number(PROCESS_LINE.exec(line ?? '')?.[1])
        },
        { timeout: LINE_MS, interval: 25 },
      )
      await vi.waitFor(
        () => {
          expect(running.stdout().some((line) => line.endsWith(`output: ${ENTERED}`))).toBe(true)
        },
        { timeout: ENTER_MS, interval: 25 },
      )
      expect(isAlive(pid)).toBe(true)
      const group = running.child.pid ?? 0

      running.child.kill('SIGINT')
      const code = await Promise.race([
        running.exit,
        new Promise<string>((resolve) =>
          setTimeout(() => {
            resolve('the command did not end')
          }, EXIT_MS),
        ),
      ])

      expect(code).toBe(130)
      await vi.waitFor(
        () => {
          expect(isAlive(pid)).toBe(false)
          expect(processesOf(group)).toEqual([])
        },
        { timeout: GONE_MS, interval: 50 },
      )
      expect(running.stdout().filter((line) => line.startsWith('pass ') || line.startsWith('FAIL '))).toEqual([])
      expect(await snapshot(project.root)).toEqual(before)
    }
  })
})

/**
 * The process IDs of the process group `group`.
 */
const processesOf = (group: number): number[] => {
  try {
    return execFileSync('pgrep', ['-g', String(group)], { encoding: 'utf8' })
      .split('\n')
      .filter((line) => line !== '')
      .map(Number)
  } catch {
    return []
  }
}
