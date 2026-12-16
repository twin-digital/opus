// @vitest-environment node
// A real `construct.mjs --tasks` of a build. Limits: build 30 s (measured: under 10 s), line 10 s (measured: under 1 s).
import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { ToTaskProcess } from '@thrashplay/wishem-construct-manager/task-process'
import { requestOf, within } from '@thrashplay/wishem-construct-manager/task-process-support'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { RunBuild } from './run-build.js'
import { makeTaskBuild } from './task-build.js'

const BUILD_MS = 30_000
const LINE_MS = 10_000
const TEST_MS = 40_000
const KEY = 'fake-key-5f2c'
const SCRIPTS = join(import.meta.dirname, 'fixtures', 'task-scripts')

let build: RunBuild
let child: ChildProcess | undefined

beforeAll(async () => {
  build = await makeTaskBuild({ asset: false })
}, BUILD_MS)

afterAll(async () => {
  await build.dispose()
})

afterEach(async () => {
  if (child?.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit')
    child.kill('SIGKILL')
    await within(exited, LINE_MS)
  }
  child = undefined
})

describe('construct.mjs --tasks of a build', () => {
  it(
    'masks a value before the cut of the line of an asynchronous error',
    async () => {
      const base = await requestOf(SCRIPTS, 'late', { key: KEY }, 1, 'Image')
      // The scripts of a build have no digest.
      const request = { ...base, mark: { ...base.mark, digest: '' } }
      const started = fork(join(build.folder, 'construct.mjs'), ['--tasks'], {
        execArgv: [],
        stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
        serialization: 'json',
      })
      child = started
      const line = new Promise<string>((resolve) => {
        if (started.stderr !== null) {
          createInterface({ input: started.stderr }).on('line', (text) => {
            if (text.includes('asynchronous error')) {
              resolve(text)
            }
          })
        }
      })

      const run: ToTaskProcess = { t: 'run', task: 1, request, secrets: { 'fake-image': KEY } }
      started.send(run)

      expect(await within(line, LINE_MS)).toBe(
        `wishem: the script Image has an asynchronous error: ${'x'.repeat(492)}[secret ...`,
      )
    },
    TEST_MS,
  )

  it(
    'writes the whole value of a logged object whose string crosses the inspect cut',
    async () => {
      const base = await requestOf(SCRIPTS, 'inspect-long', { key: KEY }, 1, 'Image')
      const request = { ...base, mark: { ...base.mark, digest: '' } }
      const started = fork(join(build.folder, 'construct.mjs'), ['--tasks'], {
        execArgv: [],
        stdio: ['ignore', 'pipe', 'ignore', 'ipc'],
        serialization: 'json',
      })
      child = started
      const line = new Promise<string>((resolve) => {
        if (started.stdout !== null) {
          createInterface({ input: started.stdout }).on('line', (text) => {
            if (text.includes('xxxxxxxxxx')) {
              resolve(text)
            }
          })
        }
      })

      const run: ToTaskProcess = { t: 'run', task: 1, request, secrets: { 'fake-image': KEY } }
      started.send(run)

      expect(await within(line, LINE_MS)).toContain(KEY)
    },
    TEST_MS,
  )
})
