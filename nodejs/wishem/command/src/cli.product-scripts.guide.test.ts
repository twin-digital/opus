// Runs the scenarios of the product scripts of `wishem start` with the command as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructEntry, ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'
import { alive, untilGone } from './test/bytes-guide.js'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const workbenchModel = path.join(packageRoot, '..', 'workbench', 'model')
const sampleModel = path.join(packageRoot, '..', 'sample-product', 'model')
const sampleScripts = path.join(packageRoot, '..', 'sample-product', 'scripts')
const EXIT_3 = 'The process of the construct ended with the exit code 3.'

interface Client {
  port: Port
  close: () => void
}

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

const until = async (check: () => boolean, describeState: () => string, ms = 15000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

/**
 * The pids that the text names.
 */
const pidsIn = (text: string): number[] => [...text.matchAll(/: pid (\d+)/g)].map((match) => Number(match[1]))

/**
 * Waits for the end of the command; fails with the output after the limit.
 */
const ended = async (run: Run, ms = 30000) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`the command did not end in ${String(ms)} ms: ${run.output()}`))
    }, ms)
  })
  try {
    return await Promise.race([run.exit, limit])
  } finally {
    clearTimeout(timer)
  }
}

const countAndTicks = (client: Client) => {
  const state = client.port.read()
  return {
    count: Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(state.store))?.[1]),
    ticks: (state.time as { ticks: number }).ticks,
  }
}

