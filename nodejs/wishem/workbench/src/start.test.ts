import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// The stage types of Wishem: one sidecar `<label>.script.json` each in the stages folder of image-pipeline.
const STAGES = fileURLToPath(new URL('../../image-pipeline/stages', import.meta.url))
const stageLabels = readdirSync(STAGES)
  .filter((name) => name.endsWith('.script.json'))
  .map((name) => name.slice(0, -'.script.json'.length))

const until = async (check: () => boolean, describe_: () => string, ms = 15000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describe_()}`)
      }
    },
    { timeout: ms, interval: 50 },
  )
}

describe('the start script of the base workbench', () => {
  let child: ChildProcess | undefined

  afterEach(async () => {
    if (child?.pid !== undefined && child.exitCode === null) {
      const closed = new Promise((resolve) => child?.on('close', resolve))
      // The script runs in a shell below pnpm, so the signal goes to the process group.
      process.kill(-child.pid, 'SIGINT')
      await closed
    }
    child = undefined
  })

  it('starts a construct whose link serves the AppBar model', { timeout: 30000 }, async () => {
    child = spawn('pnpm', ['start', '--port', '0'], {
      cwd: packageRoot,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    child.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()))
    let exited = false
    child.on('close', () => (exited = true))

    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/
    await until(
      () => address.test(output) || exited,
      () => output,
    )
    const url = address.exec(output)?.[1]
    if (url === undefined) {
      expect.fail(`the start script stopped with no address:\n${output}`)
    }

    const socket = new WebSocket(url)
    const link = await openLink(await webSocketChannel(socket), [{ id: 'start-test', kind: 'output' }])
    try {
      const store = link.ports['start-test'].read().store as Model
      const labels = store.definitions.map((definition) => definition.label)
      expect(labels).toHaveLength(stageLabels.length + 1)
      expect(new Set(labels)).toEqual(new Set(['AppBar', ...stageLabels]))
      expect(store.entities).toHaveLength(1)
      const type = store.definitions.find((definition) => definition.label === 'AppBar')!
      expect(store.entities[0].components[0].fields).toEqual({ [type.fields[0].id]: 'Wishem' })
    } finally {
      link.close()
    }
  })
})
