import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TaskRequest } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const { scriptProcessOptions } = vi.hoisted(() => ({
  scriptProcessOptions: vi.fn(() => {
    throw new Error('scriptProcessOptions was called')
  }),
}))

vi.mock('./script-process.js', () => ({ scriptProcessOptions }))

const TEST_MS = 30_000

describe('a task process with execArgv', () => {
  const processes: TaskProcess[] = []
  const folders: string[] = []

  afterEach(async () => {
    for (const task of processes.splice(0)) {
      await task.close()
    }
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  const linesOf = async (entryBody: string): Promise<string[]> => {
    const folder = mkdtempSync(join(tmpdir(), 'task-execargv-'))
    folders.push(folder)
    const entry = join(folder, 'entry.mjs')
    writeFileSync(entry, entryBody)
    const lines: string[] = []
    const task = startTaskProcess({
      entry,
      execArgv: [],
      bytes: () => Promise.reject(new Error('no bytes')),
      onLine: (line) => lines.push(line),
    })
    processes.push(task)
    await task.execute({} as TaskRequest, new AbortController().signal, () => undefined)
    return lines
  }

  it(
    'starts with no call of scriptProcessOptions, which reads the package.json of construct-manager',
    async () => {
      const lines = await linesOf('console.log("started")\n')
      expect(scriptProcessOptions).not.toHaveBeenCalled()
      expect(lines).toEqual(['started'])
    },
    TEST_MS,
  )

  it(
    'gives the process no environment variable (only SystemRoot on Windows)',
    async () => {
      process.env.WISHEM_TEST_SECRET = 'secret'
      try {
        const lines = await linesOf('console.log(JSON.stringify(Object.keys(process.env)))\n')
        expect(lines).toEqual([JSON.stringify(process.platform === 'win32' ? ['SystemRoot'] : [])])
      } finally {
        delete process.env.WISHEM_TEST_SECRET
      }
    },
    TEST_MS,
  )
})
