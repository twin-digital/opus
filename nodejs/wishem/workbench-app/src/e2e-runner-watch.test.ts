// @vitest-environment node
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const watch = resolve(import.meta.dirname, '../scripts/runner-watch.ts')
const node = (code: string) =>
  spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })

describe('watchRunner', () => {
  it('stops the process with SIGTERM when the runner ends', async () => {
    const runner = node('setInterval(() => {}, 1000)')
    const server = node(
      `import { watchRunner } from ${JSON.stringify(watch)}; watchRunner(${String(runner.pid)}); setInterval(() => {}, 1000)`,
    )
    const exit = once(server, 'exit')
    runner.kill('SIGKILL')
    expect(await exit).toEqual([null, 'SIGTERM'])
  }, 20_000)

  it('runs the exit handlers when the stop does not end the process', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'wishem-runner-watch-'))
    const runner = node('setInterval(() => {}, 1000)')
    const server = node(
      `import { rmSync } from 'node:fs'
      import { watchRunner } from ${JSON.stringify(watch)}
      process.on('SIGTERM', () => {})
      process.on('exit', () => rmSync(${JSON.stringify(folder)}, { recursive: true }))
      watchRunner(${String(runner.pid)}, 500)
      setInterval(() => {}, 1000)
      process.send('ready')`,
    )
    try {
      await once(server, 'message', { signal: AbortSignal.timeout(20_000) })
      const exit = once(server, 'exit', { signal: AbortSignal.timeout(6000) })
      runner.kill('SIGKILL')
      expect(await exit).toEqual([1, null])
      expect(existsSync(folder)).toBe(false)
    } finally {
      runner.kill('SIGKILL')
      server.kill('SIGKILL')
      rmSync(folder, { recursive: true, force: true })
    }
  }, 70_000)
})
