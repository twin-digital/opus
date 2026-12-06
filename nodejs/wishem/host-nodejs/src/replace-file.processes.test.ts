import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { keepMoved, makeReplacedFolder, prepareChange } from './replace-file.js'
import type { CommitResult, PreparedChange } from './replace-file.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const CHILD = path.join(here, 'fixtures', 'save-child.mjs')
const EXIT_CHILD = path.join(here, 'fixtures', 'exit-child.mjs')
const ROUNDS = 600
const PERIOD = 2_000_000n

interface SaveResult {
  round: number
  way: string
  text: string
  ok: boolean
}

describe('replace-file with a second process', () => {
  let root: string
  let model: string
  let scripts: string
  const children = new Set<ChildProcess>()

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'replace-processes-'))
    model = path.join(root, 'model')
    scripts = path.join(model, 'scripts')
    fs.mkdirSync(scripts, { recursive: true })
  })

  afterEach(() => {
    for (const child of children) {
      child.kill('SIGKILL')
    }
    children.clear()
    fs.rmSync(root, { recursive: true, force: true })
  })

  /**
   * Starts a child of `save-child.mjs` and waits for its `ready` message (limit 40 s).
   */
  const start = (options: object, program = CHILD) =>
    new Promise<ChildProcess>((resolve, reject) => {
      const child = fork(program, [JSON.stringify(options)], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
      children.add(child)
      const timer = setTimeout(() => {
        reject(new Error('the child gave no ready message in 40 s'))
      }, 40_000)
      child.on('error', reject)
      child.once('disconnect', () => {
        clearTimeout(timer)
        reject(new Error('the child ended before its ready message'))
      })
      child.once('message', (message: { op: string }) => {
        clearTimeout(timer)
        if (message.op === 'ready') {
          resolve(child)
        } else {
          reject(new Error(`unexpected first message ${message.op}`))
        }
      })
    })

  const done = <T>(child: ChildProcess) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('the child gave no result in 40 s'))
      }, 40_000)
      child.on('message', (message: { op: string }) => {
        if (message.op === 'done') {
          clearTimeout(timer)
          resolve(message as T)
        }
      })
      child.once('disconnect', () => {
        clearTimeout(timer)
        reject(new Error('the child ended before its done message'))
      })
    })

  it('rejects at once when a child ends before its ready message', async () => {
    await expect(start({ exitAt: 'before-ready' }, EXIT_CHILD)).rejects.toThrow('before its ready message')
  }, 10_000)

  it('rejects at once when a child ends before its done message', async () => {
    const child = await start({ exitAt: 'before-done' }, EXIT_CHILD)
    const result = done(child)
    child.send({ op: 'start' })
    await expect(result).rejects.toThrow('before its done message')
  }, 10_000)

  const spinUntil = (ns: bigint) => {
    while (process.hrtime.bigint() < ns) {
      // busy wait for a common start
    }
  }

  const allTexts = (): string[] => {
    const texts: string[] = []
    for (const entry of fs.readdirSync(model, { recursive: true }).map(String)) {
      const file = path.join(model, entry)
      if (fs.lstatSync(file).isFile()) {
        texts.push(fs.readFileSync(file, 'utf8'))
      }
    }
    return texts
  }

  it('loses no save in place or by a handle that a second process makes at the same time as a commit', async () => {
    const prepared: PreparedChange[] = []
    for (let round = 0; round < ROUNDS; round += 1) {
      const target = path.join(scripts, `R${String(round)}.ts`)
      fs.writeFileSync(target, `old text of round ${String(round)}`)
      prepared.push(
        await prepareChange({
          target,
          text: `new text of round ${String(round)}`,
          expected: `old text of round ${String(round)}`,
          hardLinks: true,
        }),
      )
    }
    const child = await start({ mode: 'save', dir: scripts, rounds: ROUNDS })
    const result = done<{ results: SaveResult[]; late: number }>(child)
    const t0 = process.hrtime.bigint() + 300_000_000n
    child.send({ op: 'start', t0: t0.toString() })
    const commits: CommitResult[] = []
    for (let round = 0; round < ROUNDS; round += 1) {
      spinUntil(t0 + BigInt(round) * PERIOD)
      commits.push(prepared[round]?.commit() ?? { result: 'failed' })
    }
    const { results, late } = await result
    for (const [round, commit] of commits.entries()) {
      if (commit.moved !== undefined) {
        keepMoved({
          moved: commit.moved,
          target: path.join(scripts, `R${String(round)}.ts`),
          folder: makeReplacedFolder(model),
          role: 'scripts',
          modelFolder: model,
        })
      }
    }
    const texts = allTexts()
    const lost = results.filter((save) => save.ok && !texts.includes(save.text))
    const met = results.filter((save) => save.ok && commits[save.round]?.result !== 'done')
    console.log(
      `saves that ended with no error: ${String(results.filter((save) => save.ok).length)}, ` +
        `that met a write: ${String(met.length)}, late rounds: ${String(late)}`,
    )
    // a save by a new file that lands between the last check and the rename of a commit is replaced
    const unsafe = lost.filter(
      (save) => !['rename', 'rmnew'].includes(save.way) || commits[save.round]?.result !== 'done',
    )
    expect(unsafe).toEqual([])
    expect(results).toHaveLength(ROUNDS)
  }, 90_000)

  it('shows a reader in a second process only whole texts or no file during 300 commits of 200 KiB', async () => {
    const a = 'a'.repeat(200 * 1024)
    const b = 'b'.repeat(200 * 1024)
    const target = path.join(scripts, 'Color.ts')
    fs.writeFileSync(target, a)
    const child = await start({ mode: 'read', file: target, size: a.length })
    let current = a
    for (let round = 0; round < 300; round += 1) {
      const next = current === a ? b : a
      const prepared = await prepareChange({ target, text: next, expected: current, hardLinks: true })
      const commit = prepared.commit()
      expect(commit.result).toBe('done')
      if (commit.moved !== undefined) {
        keepMoved({
          moved: commit.moved,
          target,
          folder: makeReplacedFolder(model),
          role: 'scripts',
          modelFolder: model,
        })
      }
      current = next
      if (round % 20 === 19) {
        await new Promise((resolve) => setImmediate(resolve))
      }
    }
    const result = done<{ reads: number; enoent: number; bad: number; badSample: string }>(child)
    child.send({ op: 'stop' })
    const counts = await result
    console.log(`reads: ${String(counts.reads)}, with no file: ${String(counts.enoent)}`)
    expect(counts.bad).toBe(0)
    expect(counts.badSample).toBe('')
    expect(counts.reads).toBeGreaterThan(0)
  }, 90_000)
})
