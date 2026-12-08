import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'

import { codeInputs } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'

import { readCodeFolders } from './code-folders.js'
import { attachCodeStorage } from './code-storage.js'
import type { CodeStorage } from './code-storage.js'
import type { Rig } from './test/code.js'
import { makeRig, WAIT_MS } from './test/code.js'

const QUIET = 1000
const TEST_MS = 60_000
// Rounds of reads that the reader finishes while a commit waits at `placed`.
const READ_ROUNDS = 20
const HOLD_LIMIT_MS = 10_000
const A = 'export const a = 1\n'
const here = path.dirname(fileURLToPath(import.meta.url))
const READER = path.join(here, 'fixtures', 'read-loop-child.mjs')

describe('code storage with a real watch', () => {
  const rigs: Rig[] = []
  const readers = new Set<Worker>()

  afterEach(async () => {
    for (const reader of readers) {
      await reader.terminate()
    }
    readers.clear()
    for (const rig of rigs.splice(0)) {
      await rig.close()
    }
  })

  const open = async (options: Parameters<typeof makeRig>[0] = {}) => {
    const rig = await makeRig({ quietMs: QUIET, ...options })
    rigs.push(rig)
    rig.storage.watch()
    await rig.waitSyncs(1)
    return rig
  }

  /**
   * Waits for the quiet job that took the paths, then for a known later input.
   */
  const settled = async (rig: Rig, check: () => boolean) => {
    await rig.until(check)
    await rig.tick()
  }

  it(
    'takes a save through a temporary file and a rename and then a save in place as one input',
    async () => {
      const rig = await open({ scripts: { 'Color.ts': A } })
      const file = path.join(rig.scripts, 'Color.ts')
      fs.writeFileSync(`${file}.swp`, 'renamed\n')
      fs.renameSync(`${file}.swp`, file)
      fs.writeFileSync(file, 'in place\n')
      await settled(rig, () => rig.part()['scripts/Color.ts'] === 'in place\n')
      expect(rig.sent()).toHaveLength(1)
    },
    TEST_MS,
  )

  it(
    'takes 20 saves and a sidecar as one input',
    async () => {
      const rig = await open({ scripts: { 'Color.ts': A, 'Color.script.json': '{}' } })
      for (let index = 0; index < 20; index += 1) {
        fs.writeFileSync(path.join(rig.scripts, 'Color.ts'), `save ${String(index)}\n`)
      }
      fs.writeFileSync(path.join(rig.scripts, 'Color.script.json'), '{"a":1}')
      await settled(rig, () => rig.part()['scripts/Color.script.json'] === '{"a":1}')
      expect(rig.sent()).toHaveLength(1)
      expect(rig.part()['scripts/Color.ts']).toBe('save 19\n')
    },
    TEST_MS,
  )

  it(
    'takes saves that last longer than the quiet time, with a gap shorter than it, as one input',
    async () => {
      const rig = await open({ scripts: { 'Color.ts': A } })
      for (let index = 0; index < 4; index += 1) {
        fs.writeFileSync(path.join(rig.scripts, 'Color.ts'), `save ${String(index)}\n`)
        // eslint-disable-next-line wishem/no-fixed-wait -- the time between the saves is the subject of the test
        await new Promise((resolve) => setTimeout(resolve, QUIET * 0.4))
      }
      await settled(rig, () => rig.part()['scripts/Color.ts'] === 'save 3\n')
      expect(rig.sent()).toHaveLength(1)
    },
    TEST_MS,
  )

  it(
    'takes code with a fault as code and writes nothing over it',
    async () => {
      const rig = await open({ scripts: { 'Color.ts': A } })
      const file = path.join(rig.scripts, 'Color.ts')
      fs.writeFileSync(file, 'const = (\n')
      await settled(rig, () => rig.part()['scripts/Color.ts'] === 'const = (\n')
      expect(fs.readFileSync(file, 'utf8')).toBe('const = (\n')
      expect(rig.replaced()).toEqual([])
    },
    TEST_MS,
  )

  it(
    'takes an added and a removed file in one input each',
    async () => {
      const rig = await open({ scripts: { 'Old.ts': A, 'Old.script.json': '{}' } })
      fs.writeFileSync(path.join(rig.scripts, 'New.ts'), A)
      await settled(rig, () => 'scripts/New.ts' in rig.part())
      fs.rmSync(path.join(rig.scripts, 'Old.ts'))
      fs.rmSync(path.join(rig.scripts, 'Old.script.json'))
      await settled(rig, () => !('scripts/Old.ts' in rig.part()))
      expect(rig.sent().map((input) => input.payload)).toEqual([
        { files: { 'scripts/New.ts': A } },
        { files: { 'scripts/Old.ts': null, 'scripts/Old.script.json': null } },
      ])
    },
    TEST_MS,
  )

  it(
    'sends no input for its own write, and follows a hand edit after that write',
    async () => {
      const rig = await open({ scripts: { 'Color.ts': A } })
      await rig.send({ 'scripts/Color.ts': 'by input\n' })
      await rig.until(() => fs.readFileSync(path.join(rig.scripts, 'Color.ts'), 'utf8') === 'by input\n')
      fs.writeFileSync(path.join(rig.scripts, 'Color.ts'), 'by hand\n')
      await settled(rig, () => rig.part()['scripts/Color.ts'] === 'by hand\n')
      expect(rig.sent().map((input) => input.payload)).toEqual([{ files: { 'scripts/Color.ts': 'by hand\n' } }])
    },
    TEST_MS,
  )

  it(
    'gives one set-files to the second storage, and none to the first, for two storages on one folder',
    async () => {
      const first = await open({ scripts: { 'Color.ts': A } })
      const hub = createHub({
        subsystems: [(await import('@thrashplay/wishem-core')).createCode({ id: 'code', files: first.part() })],
      })
      const lines: string[] = []
      const readFirst = await readCodeFolders(first.folders)
      const model = path.join(first.root, 'model2')
      fs.mkdirSync(model)
      let ended = 0
      let sawSecond: () => void = () => undefined
      const second = attachCodeStorage({
        hub,
        id: 'code',
        folders: first.folders,
        modelFolder: model,
        first: readFirst,
        log: (line) => lines.push(line),
        onSync: () => {
          ended += 1
          if ((hub.read().code as Record<string, string>)['scripts/Color.ts'] === 'by first\n') {
            sawSecond()
          }
        },
        quietMs: QUIET,
      })
      hub.start()
      try {
        second.watch()
        await first.send({ 'scripts/Color.ts': 'by first\n' })
        await first.until(() => fs.readFileSync(path.join(first.scripts, 'Color.ts'), 'utf8') === 'by first\n')
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('the second storage sent no input in 15 s'))
          }, WAIT_MS)
          sawSecond = () => {
            clearTimeout(timer)
            resolve()
          }
          if ((hub.read().code as Record<string, string>)['scripts/Color.ts'] === 'by first\n') {
            sawSecond()
          }
        })
        expect(hub.record().filter((input) => input.type === 'code/set-files')).toHaveLength(1)
        expect(first.sent()).toHaveLength(0)
        expect(ended).toBeGreaterThan(0)
      } finally {
        await second.close()
        hub.stop()
      }
    },
    TEST_MS,
  )

  it(
    'takes a change between the first read and watch()',
    async () => {
      const rig = await makeRig({ quietMs: QUIET, scripts: { 'Color.ts': A } })
      rigs.push(rig)
      fs.writeFileSync(path.join(rig.scripts, 'Color.ts'), 'before watch\n')
      rig.storage.watch()
      await settled(rig, () => rig.part()['scripts/Color.ts'] === 'before watch\n')
      expect(rig.sent()).toHaveLength(1)
    },
    TEST_MS,
  )

  describe('rewinds', () => {
    const rewind = async (rig: Rig, seq: number) => {
      const outcome = await rig.person.submit(hubInputs.rewind(seq))
      expect(outcome.ok).toBe(true)
      await rig.until(() => {
        const files = rig.part()
        const names = fs.readdirSync(rig.scripts).filter((name) => !name.startsWith('.'))
        return (
          names.length === Object.keys(files).length &&
          Object.entries(files).every(([key, text]) => {
            const file = path.join(rig.scripts, key.split('/')[1])
            return fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text
          })
        )
      }, WAIT_MS)
    }

    it(
      'restores each of three texts of one file, and then a rewind forward',
      async () => {
        const rig = await open({ scripts: { 'Color.ts': 'zero\n' } })
        const file = path.join(rig.scripts, 'Color.ts')
        await rig.send({ 'scripts/Color.ts': 'one\n' })
        await rig.until(() => fs.readFileSync(file, 'utf8') === 'one\n')
        await rig.send({ 'scripts/Color.ts': 'two\n' })
        await rig.until(() => fs.readFileSync(file, 'utf8') === 'two\n')
        await rig.send({ 'scripts/Color.ts': 'three\n' })
        await rig.until(() => fs.readFileSync(file, 'utf8') === 'three\n')
        await rewind(rig, 1)
        expect(fs.readFileSync(file, 'utf8')).toBe('one\n')
        await rewind(rig, 3)
        expect(fs.readFileSync(file, 'utf8')).toBe('three\n')
        await rewind(rig, 2)
        expect(fs.readFileSync(file, 'utf8')).toBe('two\n')
        expect(rig.sent()).toHaveLength(0)
      },
      TEST_MS,
    )

    it(
      'removes an added pair and restores a removed pair',
      async () => {
        const rig = await open({ scripts: { 'Old.ts': A, 'Old.script.json': '{}' } })
        await rig.send({ 'scripts/New.ts': 'new\n', 'scripts/New.script.json': '{"n":1}' })
        await rig.until(() => fs.existsSync(path.join(rig.scripts, 'New.script.json')))
        await rig.send({ 'scripts/Old.ts': null, 'scripts/Old.script.json': null })
        await rig.until(() => !fs.existsSync(path.join(rig.scripts, 'Old.ts')))
        await rewind(rig, 1)
        expect(fs.readdirSync(rig.scripts).sort()).toEqual(['New.script.json', 'New.ts', 'Old.script.json', 'Old.ts'])
        await rewind(rig, 0)
        expect(fs.readdirSync(rig.scripts).sort()).toEqual(['Old.script.json', 'Old.ts'])
        expect(fs.readFileSync(path.join(rig.scripts, 'Old.ts'), 'utf8')).toBe(A)
      },
      TEST_MS,
    )

    it(
      'keeps a reader of the sidecar from seeing a sidecar with no code file',
      async () => {
        const state = new Int32Array(new SharedArrayBuffer(12))
        const rig = await open({
          scripts: { 'Old.ts': A, 'Old.script.json': '{}' },
          onCommitStep: (step) => {
            // Hold each commit at `placed` until the reader finishes rounds that start after it.
            if (step === 'placed') {
              const target = Atomics.load(state, 0) + READ_ROUNDS
              for (let seen = Atomics.load(state, 0); seen < target; seen = Atomics.load(state, 0)) {
                if (Atomics.wait(state, 0, seen, HOLD_LIMIT_MS) === 'timed-out') {
                  throw new Error(`the reader finished no round in ${String(HOLD_LIMIT_MS)} ms`)
                }
              }
            }
          },
        })
        const reader = new Worker(READER, {
          workerData: { dir: rig.scripts, code: 'Old.ts', sidecar: 'Old.script.json', shared: state.buffer },
        })
        readers.add(reader)
        await rig.send({ 'scripts/Old.ts': null, 'scripts/Old.script.json': null })
        await rig.until(() => !fs.existsSync(path.join(rig.scripts, 'Old.ts')))
        await rig.send({ 'scripts/Old.ts': 'again\n', 'scripts/Old.script.json': '{"a":1}' })
        await rig.until(() => fs.existsSync(path.join(rig.scripts, 'Old.script.json')))
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('the reader did not stop in 20 s'))
          }, 20_000)
          reader.once('message', () => {
            clearTimeout(timer)
            resolve()
          })
          reader.once('error', reject)
          Atomics.store(state, 2, 1)
        })
        expect(Atomics.load(state, 0)).toBeGreaterThan(0)
        expect(Atomics.load(state, 1)).toBe(0)
      },
      TEST_MS,
    )

    it(
      'runs no event of the process between the writes of a code file and its sidecar',
      async () => {
        let armed = false
        let commits = 0
        const marks: string[] = []
        const rig = await open({
          scripts: { 'Color.ts': A, 'Color.script.json': '{}' },
          onCommitStep: (step) => {
            if (step === 'start') {
              commits += 1
              if (commits === 1 && !armed) {
                armed = true
                setImmediate(() => marks.push('immediate'))
                void Promise.resolve().then(() => marks.push('promise'))
              }
            }
            if (step === 'done') {
              marks.push(`done${String(commits)}`)
            }
          },
        })
        await rig.send({ 'scripts/Color.ts': 'new\n', 'scripts/Color.script.json': '{"n":1}' })
        await rig.until(() => marks.includes('immediate') && marks.includes('promise'))
        expect(marks.slice(0, 2)).toEqual(['done1', 'done2'])
      },
      TEST_MS,
    )
  })
})

void codeInputs
