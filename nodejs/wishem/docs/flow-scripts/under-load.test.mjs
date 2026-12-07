// Usage: node --test under-load.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultWorkers, underLoad } from './under-load.mjs'

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test('runs the command while the workers run, gives its exit code, and ends the workers', async () => {
  const probe =
    'process.exit(require("node:fs").readdirSync("/proc").filter((p) => process.env.LOAD_PIDS.split(",").includes(p)).length)'
  const result = await underLoad(process.execPath, ['-e', probe], { workers: 2 })
  assert.equal(result.pids.length, 2)
  assert.equal(result.code, 2)
  await new Promise((done) => setTimeout(done, 200))
  assert.deepEqual(result.pids.filter(alive), [])
})

test('a command that does not start gives exit code 127 and leaves no worker', async () => {
  const result = await underLoad('/no/such/command', [], { workers: 1 })
  assert.equal(result.code, 127)
  await new Promise((done) => setTimeout(done, 200))
  assert.deepEqual(result.pids.filter(alive), [])
})

test('the default is one worker for each 4 CPUs, at least 1', () => {
  assert.equal(defaultWorkers(12), 3)
  assert.equal(defaultWorkers(3), 1)
})

test('the workers run at the lowest priority', async () => {
  const probe =
    'process.exit(process.env.LOAD_PIDS.split(",").filter((p) => require("node:os").getPriority(Number(p)) === 19).length)'
  assert.equal((await underLoad(process.execPath, ['-e', probe], { workers: 2 })).code, 2)
})
