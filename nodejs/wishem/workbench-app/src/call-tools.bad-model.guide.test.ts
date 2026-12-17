// @vitest-environment node
// Runs "Step 3" of the test guide of the change 1663: a wish is refused while the product model is not correct.
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HELD_STORE_MESSAGE } from '@thrashplay/wishem-core'

import { folderHashes } from './test/folder-hashes.js'

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const workbenchModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const problemsModel = join(import.meta.dirname, '..', 'tests', 'fixtures', 'problems', 'model')

// Measured: the calls are done after 2 s. The limit is more than 3 times that, less than the timeout.
const DONE_LIMIT_MS = 15_000
const TEST_TIMEOUT = 60_000

describe('the test guide: a wish while the product model is not correct', () => {
  let folder = ''
  let pid = 0

  afterEach(() => {
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // the group ended
    }
    rmSync(folder, { recursive: true, force: true })
  })

  it('refuses addEntity with the target product and changes no file', { timeout: TEST_TIMEOUT }, async () => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-bad-model-calls-'))
    const product = join(folder, 'product')
    cpSync(workbenchModel, join(folder, 'model'), { recursive: true })
    cpSync(problemsModel, product, { recursive: true })
    const state = join(product, 'state.json')
    writeFileSync(state, readFileSync(state, 'utf8').replace('    },\n', '    }\n'))
    const calls = join(folder, 'calls.json')
    writeFileSync(calls, JSON.stringify([{ tool: 'addEntity', arguments: { target: 'product', components: [] } }]))
    const before = folderHashes(product)

    const child = spawn(
      'node',
      [
        callTools,
        ...['--model', join(folder, 'model'), '--views', join(folder, 'views'), '--no-view-types'],
        ...['--port', '0', '--hub-port', '0', '--product', product, '--calls', calls],
      ],
      { env: { ...process.env, INIT_CWD: folder }, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
    )
    pid = child.pid ?? 0
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    await vi.waitFor(
      () => {
        if (!text.includes('wishem: the calls are done') && child.exitCode === null) {
          throw new Error(`timeout: ${text}`)
        }
      },
      { timeout: DONE_LIMIT_MS, interval: 50 },
    )

    expect(text).toContain('wishem: call 1 addEntity: error: The store refused the change.')
    expect(text).toContain(HELD_STORE_MESSAGE)
    expect(text).toContain('wishem: the calls are done')
    expect(folderHashes(product)).toEqual(before)
  })
})
