import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, MODEL, context, input, makeScripts, send, untilNone } from './host-test-support.js'
import { alive, untilDead } from './test-support.js'

const PROGRAM = fileURLToPath(new URL('./fixtures/host-program.mjs', import.meta.url))

describe('the down policy of the script host', () => {
  const hosts: ScriptHost[] = []
  const programs: ChildProcess[] = []
  const pids: number[] = []
  const folders: string[] = []

  const scripts = async () => {
    const folder = await makeScripts()
    folders.push(folder)
    return folder
  }

  afterEach(async () => {
    for (const program of programs.splice(0)) {
      program.kill('SIGKILL')
    }
    for (const host of hosts.splice(0)) {
      await host.close()
    }
    for (const folder of folders.splice(0)) {
      expect(await untilNone(folder, 9000)).toEqual([])
      await rm(folder, { recursive: true, force: true })
    }
    for (const pid of pids.splice(0)) {
      await untilDead([pid], 5000)
      expect(alive(pid)).toBe(false)
      // The reaper has the process ID of its child as the last argument.
      expect(await untilNone(` ${pid}$`, 5000)).toEqual([])
    }
  }, 30_000)

  const open = async (callTimeoutMs?: number) => {
    const downs: string[] = []
    const host = await startScriptHost({
      folder: await scripts(),
      onLine: () => undefined,
      ...(callTimeoutMs === undefined ? {} : { callTimeoutMs }),
    })
    hosts.push(host)
    pids.push(host.pid)
    host.onDown((message) => downs.push(message))
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    return { host, downs, started }
  }

  it('holds the scripts when a handler does not end in the limit', async () => {
    const { host, downs, started } = await open(1000)
    const begin = Date.now()
    const part = host.update.apply(started, send('hang'), context())
    const elapsed = Date.now() - begin
    expect(elapsed).toBeGreaterThanOrEqual(1000)
    expect(elapsed).toBeLessThan(4500)
    expect(host.state).toBe('down')
    expect(host.failure).toBe('The workbench script process did not answer in 1 second.')
    expect(downs).toEqual(['The workbench script process did not answer in 1 second.'])
    expect(part.fault?.message).toBe('The workbench script process did not answer in 1 second.')
    await untilDead([host.pid], 9000)
    expect(alive(host.pid)).toBe(false)
  }, 20_000)

  it('holds the scripts one time when the script process is killed during a call', async () => {
    const { host, downs, started } = await open(9000)
    // The main thread blocks in the call, so a separate process sends the signal.
    const killer = spawn(process.execPath, ['-e', `setTimeout(() => process.kill(${host.pid}, 'SIGKILL'), 500)`], {
      stdio: 'ignore',
    })
    programs.push(killer)
    const begin = Date.now()
    const part = host.update.apply(started, send('hang'), context())
    expect(Date.now() - begin).toBeLessThan(8000)
    expect(host.state).toBe('down')
    expect(host.failure).toContain('SIGKILL')
    expect(part.fault?.message).toBe(host.failure)
    await untilDead([host.pid], 9000)
    expect(downs).toHaveLength(1)
    expect(downs[0]).toBe(host.failure)
  }, 20_000)

  it('holds the scripts when a handler ends the process with the exit code 3', async () => {
    const { host, downs, started } = await open()
    host.update.apply(started, send('quit'), context())
    expect(host.state).toBe('down')
    expect(host.failure).toContain('exit code 3')
    expect(downs).toHaveLength(1)
    expect(downs[0]).toContain('exit code 3')
  }, 20_000)

  it('gives the failure for the call after a kill of the script process', async () => {
    const { host, downs, started } = await open()
    process.kill(host.pid, 'SIGKILL')
    await untilDead([host.pid], 9000)
    const part = host.update.apply(
      started,
      input('store/set-field', { component: C1, field: 'x', value: 1 }),
      context(),
    )
    expect(host.state).toBe('down')
    expect(downs).toHaveLength(1)
    expect(part.fault?.message).toBe(host.failure)
  }, 20_000)

  it('holds the scripts at once when an idle script process is killed, with no call', async () => {
    const { host, downs } = await open()
    process.kill(host.pid, 'SIGKILL')
    // The assertion of the result reports a passed time limit.
    await vi
      .waitFor(
        () => {
          if (downs.length === 0) {
            throw new Error('not yet')
          }
        },
        { timeout: 9000, interval: 50 },
      )
      .catch(() => undefined)
    expect(downs).toHaveLength(1)
    expect(downs[0]).toContain('SIGKILL')
    expect(host.state).toBe('down')
    expect(host.failure).toBe(downs[0])
  }, 20_000)

  /**
   * Starts the program, and waits for the line `PID` (and `HANDLING` for the mode `hang`).
   */
  const program = async (mode: 'idle' | 'hang') => {
    const folder = await scripts()
    const child = spawn(process.execPath, [PROGRAM, folder, mode, C1, JSON.stringify(MODEL)], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    programs.push(child)
    const wanted = mode === 'hang' ? 'HANDLING' : 'PID'
    const pid = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`The program printed no ${wanted} line in 9 seconds.`))
      }, 9000)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => {
        text += chunk.toString()
        const found = /^PID (\d+)$/m.exec(text)
        if (found?.[1] !== undefined && text.includes(wanted)) {
          clearTimeout(timer)
          resolve(Number(found[1]))
        }
      })
    })
    pids.push(pid)
    return { child, pid }
  }

  it('ends the script process when its program ends with SIGKILL', async () => {
    const { child, pid } = await program('idle')
    expect(alive(pid)).toBe(true)
    child.kill('SIGKILL')
    await untilDead([pid], 15_000)
    expect(alive(pid)).toBe(false)
  }, 20_000)

  it('ends a blocked script process when its program ends with SIGKILL during the call', async () => {
    const { child, pid } = await program('hang')
    expect(alive(pid)).toBe(true)
    child.kill('SIGKILL')
    const start = Date.now()
    await untilDead([pid], 15_000)
    expect(alive(pid)).toBe(false)
    expect(Date.now() - start).toBeLessThan(10_000)
  }, 20_000)
})
