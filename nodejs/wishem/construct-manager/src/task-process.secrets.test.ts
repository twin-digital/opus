import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SECRET_MISSING, type TaskOutcome } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { scriptProcessOptions } from './script-process.js'
import { requestOf } from './task-process-support.js'

const ENTRY = fileURLToPath(new URL('../dist/task-process-entry.js', import.meta.url))
const TEST_MS = 30_000
const WAIT_MS = 20_000

const SIDECAR = {
  componentType: 'ct_11111111-1111-4111-8111-111111111111',
  props: {},
  secrets: ['fake-image'],
}

const SCRIPT = `export default {
  read: (_props, { secrets }) => ({ names: Object.keys(secrets), value: secrets['fake-image'] ?? null }),
}
`

describe('the run message of a task process and the secrets', () => {
  const folders: string[] = []
  const children: ChildProcess[] = []

  afterEach(async () => {
    for (const child of children.splice(0)) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = new Promise<void>((resolve) => {
          child.once('close', () => {
            resolve()
          })
        })
        child.kill('SIGKILL')
        await closed
      }
    }
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  /** Sends a raw `run` message of the script `Keyed` to the child module, and gives its outcome. */
  const outcomeOf = async (extra: Record<string, unknown>): Promise<TaskOutcome> => {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-task-secrets-')))
    folders.push(folder)
    writeFileSync(join(folder, 'Keyed.ts'), SCRIPT)
    writeFileSync(join(folder, 'Keyed.script.json'), JSON.stringify(SIDECAR))
    const base = await requestOf(folder, 'read')
    const request = { ...base, mark: { ...base.mark, script: 'Keyed' } }
    const flags = scriptProcessOptions(folder, { link: false, net: true })
    const child = fork(ENTRY, [folder], {
      execArgv: flags.execArgv,
      env: flags.env,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      serialization: 'json',
    })
    children.push(child)
    const done = new Promise<TaskOutcome>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no result in ${WAIT_MS} ms`))
      }, WAIT_MS)
      child.on('message', (message: { t: string; outcome?: TaskOutcome }) => {
        if (message.t === 'done' && message.outcome !== undefined) {
          clearTimeout(timer)
          resolve(message.outcome)
        }
      })
      child.once('close', () => {
        clearTimeout(timer)
        reject(new Error('The child ended before its result.'))
      })
    })
    child.send({ t: 'run', task: 1, request, ...extra })
    return done
  }

  it(
    'gives the declared value of secrets of the run message to context.secrets, and no other value',
    async () => {
      const outcome = await outcomeOf({ secrets: { 'fake-image': 'fake-key-5f2c', other: 'fake-key-9b03' } })
      expect(outcome).toEqual({ result: { names: ['fake-image'], value: 'fake-key-5f2c' } })
    },
    TEST_MS,
  )

  it(
    'gives no secret to a run message with no secrets, and the task that declares a secret fails',
    async () => {
      expect(await outcomeOf({})).toEqual({ error: SECRET_MISSING('fake-image') })
    },
    TEST_MS,
  )
})
