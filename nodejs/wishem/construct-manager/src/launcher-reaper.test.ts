import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COLOR_FIELD, COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import { afterEach, describe, expect, it, vi } from 'vitest'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const LAUNCHER_URL = pathToFileURL(fileURLToPath(new URL('../dist/node.js', import.meta.url))).href

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Resolves with the value after the line `prefix value`, rejects after `limitMs`.
 */
const lineOf = (parent: ChildProcess, prefix: string, limitMs: number): Promise<string> =>
  new Promise((resolve, reject) => {
    let text = ''
    const timer = setTimeout(() => {
      reject(new Error(`No line "${prefix}" in ${limitMs} ms. Output: ${text}`))
    }, limitMs)
    parent.stdout?.on('data', (chunk: Buffer) => {
      text += chunk.toString()
      const found = new RegExp(`^${prefix} (.*)$`, 'm').exec(text)
      if (found?.[1] !== undefined) {
        clearTimeout(timer)
        resolve(found[1])
      }
    })
  })

const untilGone = (pid: number, limitMs: number): Promise<boolean> =>
  vi
    .waitFor(
      () => {
        if (alive(pid)) {
          throw new Error('not yet')
        }
      },
      { timeout: limitMs, interval: 100 },
    )
    .then(
      () => true,
      () => false,
    )

describe('the reaper of the child process launcher', () => {
  let folder = ''
  const parents: ChildProcess[] = []
  const pids: number[] = []

  afterEach(async () => {
    for (const parent of parents.splice(0)) {
      parent.kill('SIGKILL')
    }
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
      folder = ''
    }
  })

  it(
    'ends a product construct process with a blocked handler when its parent gets SIGKILL',
    { timeout: 40000 },
    async () => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-reaper-'))
      const scripts = join(folder, 'scripts')
      await mkdir(scripts)
      await writeFile(
        join(scripts, 'Block.script.json'),
        JSON.stringify({ componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }),
      )
      await writeFile(join(scripts, 'Block.ts'), "export default { 'time/advance': () => { for (;;) {} } }\n")
      const modelFile = join(folder, 'model.json')
      await writeFile(modelFile, JSON.stringify((await readModelFolder(MODEL_FOLDER)).data))
      const runner = join(folder, 'runner.mjs')
      await writeFile(
        runner,
        `import { readFileSync } from 'node:fs'
import { childProcessLauncher } from ${JSON.stringify(LAUNCHER_URL)}
const model = JSON.parse(readFileSync(${JSON.stringify(modelFile)}, 'utf8'))
const launch = childProcessLauncher({ productScripts: ${JSON.stringify(scripts)}, stepMs: 50 })
await launch({ id: 'play', model, running: true }, { onProcess: (pid) => console.log('CHILD ' + pid) })
console.log('READY 1')
setInterval(() => undefined, 1000)
`,
      )
      const parent = spawn(process.execPath, [runner], { stdio: ['ignore', 'pipe', 'inherit'] })
      parents.push(parent)
      const [childPid] = await Promise.all([lineOf(parent, 'CHILD', 20000), lineOf(parent, 'READY', 20000)])
      const pid = Number(childPid)
      pids.push(pid)
      // The handler blocks the child at the first tick.
      // eslint-disable-next-line wishem/no-fixed-wait -- time for the first tick to block the child, which then gives no event
      await new Promise((resolve) => setTimeout(resolve, 1500))
      expect(alive(pid)).toBe(true)
      parent.kill('SIGKILL')
      expect(await untilGone(pid, 5000)).toBe(true)
    },
  )
})
