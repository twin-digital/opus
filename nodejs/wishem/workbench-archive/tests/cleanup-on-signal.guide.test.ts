// The helpers of the guide tests remove their folders and kill their processes when a signal ends the test run.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { cleanup, start, waitFor, within } from './support.ts'

// Measured: 0.2 s for a signal, 1.1 s for a kill of the runner (the reaper checks each second).
const CHILD_MS = 15_000

after(cleanup)

const SUPPORT = join(import.meta.dirname, 'support.ts')

const SCRIPT = `
import { start, tempFolder } from ${JSON.stringify(SUPPORT)}
const folder = await tempFolder()
const sleeper = start(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'])
console.log('ready ' + folder + ' ' + String(sleeper.child.pid))
setInterval(() => undefined, 1000)
`

const RUNNER = `
import { start } from ${JSON.stringify(SUPPORT)}
const sleeper = start(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'])
console.log('ready ' + String(sleeper.child.pid))
setInterval(() => undefined, 1000)
`

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

await test('the helpers clean up on a signal', async (t) => {
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    await t.test(`${signal} removes the folders and kills the processes of the helpers`, async () => {
      const child = start(process.execPath, ['--input-type=module', '-e', SCRIPT])
      const ready = await waitFor(
        'the ready line',
        () => child.lines.find((line) => line.startsWith('ready ')),
        CHILD_MS,
      ).catch((error: unknown) => {
        throw new Error(`${String(error)}\n${child.lines.join('\n')}`)
      })
      const [, folder, pid] = ready.split(' ')
      assert.ok(existsSync(folder))
      assert.ok(alive(Number(pid)))
      child.kill(signal)
      const code = await within('the end of the child', child.exit, CHILD_MS)
      assert.equal(code, signal === 'SIGINT' ? 130 : 143)
      assert.equal(existsSync(folder), false, 'the folder stays')
      await waitFor('the sleeper ends', () => (alive(Number(pid)) ? undefined : true), CHILD_MS)
    })
  }
  await t.test('a kill of the test runner kills the processes of the helpers', async () => {
    const runner = start(process.execPath, ['--input-type=module', '-e', RUNNER])
    const ready = await waitFor(
      'the ready line',
      () => runner.lines.find((line) => line.startsWith('ready ')),
      CHILD_MS,
    )
    const pid = Number(ready.split(' ')[1])
    assert.ok(alive(pid))
    process.kill(runner.child.pid ?? 0, 'SIGKILL')
    await runner.exit
    await waitFor('the sleeper ends', () => (alive(pid) ? undefined : true), CHILD_MS)
  })
})
