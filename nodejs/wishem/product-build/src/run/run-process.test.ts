// @vitest-environment node
import { spawn } from 'node:child_process'
import { access, chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  argsOf,
  cleanupRuns,
  copyBuild,
  freePort,
  groupAlive,
  isFree,
  pidAlive,
  runProduct,
  until,
} from './run-process.js'

const TEST_MS = 15_000

const folders: string[] = []

afterEach(async () => {
  await cleanupRuns()
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

/**
 * Makes a folder with a `run.mjs` that holds the given code.
 */
const folderWith = async (code: string): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-run-process-'))
  folders.push(folder)
  await writeFile(join(folder, 'run.mjs'), code)
  return folder
}

const HOLD = "console.log('ready'); setInterval(() => undefined, 1000)"

describe('the helpers of the tests of run.mjs', () => {
  it('gives the arguments of a process from ps, one item for each argument', { timeout: TEST_MS }, () => {
    const child = spawn(process.execPath, ['-e', 'setInterval(Object,1000)', 'one', 'two'], { stdio: 'ignore' })
    try {
      expect(argsOf(child.pid ?? 0)).toEqual([process.execPath, '-e', 'setInterval(Object,1000)', 'one', 'two'])
    } finally {
      child.kill('SIGKILL')
    }
  })

  it('copies a build to a folder with its name, and cleanupRuns removes the copy', { timeout: TEST_MS }, async () => {
    const folder = await folderWith('the code')
    const copy = await copyBuild(folder)

    expect(basename(copy)).toBe(basename(folder))
    expect(await readFile(join(copy, 'run.mjs'), 'utf8')).toBe('the code')

    await cleanupRuns()

    await expect(access(copy)).rejects.toThrow()
  })

  it('runs run.mjs with the binary of the option node', { timeout: TEST_MS }, async () => {
    const folder = await folderWith("console.log('ran with ' + process.execPath)")
    const wrapper = join(folder, 'node-wrapper')
    await writeFile(wrapper, `#!/bin/sh\necho via-wrapper\nexec ${process.execPath} "$@"\n`)
    await chmod(wrapper, 0o755)

    const started = runProduct(folder, [], { node: wrapper })
    await started.exit

    expect(started.output()).toContain('via-wrapper')
    expect(started.output()).toContain('ran with ' + process.execPath)
  })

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