describe('the command loads the product scripts', () => {
  let folder = ''
  let model = ''
  let product = ''
  let scripts = ''
  const runs: Run[] = []
  const clients: Client[] = []

  /**
   * Writes `Count.ts`. It writes its process ID when it loads. `handlers` is the body of the default export.
   */
  const writeCount = (handlers: string) => {
    // One step: a temporary file outside the folder of the scripts, and a rename.
    writeFileSync(
      path.join(folder, 'Count.ts.tmp'),
      ["console.log('pid ' + process.pid)", `export default { ${handlers} }`].join('\n'),
    )
    renameSync(path.join(folder, 'Count.ts.tmp'), path.join(scripts, 'Count.ts'))
  }

  const reloadsOf = (run: Run) => [...run.output().matchAll(/the scripts are loaded again/g)].length

  /**
   * Writes `Count.ts` while a construct runs, and waits for the reload of the construct.
   */
  const writeCountAndWait = async (run: Run, handlers: string) => {
    const before = reloadsOf(run)
    writeCount(handlers)
    await until(
      () => reloadsOf(run) > before,
      () => run.output(),
      10000,
    )
  }

  const writeStep = (step: number) => {
    writeCount(
      `'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + ${String(step)} } : undefined)`,
    )
  }

  // The scripts print their pid when they load. They have no file access.
  const loaded = () => runs.flatMap((run) => pidsIn(run.output()))

  const start = (args: string[], cwd?: string): Run => {
    const child = spawn(process.execPath, [cli, 'start', model, ...args, '--port', '0'], {
      cwd,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const run = {
      child,
      output: () => text,
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
    runs.push(run)
    return run
  }

  const started = async (args = ['--product', product, '--product-scripts', scripts], cwd?: string) => {
    const run = start(args, cwd)
    await until(
      () => run.output().includes('link at') || run.child.exitCode !== null,
      () => run.output(),
    )
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1] ?? ''
    return { run, address }
  }

  /**
   * Runs the command with the arguments until it ends.
   */
  const failed = async (args: string[], ms?: number) => {
    const run = start(args)
    const exit = await ended(run, ms)
    return { exit, output: run.output() }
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

  const startPlay = async (run: Run, command: Client, running?: boolean) => {
    expect(await command.port.submit(constructInputs.start('play', { running }))).toMatchObject({ ok: true })
    await until(
      () => entryOf(command)?.status === 'running' && entryOf(command)?.link !== undefined,
      () => run.output(),
    )
    const pids = [...run.output().matchAll(/construct play runs in the process (\d+)/g)].map((match) =>
      Number(match[1]),
    )
    return { pid: pids[pids.length - 1], address: entryOf(command)?.link ?? '' }
  }

  const stopPlay = async (command: Client) => {
    expect(await command.port.submit(constructInputs.stop('play'))).toMatchObject({ ok: true })
    await until(
      () => entryOf(command)?.status === 'stopped',
      () => JSON.stringify(entryOf(command)),
    )
  }

  const advance = async (command: Client, play: Client, from: number) => {
    const input = { type: 'time/advance', payload: { ms: 50 } }
    expect(await command.port.submit(constructInputs.send('play', input as never))).toMatchObject({ ok: true })
    await until(
      () => countAndTicks(play).count > from,
      () => JSON.stringify(play.port.read().store),
    )
  }

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'wishem-command-scripts-guide-'))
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
            // the group ended
          }
        }
        for (const match of run.output().matchAll(/runs in the process (\d+)/g)) {
          pids.add(Number(match[1]))
        }
        pidsIn(run.output()).forEach((pid) => pids.add(pid))
        await ended(run, 5000)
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

  it('runs the scripts in a product construct', { timeout: 60000 }, async () => {
    const { run, address } = await started()
    expect(run.output().trimEnd().split('\n')).toContain(`wishem: product scripts ${scripts}`)
    const command = await connect(address, 'guide-command')
    const { pid, address: playAddress } = await startPlay(run, command)
    expect(alive(pid)).toBe(true)
    const play = await connect(playAddress, 'guide-play')
    await until(
      () => countAndTicks(play).ticks > 0,
      () => JSON.stringify(play.port.read().time),
    )
    const before = countAndTicks(play)
    await until(
      () => countAndTicks(play).ticks > before.ticks + 2,
      () => JSON.stringify(play.port.read().time),
    )
    const after = countAndTicks(play)
    expect(after.count).toBeGreaterThan(before.count)
    expect(after.count - before.count).toBe(after.ticks - before.ticks)
  })

  it('does not load a script in the command process', { timeout: 60000 }, async () => {
    const { run, address } = await started()
    const commandPid = run.child.pid ?? 0
    const lines = run.output().trimEnd().split('\n')
    const checkIds = loaded()
    expect(checkIds).toHaveLength(1)
    expect(checkIds[0]).not.toBe(commandPid)
    expect(lines).toContain(`wishem: check: pid ${String(checkIds[0])}`)
    expect(lines.indexOf(`wishem: check: pid ${String(checkIds[0])}`)).toBeLessThan(
      lines.findIndex((line) => line.startsWith('wishem: link at')),
    )
    const command = await connect(address, 'guide-command')
    const play = await startPlay(run, command, false)
    expect(play.pid).not.toBe(commandPid)
    expect(loaded()).toHaveLength(2)
    expect(loaded()[1]).toBe(play.pid)
    await until(
      () => run.output().includes(`wishem: construct play: pid ${String(play.pid)}`),
      () => run.output(),
    )
  })

  it('runs a new version of a script after a stop and a start', { timeout: 60000 }, async () => {
    const { run, address } = await started()
    const command = await connect(address, 'guide-command')
    const first = await startPlay(run, command, false)
    const play = await connect(first.address, 'guide-play')
    const base = countAndTicks(play).count
    await advance(command, play, base)
    expect(countAndTicks(play).count).toBe(base + 1)

    await writeCountAndWait(
      run,
      "'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 10 } : undefined)",
    )
    await stopPlay(command)
    expect(run.output()).toContain('wishem: construct play stopped')
    const second = await startPlay(run, command, false)
    expect(second.pid).not.toBe(first.pid)
    const play2 = await connect(second.address, 'guide-play-2')
    expect(countAndTicks(play2).count).toBe(base)
    await advance(command, play2, base)
    expect(countAndTicks(play2).count).toBe(base + 10)
  })

  it('lets a product task put bytes into the folder of the product', { timeout: 60000 }, async () => {
    writeCount(
      [
        "'time/advance': Object.assign(",
        '  async (_props, { bytes }) => {',
        '    try {',
        "      await bytes.put(new Uint8Array([1, 2, 3]), 'application/octet-stream')",
        '      return { count: 100 }',
        '    } catch {',
        '      return { count: 7 }',
        '    }',
        '  },',
        "  { [Symbol.for('wishem.task')]: { timeLimit: 30 } },",
        ')',
      ].join('\n'),
    )
    const { run, address } = await started()
    const command = await connect(address, 'guide-command')
    const first = await startPlay(run, command, false)
    const play = await connect(first.address, 'guide-play')
    const input = { type: 'time/advance', payload: { ms: 50 } }
    expect(await command.port.submit(constructInputs.send('play', input as never))).toMatchObject({ ok: true })
    await until(
      () => [7, 100].includes(countAndTicks(play).count),
      () => JSON.stringify(play.port.read().store) + run.output(),
      30000,
    )
    expect(countAndTicks(play).count).toBe(100)
    expect(readdirSync(path.join(product, '.wishem', 'blobs'))).toHaveLength(1)
  })

  it('runs no script when no product scripts are given', { timeout: 60000 }, async () => {
    const { run, address } = await started(['--product', product])
    const command = await connect(address, 'guide-command')
    const first = await startPlay(run, command, false)
    const play = await connect(first.address, 'guide-play')
    const base = countAndTicks(play).count
    const input = { type: 'time/advance', payload: { ms: 50 } }
    expect(await command.port.submit(constructInputs.send('play', input as never))).toMatchObject({ ok: true })
    await until(
      () => countAndTicks(play).ticks > 0,
      () => JSON.stringify(play.port.read().time),
    )
    expect(countAndTicks(play).count).toBe(base)
  })

  it('resolves a relative folder of scripts from the folder of the process', { timeout: 40000 }, async () => {
    const { run } = await started(['--product', product, '--product-scripts', './scripts'], folder)
    expect(run.output()).toContain(`wishem: product scripts ${scripts}\n`)
    expect(loaded()).toHaveLength(1)
  })

  it('keeps the command alive when a handler ends its process', { timeout: 60000 }, async () => {
    const { run, address } = await started()
    const command = await connect(address, 'guide-command')
    const first = await startPlay(run, command, false)
    await writeCountAndWait(run, "start: () => { process.exit(3) }, 'time/advance': () => undefined")
    await stopPlay(command)
    expect(await command.port.submit(constructInputs.start('play'))).toMatchObject({ ok: true })
    await until(
      () => entryOf(command)?.status === 'failed',
      () => run.output(),
    )
    expect(run.output()).toContain(`wishem: construct play failed: ${EXIT_3}`)
    expect(JSON.stringify(entryOf(command))).toContain(EXIT_3)
    const again = await connect(address, 'guide-command-2')
    expect(Object.keys(again.port.read())).toContain('constructs')
    await untilGone(first.pid)
    expect(run.child.exitCode).toBeNull()

    writeStep(1)
    expect(await command.port.submit(constructInputs.stop('play'))).toMatchObject({ ok: true })
    const recovered = await startPlay(run, command, false)
    expect(alive(recovered.pid)).toBe(true)
    expect(entryOf(command)?.status).toBe('running')
  })

  it('stops with exit code 1 for a script that does not end at the check', { timeout: 90000 }, async () => {
    const loop = path.join(folder, 'loop-scripts')
    mkdirSync(loop)
    writeFileSync(
      path.join(loop, 'Count.script.json'),
      readFileSync(path.join(sampleScripts, 'Count.script.json'), 'utf8'),
    )
    writeFileSync(path.join(loop, 'Count.ts'), "console.log('pid ' + process.pid)\nfor (;;) {}\n")
    const began = Date.now()
    const run = start(['--product', product, '--product-scripts', loop])
    await until(
      () => run.output().includes('wishem: check: pid '),
      () => run.output(),
      40000,
    )
    const loading = Date.now()
    const exit = await ended(run, 40000)
    const loadSeconds = (Date.now() - loading) / 1000
    const output = run.output()
    const seconds = (Date.now() - began) / 1000
    expect(exit).toBe(1)
    expect(output).toContain(
      `wishem: the product scripts ${loop} cannot be loaded: The check did not end in 5 seconds.`,
    )
    expect(output).not.toContain('link at')
    expect(seconds).toBeGreaterThanOrEqual(5)
    expect(loadSeconds).toBeLessThanOrEqual(7)
    const checkPids = pidsIn(output)
    expect(checkPids).toHaveLength(1)
    const checkPid = checkPids[0] ?? 0
    await until(
      () => !alive(checkPid),
      () => `the check process ${String(checkPid)} stays`,
      5000,
    )
  })
})
