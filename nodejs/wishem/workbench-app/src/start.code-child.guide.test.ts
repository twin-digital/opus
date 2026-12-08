// @vitest-environment node
// The step 9 of the test guide of the code in the state (#1013): the `start` script as a child process, a killed script
// process, a rewind while it is down, and a start after a write that a kill cut.
import { spawn, type ChildProcess } from 'node:child_process'
import { renameSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  RENAMES,
  TITLE,
  APP_BAR_COMPONENT,
  fieldOf,
  makeGuideFolders,
  mark,
  read,
  removeGuideFolders,
  rewindInput,
  save,
  untilNoProcess,
  type Client,
  type GuideFolders,
} from './test/code-guide.js'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'

const TEST_LIMIT_MS = 120_000
const WAIT_LIMIT_MS = 30_000
const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('the code in the state: the guide step 9, with the start script as a child process', () => {
  let folders: GuideFolders
  const runs: Run[] = []
  const clients: Client[] = []
  const waiters = new Set<() => void>()
  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }

  /**
   * Waits at most `WAIT_LIMIT_MS` until the check is true. The check runs after each output and each applied input.
   */
  const until = (check: () => boolean, what: string, run?: Run) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(test)
        reject(new Error(`no ${what} in ${String(WAIT_LIMIT_MS)} ms. Output:\n${run?.output() ?? ''}`))
      }, WAIT_LIMIT_MS)
      const test = () => {
        if (check()) {
          clearTimeout(timer)
          waiters.delete(test)
          resolve()
        }
      }
      waiters.add(test)
      test()
    })

  /**
   * Starts the script in its own process group.
   */
  const start = (): Run => {
    const child = spawn(
      'node',
      [
        script,
        '--model',
        folders.wb,
        '--scripts',
        folders.wbs,
        '--views',
        folders.wbv,
        '--no-view-types',
        '--port',
        '0',
        '--hub-port',
        '0',
      ],
      { detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let text = ''
    const add = (chunk: Buffer) => {
      text += chunk.toString()
      notify()
    }
    child.stdout.on('data', add)
    child.stderr.on('data', add)
    const run = {
      child,
      output: () => text,
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
    runs.push(run)
    return run
  }

  const connect = async (run: Run): Promise<Client> => {
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1] ?? ''
    const link = await openLink(await webSocketChannel(new WebSocket(address)), [
      { id: 'guide', kind: 'input' },
      { id: 'guide-watch', kind: 'output' },
    ])
    link.ports['guide-watch'].subscribe(notify)
    const client = {
      link,
      input: link.ports.guide,
      output: link.ports['guide-watch'],
      applied: [],
      close: () => {
        link.close()
      },
    }
    clients.push(client)
    return client
  }

  const started = async () => {
    const run = start()
    await until(() => run.output().includes('wishem: workbench at') || run.child.exitCode !== null, 'the start', run)
    expect(run.child.exitCode).toBeNull()
    return run
  }

  const stop = async (run: Run) => {
    run.child.kill('SIGINT')
    expect(await run.exit).toBe(0)
  }

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    clients.splice(0).forEach((client) => {
      client.close()
    })
    const pids = new Set<number>()
    for (const run of runs.splice(0)) {
      for (const match of run.output().matchAll(/scripts run in the process (\d+)/g)) {
        pids.add(Number(match[1]))
      }
      if (run.child.pid !== undefined && run.child.exitCode === null && run.child.signalCode === null) {
        try {
          process.kill(-run.child.pid, 'SIGKILL')
        } catch {
          // the group ended
        }
        await run.exit
      }
    }
    for (const pid of pids) {
      if (alive(pid)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // the process ended
        }
      }
    }
    const left = await untilNoProcess(folders.root)
    removeGuideFolders(folders)
    expect(left).toEqual([])
  })

  it(
    'restores a file while the script process is down, and repairs a cut write at the next start',
    { timeout: TEST_LIMIT_MS },
    async () => {
      const appBar = join(folders.wbs, 'AppBar.ts')
      const first = read(appBar)
      const run = await started()
      const client = await connect(run)
      const pid = Number(/workbench scripts run in the process (\d+)/.exec(run.output())?.[1])
      expect(alive(pid)).toBe(true)

      // Kill the script process, edit the file, and rewind to before the edit.
      const M = await mark(client)
      process.kill(pid, 'SIGKILL')
      await until(() => !alive(pid), 'the end of the script process', run)
      const edited = first.replace('+ 1 }', '+ 10 }')
      save(appBar, edited)
      await until(
        () => (client.output.read().code as Record<string, string>)['scripts/AppBar.ts'] === edited,
        'the edit in the part',
        run,
      )
      const linesBefore = run.output().split('\n').length
      expect(await client.input.submit(rewindInput(M))).toMatchObject({ ok: true })
      await until(
        () => run.output().includes(`wishem: wrote ${appBar} (the file before it: `),
        'the line of the write',
        run,
      )
      expect(read(appBar)).toBe(first)
      expect(
        run
          .output()
          .split('\n')
          .slice(linesBefore - 1)
          .filter((line) => line.includes('loaded again')),
      ).toEqual([])
      expect(run.output().match(/workbench scripts run in the process/g)).toHaveLength(1)

      // Stop. A write that a kill cut leaves the file in `.AppBar.ts.1a2b3c4d.wishem-old`.
      await stop(run)
      renameSync(appBar, join(folders.wbs, '.AppBar.ts.1a2b3c4d.wishem-old'))

      const second = await started()
      const putBack = second.output().indexOf(`wishem: ${appBar} was put back: a write of it did not end`)
      const process_ = second.output().indexOf('wishem: workbench scripts run in the process')
      expect(putBack).toBeGreaterThanOrEqual(0)
      expect(process_).toBeGreaterThan(putBack)
      expect(read(appBar)).toBe(first)
      const again = await connect(second)
      const before = Number(fieldOf(again, RENAMES) ?? 0)
      expect(
        await again.input.submit({
          type: 'store/set-field',
          payload: { component: APP_BAR_COMPONENT, field: TITLE, value: 'Renamed' },
        }),
      ).toMatchObject({ ok: true })
      await until(() => Number(fieldOf(again, RENAMES) ?? 0) !== before, 'the change of the renames', second)
      expect(Number(fieldOf(again, RENAMES) ?? 0) - before).toBe(1)
      await stop(second)
    },
  )
})
