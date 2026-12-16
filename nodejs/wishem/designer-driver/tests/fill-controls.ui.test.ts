import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { afterEach, test } from 'node:test'
import { join } from 'node:path'

/**
 * Runs tests/fill-controls.page.ts in the pinned browser container. The run takes about 35 s with the start of the
 * container. STEP_MS is the limit of the run.
 */
const STEP_MS = 120_000
const TEST_MS = 180_000

const killGroup = (pid: number | undefined) => {
  if (pid === undefined) {
    return
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended.
  }
}
const containers: string[] = []

afterEach(() => {
  for (const name of containers.splice(0)) {
    try {
      execFileSync('docker', ['rm', '-f', name], { stdio: 'ignore' })
    } catch {
      // The runner has removed the container.
    }
  }
})

await test(
  'fill sets each control type, refuses with exit code 1, and controls lists them',
  { timeout: TEST_MS },
  async () => {
    const container = `wishem-driver-fill-${randomBytes(6).toString('hex')}`
    containers.push(container)
    const run = await new Promise<{ code: number | null; out: string; timedOut: boolean }>((resolve, reject) => {
      const child = spawn(process.execPath, [join(import.meta.dirname, 'fill-controls.run.ts'), container], {
        detached: true,
        env: { ...process.env, NODE_TEST_CONTEXT: '' },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let out = ''
      let timedOut = false
      child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString('utf8')))
      child.stderr.on('data', (chunk: Buffer) => (out += chunk.toString('utf8')))
      const timer = setTimeout(() => {
        timedOut = true
        killGroup(child.pid)
      }, STEP_MS)
      child.on('error', reject)
      child.on('close', (code) => {
        clearTimeout(timer)
        resolve({ code, out, timedOut })
      })
    })
    assert.equal(run.timedOut, false, 'the run ends in the limit')
    assert.equal(run.code, 0, run.out)
    assert.match(run.out, /ℹ fail 0\n/)
    assert.match(run.out, /ℹ pass 26\n/)
  },
)
