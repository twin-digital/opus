// Runs the scenario "A change while play runs" of `wishem start` with the command as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructEntry, ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const workbenchModel = path.join(packageRoot, '..', 'workbench', 'model')
const sampleModel = path.join(packageRoot, '..', 'sample-product', 'model')
const sampleScripts = path.join(packageRoot, '..', 'sample-product', 'scripts')

/**
 * Each wait has its own limit: at least 3 times the expected time.
 */
const START_MS = 15000
const RELOAD_MS = 10000
const STEP_MS = 5000

interface Client {
  port: Port
  close: () => void
}

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const until = async (check: () => boolean, describeState: () => string, ms: number) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${describeState()}`)
    }
    await wait(25)
  }
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${String(pid)}/stat`, 'utf8'))
  } catch {
    return false
  }
}

const countOf = (client: Client) =>
  Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(client.port.read().store))?.[1])

describe('the command loads a changed script again while play runs', () => {
  let folder = ''
  let model = ''
  let product = ''
  let scripts = ''
  const runs: Run[] = []
  const clients: Client[] = []

  /**
   * Writes `Count.ts` in one step. It prints its process ID when it loads.
   */
  const writeStep = (step: number) => {
    const temporary = path.join(folder, 'Count.ts.tmp')
    writeFileSync(
      temporary,
      [
        "console.log('pid ' + process.pid)",
        `export default { 'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + ${String(step)} } : undefined) }`,
      ].join('\n'),
    )
    renameSync(temporary, path.join(scripts, 'Count.ts'))
  }

  const connect = async (address: string, id: string): Promise<Client> => {
    const socket = new WebSocket(address)
    const link = await openLink(await webSocketChannel(socket), [{ id, kind: 'input' }])
    const client = {
      port: link.ports[id],
      close: () => {
        link.close()
      },
    }
    clients.push(client)
    return client
  }

  const entryOf = (command: Client): ConstructEntry | undefined =>
    (command.port.read().constructs as ConstructList).constructs.play

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'wishem-command-reload-guide-'))
    model = path.join(folder, 'model')
    product = path.join(folder, 'product')
    scripts = path.join(folder, 'scripts')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(sampleModel, product, { recursive: true })
    cpSync(sampleScripts, scripts, { recursive: true })
    writeStep(1)
  })

  afterEach(async () => {
    clients.splice(0).forEach((client) => {
      client.close()
    })
    const pids = new Set<number>()
    try {
      for (const run of runs.splice(0)) {
        const group = run.child.pid ?? 0
        if (Number.isInteger(group) && group > 1) {
          try {
            // The group holds the command, the check child, and each product construct process.
            process.kill(-group, 'SIGKILL')
          } catch {
            // The group ended.
          }
        }
        for (const match of run.output().matchAll(/: pid (\d+)/g)) {
          pids.add(Number(match[1]))
        }
        await run.exit
      }
      for (const pid of pids) {
        await until(
          () => !alive(pid),
          () => `the process ${String(pid)} is alive`,
          5000,
        )
      }
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  it('shows the line of the reload, keeps the process, and adds 10 at each tick', { timeout: 60000 }, async () => {
    const child = spawn(
      process.execPath,
      [cli, 'start', model, '--product', product, '--product-scripts', scripts, '--port', '0'],
      { detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const run: Run = {
      child,
      output: () => text,
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
    runs.push(run)
    await until(
      () => text.includes('link at') || child.exitCode !== null,
      () => text,
      START_MS,
    )
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(text)?.[1] ?? ''
    const command = await connect(address, 'reload-command')
    expect(await command.port.submit(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
    await until(
      () => entryOf(command)?.status === 'running' && entryOf(command)?.link !== undefined,
      () => text,
      START_MS,
    )
    const playPid = Number(/construct play runs in the process (\d+)/.exec(text)?.[1])
    const play = await connect(entryOf(command)?.link ?? '', 'reload-play')

    const tick = async () => {
      const from = countOf(play)
      const input = { type: 'time/advance', payload: { ms: 50 } }
      expect(await command.port.submit(constructInputs.send('play', input as never))).toMatchObject({ ok: true })
      await until(
        () => countOf(play) > from,
        () => JSON.stringify(play.port.read().store),
        STEP_MS,
      )
      return countOf(play) - from
    }
    expect(await tick()).toBe(1)

    writeStep(10)
    await until(
      () => text.includes('wishem: construct play: the scripts are loaded again (version 2): Count\n'),
      () => text,
      RELOAD_MS,
    )
    const loads = [...text.matchAll(/wishem: construct play: pid (\d+)/g)].map((match) => Number(match[1]))
    expect(loads).toEqual([playPid, playPid])
    expect(playPid).not.toBe(child.pid)
    expect(await tick()).toBe(10)
  })
})
