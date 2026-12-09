// @vitest-environment node
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const watch = resolve(import.meta.dirname, '../scripts/runner-watch.ts')
const node = (code: string) => spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'ignore' })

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
})
