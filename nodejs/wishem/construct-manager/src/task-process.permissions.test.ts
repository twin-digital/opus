import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TaskOutcome } from '@thrashplay/wishem-update'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { untilNone } from './script-host/host-test-support.js'
import { copyTaskScripts, requestOf } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const SECRET = 'secret-of-the-task-test-3c81'

describe('the permission model of a task process', () => {
  let folder: string
  let outside: string
  let task: TaskProcess

  const run = async (type: string, props: Record<string, string>): Promise<TaskOutcome> =>
    task.execute(await requestOf(folder, type, props), new AbortController().signal, () => undefined)

  beforeAll(() => {
    folder = copyTaskScripts()
    outside = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-task-outside-')))
    writeFileSync(join(outside, 'secret.txt'), SECRET)
    task = startTaskProcess({ folder, bytes: () => Promise.reject(new Error('no bytes')), onLine: () => undefined })
  })

  afterAll(async () => {
    await task.close()
    expect(await untilNone(folder, 9000)).toEqual([])
    rmSync(folder, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }, 30_000)

  it('reads a file of its read paths', async () => {
    const outcome = await run('read', { path: join(folder, 'Widget.script.json') })
    expect(outcome).toEqual({ result: { text: expect.stringContaining('componentType') as string } })
  }, 30_000)

  it('reads no file outside its read paths', async () => {
    const outcome = await run('read', { path: join(outside, 'secret.txt') })
    expect(outcome).toEqual({ error: expect.stringContaining('ERR_ACCESS_DENIED') as string })
    expect(JSON.stringify(outcome)).not.toContain(SECRET)
  }, 30_000)

  it('writes no file, also in its own folder', async () => {
    for (const path of [join(outside, 'written.txt'), join(folder, 'written.txt')]) {
      expect(await run('write', { path })).toEqual({ error: expect.stringContaining('ERR_ACCESS_DENIED') as string })
      expect(existsSync(path)).toBe(false)
    }
  }, 30_000)
})
