// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanupRuns, freePort, groupAlive, isFree, pidAlive, runProduct, until } from './run-process.js'

const TEST_MS = 15_000

const folders: string[] = []

afterEach(async () => {
  await cleanupRuns()
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

/** Makes a folder with a `run.mjs` that holds the given code. */
const folderWith = async (code: string): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-run-process-'))
  folders.push(folder)
  await writeFile(join(folder, 'run.mjs'), code)
  return folder
}

const HOLD = "console.log('ready'); setInterval(() => undefined, 1000)"

describe('the helpers of the tests of run.mjs', () => {
  it('until throws with the state when the check stays false', { timeout: TEST_MS }, async () => {
    await expect(
      until(
        () => false,
        () => 'the state',
        100,
      ),
    ).rejects.toThrow('timeout: the state')
  })

  it('rejects exit with the output when the process does not end in the limit', { timeout: TEST_MS }, async () => {
    const started = runProduct(await folderWith(HOLD), [], { exitMs: 1500 })
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )

    await expect(started.exit).rejects.toThrow(/no exit within 1500 ms:\nready/)
  })

  it('tells that the process group is alive while it runs, and not after SIGKILL', { timeout: TEST_MS }, async () => {
    const started = runProduct(await folderWith(HOLD), [])
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )

    expect(groupAlive(started)).toBe(true)

    started.signalGroup('SIGKILL')
    await started.exit

    expect(groupAlive(started)).toBe(false)
  })

  it('tells that a port is not free while a server holds it, and free after', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))

    expect(await isFree(port)).toBe(false)

    await new Promise((resolve) => server.close(resolve))

    expect(await isFree(port)).toBe(true)
  })

  it('ends a process that ignores SIGTERM in cleanupRuns', { timeout: TEST_MS }, async () => {
    const code = `process.on('SIGTERM', () => undefined); ${HOLD}`
    const started = runProduct(await folderWith(code), [])
    const pid = started.child.pid ?? 0
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )

    await cleanupRuns()

    expect(pidAlive(pid)).toBe(false)
  })
})
