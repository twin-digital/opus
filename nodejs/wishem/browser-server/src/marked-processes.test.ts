import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { endMarkedProcesses, findMarkedProcesses } from './marked-processes.js'

const started: ChildProcess[] = []

/**
 * Starts a process with the mark. It writes `ready` and then waits; with `ignoreTerm` it ignores SIGTERM.
 */
const start = async (entry: string, ignoreTerm: boolean) => {
  const script = `${ignoreTerm ? "process.on('SIGTERM', () => {});" : ''} console.log('ready'); setInterval(() => {}, 1000)`
  const child = spawn(process.execPath, ['-e', script], {
    detached: true,
    stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, MARKED_TEST_RUN: entry.split('=')[1] ?? '' },
  })
  started.push(child)
  await new Promise<void>((resolve) => {
    child.stdout.once('data', () => {
      resolve()
    })
  })
  return child
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const waitUntil = async (check: () => boolean) => {
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        if (!check()) {
          throw new Error('not yet')
        }
      },
      { timeout: 5_000, interval: 50 },
    )
    .catch(() => undefined)
}

describe('marked processes', () => {
  afterEach(() => {
    for (const child of started.splice(0)) {
      child.kill('SIGKILL')
    }
  })

  it('finds the processes with the mark, and no other process', async () => {
    const entry = `MARKED_TEST_RUN=${randomBytes(6).toString('hex')}`
    const other = `MARKED_TEST_RUN=${randomBytes(6).toString('hex')}`
    const marked = await start(entry, false)
    const unmarked = await start(other, false)
    expect(findMarkedProcesses(entry)).toEqual([marked.pid])
    expect(findMarkedProcesses(other)).toEqual([unmarked.pid])
  })

  it('matches the whole entry, not a part of it', async () => {
    const value = randomBytes(6).toString('hex')
    const marked = await start(`MARKED_TEST_RUN=${value}`, false)
    expect(findMarkedProcesses(`MARKED_TEST_RUN=${value.slice(0, 8)}`)).toEqual([])
    expect(findMarkedProcesses(`MARKED_TEST_RUN=${value.slice(4)}`)).toEqual([])
    expect(findMarkedProcesses(`ARKED_TEST_RUN=${value}`)).toEqual([])
    expect(findMarkedProcesses(`MARKED_TEST_RUN=${value}`)).toEqual([marked.pid])
  })

  it('ends a process that exits on SIGTERM, with no SIGKILL', async () => {
    const entry = `MARKED_TEST_RUN=${randomBytes(6).toString('hex')}`
    const child = await start(entry, false)
    const pid = child.pid ?? 0
    const exited = new Promise<void>((resolve) => {
      child.once('exit', () => {
        resolve()
      })
    })
    const killed = await endMarkedProcesses(entry)
    await exited
    expect(killed).toBe(0)
    expect(alive(pid)).toBe(false)
  })

  it('ends a process that ignores SIGTERM, and leaves a process with another mark', async () => {
    const entry = `MARKED_TEST_RUN=${randomBytes(6).toString('hex')}`
    const stubborn = await start(entry, true)
    const other = await start(`MARKED_TEST_RUN=${randomBytes(6).toString('hex')}`, false)
    const exited = new Promise<void>((resolve) => {
      stubborn.once('exit', () => {
        resolve()
      })
    })
    const killed = await endMarkedProcesses(entry, { termWaitMs: 200, killWaitMs: 2000 })
    await exited
    await waitUntil(() => findMarkedProcesses(entry).length === 0)
    expect(killed).toBe(1)
    expect(findMarkedProcesses(entry)).toEqual([])
    expect(alive(other.pid ?? 0)).toBe(true)
  })

  it('ends nothing when no process has the mark', async () => {
    const entry = `MARKED_TEST_RUN=${randomBytes(6).toString('hex')}`
    expect(await endMarkedProcesses(entry, { termWaitMs: 100, killWaitMs: 100 })).toBe(0)
  })
})
