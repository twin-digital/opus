import { execFileSync, fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import fs from 'node:fs'
import path from 'node:path'

import { hubInputs } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommitStep } from './replace-file.js'
import type { Rig } from './test/code.js'
import { makeRig, useControlled } from './test/code.js'

const A = 'export const a = 1\n'
const B = 'export const b = 1\n'
const HAND = 'export const hand = 1\n'
const HAND2 = 'export const hand = 2\n'
const PART = 'export const part = 1\n'

type Way = 'inplace' | 'rename' | 'rmnew'
const WAYS: Way[] = ['inplace', 'rename', 'rmnew']

describe('a newer hand edit wins over a write', () => {
  const { state, start, settle, afterJob, target, read } = useControlled()

  /**
   * A save of a person.
   */
  const save = (file: string, text: string, way: Way) => {
    if (way === 'inplace') {
      fs.writeFileSync(file, text)
    } else if (way === 'rename') {
      fs.writeFileSync(`${file}.save`, text)
      fs.renameSync(`${file}.save`, file)
    } else {
      fs.rmSync(file, { force: true })
      fs.writeFileSync(file, text, { flag: 'wx' })
    }
  }

  /**
   * The texts of the `set-files` inputs of the record that name the path.
   */
  const recorded = (key: string) =>
    state.rig.hub
      .record()
      .filter((input) => input.type === 'code/set-files')
      .map((input) => (input.payload as { files: Record<string, string | null | undefined> }).files[key])
      .filter((text) => text !== undefined)

  /**
   * Runs barrier jobs until two of them in a row find nothing to take and nothing to write.
   */
  const quiesce = async () => {
    const rig = state.rig
    let idle = 0
    for (let round = 0; round < 20; round += 1) {
      const before = rig.syncs.length
      state.mock.fire(rig.scripts, null)
      await vi.advanceTimersByTimeAsync(50)
      await rig.until(() => rig.syncs.length > before)
      await vi.advanceTimersByTimeAsync(50)
      const jobs = rig.syncs.slice(before)
      const quiet = jobs.every((job) => job.taken.length === 0 && job.written.length === 0 && job.removed.length === 0)
      idle = quiet && vi.getTimerCount() === 0 ? idle + 1 : 0
      if (idle >= 2) {
        return
      }
    }
    throw new Error('the storage did not become idle')
  }

  /**
   * The folder and the part are equal, and no file of a write is left.
   */
  const expectAgreement = () => {
    const rig = state.rig
    const names = fs.readdirSync(rig.scripts)
    expect(names.filter((name) => /\.(tmp|wishem-old)$/.test(name))).toEqual([])
    const disk = Object.fromEntries(
      names
        .filter((name) => fs.lstatSync(path.join(rig.scripts, name)).isFile())
        .map((name) => [`scripts/${name}`, fs.readFileSync(path.join(rig.scripts, name), 'utf8')]),
    )
    expect(disk).toEqual(rig.part())
  }

  /**
   * A text of a person is in the folder, in the record, or in a replaced file.
   */
  const expectKept = (key: string, text: string) => {
    const name = key.slice('scripts/'.length)
    const kept =
      (fs.existsSync(target(name)) && read(name) === text) ||
      recorded(key).includes(text) ||
      state.rig.replaced().includes(`${key}=${text}`)
    expect(kept, `${text} is kept`).toBe(true)
  }

  describe('at the hold point of a write', () => {
    for (const way of ['inplace', 'rename'] as const) {
      it(`takes an edit by ${way}, and prints the line`, async () => {
        await start({
          scripts: { 'Color.ts': A },
          holdWrite: () => {
            if (state.rig.syncs.length === 1) {
              save(target('Color.ts'), HAND, way)
            }
            return Promise.resolve()
          },
        })
        await state.rig.send({ 'scripts/Color.ts': PART })
        await state.rig.waitSyncs(2)
        await quiesce()
        expect(read('Color.ts')).toBe(HAND)
        expect(state.rig.part()['scripts/Color.ts']).toBe(HAND)
        expect(recorded('scripts/Color.ts')).toEqual([PART, HAND])
        expect(state.rig.lines).toContain(
          `wishem: ${target('Color.ts')} was edited by hand at the same time, so the edit stays`,
        )
        expectAgreement()
      })
    }

    it('takes an edit that is equal to the new text with no input and no line', async () => {
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          if (state.rig.syncs.length === 1) {
            fs.writeFileSync(target('Color.ts'), PART)
          }
          return Promise.resolve()
        },
      })
      await state.rig.send({ 'scripts/Color.ts': PART })
      await state.rig.waitSyncs(2)
      await quiesce()
      expect(read('Color.ts')).toBe(PART)
      expect(recorded('scripts/Color.ts')).toEqual([PART])
      expect(state.rig.lines.filter((line) => line.includes('edited by hand'))).toEqual([])
      expectAgreement()
    })

    it('takes a removal by the person with a null', async () => {
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          if (state.rig.syncs.length === 1) {
            fs.rmSync(target('Color.ts'))
          }
          return Promise.resolve()
        },
      })
      await state.rig.send({ 'scripts/Color.ts': PART })
      await state.rig.waitSyncs(2)
      await quiesce()
      expect(fs.existsSync(target('Color.ts'))).toBe(false)
      expect(recorded('scripts/Color.ts')).toEqual([PART, null])
      expect(state.rig.part()).toEqual({})
      expectAgreement()
    })

    it('takes a write by the person at the hold point of a removal', async () => {
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          if (state.rig.syncs.length === 1) {
            fs.writeFileSync(target('Color.ts'), HAND)
          }
          return Promise.resolve()
        },
      })
      await state.rig.send({ 'scripts/Color.ts': null })
      await state.rig.waitSyncs(2)
      await quiesce()
      expect(read('Color.ts')).toBe(HAND)
      expect(state.rig.part()['scripts/Color.ts']).toBe(HAND)
      expect(recorded('scripts/Color.ts')).toEqual([null, HAND])
      expectAgreement()
    })

    it('writes the newer text of a new input at the hold point', async () => {
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: async () => {
          if (state.rig.syncs.length === 1) {
            await state.rig.send({ 'scripts/Color.ts': HAND })
          }
        },
      })
      await state.rig.send({ 'scripts/Color.ts': PART })
      await state.rig.until(() => state.rig.syncs.length >= 3)
      await quiesce()
      expect(read('Color.ts')).toBe(HAND)
      expect(state.rig.lines.filter((line) => line.includes('edited by hand'))).toEqual([])
      expectAgreement()
    })

    it('writes no file of the job for an edit of a different file', async () => {
      await start({
        scripts: { 'A.ts': A, 'B.ts': B },
        holdWrite: () => {
          if (state.rig.syncs.length === 1) {
            fs.writeFileSync(target('B.ts'), HAND)
          }
          return Promise.resolve()
        },
      })
      await state.rig.send({ 'scripts/A.ts': PART, 'scripts/B.ts': PART })
      await state.rig.waitSyncs(2)
      expect(state.rig.syncs[1].written).toEqual([])
      expect(read('A.ts')).toBe(A)
      await quiesce()
      expect(read('A.ts')).toBe(PART)
      expect(read('B.ts')).toBe(HAND)
      expectKept('scripts/B.ts', PART)
      expectAgreement()
    })

    it('keeps the edit of the first hold point over 5 rewinds in one turn', async () => {
      let armed = false
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          if (armed) {
            armed = false
            fs.writeFileSync(target('Color.ts'), HAND)
          }
          return Promise.resolve()
        },
      })
      const rig = state.rig
      const positions: number[] = []
      for (const text of ['t1\n', 't2\n', 't3\n', 't4\n', 't5\n']) {
        positions.push(rig.hub.record().length)
        await rig.send({ 'scripts/Color.ts': text })
        await quiesce()
      }
      armed = true
      const rewinds = [...positions].reverse().map((position) => rig.person.submit(hubInputs.rewind(position)))
      await Promise.all(rewinds)
      await quiesce()
      expect(armed).toBe(false)
      expect(read('Color.ts')).toBe(HAND)
      expect(rig.part()['scripts/Color.ts']).toBe(HAND)
      expectAgreement()
    })
  })

  describe('with a save at a step of a commit', () => {
    interface Cell {
      name: string
      saves: [CommitStep, number][]
    }
    const cells: Cell[] = [
      { name: 'start', saves: [['start', 1]] },
      { name: 'moved', saves: [['moved', 1]] },
      {
        name: 'compared',
        saves: [
          ['start', 1],
          ['compared', 2],
        ],
      },
      { name: 'placed', saves: [['placed', 1]] },
      {
        name: 'start and moved',
        saves: [
          ['start', 1],
          ['moved', 2],
        ],
      },
    ]
    for (const cell of cells) {
      for (const index of [0, 1]) {
        for (const way of WAYS) {
          it(`keeps a save at ${cell.name} of the ${index === 0 ? 'first' : 'second'} file, by ${way}`, async () => {
            const files = ['A.ts', 'B.ts']
            const done = new Set<number>()
            await start({
              scripts: { 'A.ts': A, 'B.ts': B },
              onCommitStep: (step, file) => {
                if (path.basename(file) !== files[index]) {
                  return
                }
                for (const [number, [wanted, which]] of cell.saves.entries()) {
                  if (step === wanted && !done.has(number)) {
                    done.add(number)
                    save(file, which === 1 ? HAND : HAND2, way)
                    return
                  }
                }
              },
            })
            const rig = state.rig
            await rig.send({ 'scripts/A.ts': 'part A\n', 'scripts/B.ts': 'part B\n' })
            await rig.waitSyncs(2)
            await quiesce()
            const saved = files[index]
            const key = `scripts/${saved}`
            const last = cell.saves.at(-1)?.[1] === 1 ? HAND : HAND2
            expect(done.size).toBe(cell.saves.length)
            expect(read(saved)).toBe(last)
            expect(rig.part()[key]).toBe(last)
            const other = files[1 - index]
            expect(read(other)).toBe(other === 'A.ts' ? 'part A\n' : 'part B\n')
            const wrote = rig.lines.some((line) => line.startsWith(`wishem: wrote ${target(saved)}`))
            expect(wrote).toBe(cell.name === 'placed')
            for (const [number, [, which]] of cell.saves.entries()) {
              // a save in place on the file of an earlier save overwrites that save
              if (way !== 'inplace' || number === cell.saves.length - 1) {
                expectKept(key, which === 1 ? HAND : HAND2)
              }
            }
            expectAgreement()
          })
        }
      }
    }

    it('keeps the new file of an input at the path of a write', async () => {
      await start({
        scripts: { 'A.ts': A },
        onCommitStep: (step, file) => {
          if (step === 'start' && path.basename(file) === 'New.ts') {
            fs.writeFileSync(file, HAND)
          }
        },
      })
      await state.rig.send({ 'scripts/New.ts': PART })
      await state.rig.waitSyncs(2)
      await quiesce()
      expect(read('New.ts')).toBe(HAND)
      expect(state.rig.part()['scripts/New.ts']).toBe(HAND)
      expectAgreement()
    })

    it('does not write a file of a job that has a removal by the person directly before the move', async () => {
      await start({
        scripts: { 'A.ts': A },
        onCommitStep: (step, file) => {
          if (step === 'start') {
            fs.rmSync(file)
          }
        },
      })
      await state.rig.send({ 'scripts/A.ts': PART })
      await state.rig.waitSyncs(2)
      await quiesce()
      expect(fs.existsSync(target('A.ts'))).toBe(false)
      expect(recorded('scripts/A.ts')).toEqual([PART, null])
      expectAgreement()
    })

    for (const kind of ['link', 'fifo', 'folder'] as const) {
      for (const index of [0, 1]) {
        it(`leaves a ${kind} at the path of the ${index === 0 ? 'first' : 'second'} file with its content`, async () => {
          const files = ['A.ts', 'B.ts']
          let armed = true
          let linkTarget = ''
          await start({
            scripts: { 'A.ts': A, 'B.ts': B },
            onCommitStep: (step, file) => {
              if (step !== 'start' || !armed || path.basename(file) !== files[index]) {
                return
              }
              armed = false
              fs.rmSync(file)
              if (kind === 'link') {
                linkTarget = path.join(state.rig.root, 'target.txt')
                fs.writeFileSync(linkTarget, 'target\n')
                fs.symlinkSync(linkTarget, file)
              } else if (kind === 'fifo') {
                execFileSync('mkfifo', [file])
              } else {
                fs.mkdirSync(file)
              }
            },
          })
          const rig = state.rig
          await rig.send({ 'scripts/A.ts': 'part A\n', 'scripts/B.ts': 'part B\n' })
          await rig.waitSyncs(2)
          await vi.advanceTimersByTimeAsync(200)
          const saved = target(files[index])
          const info = fs.lstatSync(saved)
          expect(
            kind === 'link' ? info.isSymbolicLink()
            : kind === 'fifo' ? info.isFIFO()
            : info.isDirectory(),
          ).toBe(true)
          if (kind === 'link') {
            expect(fs.readFileSync(linkTarget, 'utf8')).toBe('target\n')
          }
          expect(fs.readdirSync(rig.scripts).filter((name) => /\.(tmp|wishem-old)$/.test(name))).toEqual([])
        })
      }
    }
  })

  it('takes a hand edit that no write follows', async () => {
    await start({ scripts: { 'A.ts': A } })
    fs.writeFileSync(target('A.ts'), B)
    await settle(state.rig.scripts, 'A.ts', () => state.rig.part()['scripts/A.ts'] === B)
    await afterJob(() => state.rig.tick())
    expectAgreement()
  })
})

const here = path.dirname(fileURLToPath(import.meta.url))
const SAVE_CHILD = path.join(here, 'fixtures', 'save-child.mjs')
const ROUNDS = 30
const PERIOD_NS = 120_000_000n
const CHILD_MS = 75_000
const DEADLINE_MS = 85_000

interface SaveResult {
  round: number
  way: string
  text: string
  ok: boolean
}

describe('a second process saves at the time of each write', () => {
  const children = new Set<ChildProcess>()
  const rigs: Rig[] = []

  afterEach(async () => {
    for (const child of children) {
      child.kill('SIGKILL')
    }
    children.clear()
    for (const rig of rigs.splice(0)) {
      await rig.close()
    }
  })

  const spinUntil = (ns: bigint) => {
    while (process.hrtime.bigint() < ns) {
      // busy wait for a common start
    }
  }

  it('loses no save in place or by a handle at the paths, in the record, or in the replaced files', async () => {
    const deadline = Date.now() + DEADLINE_MS
    const files: Record<string, string> = {}
    for (let round = 0; round < ROUNDS; round += 1) {
      files[`R${String(round)}.ts`] = `old text of round ${String(round)}`
    }
    let start = 0n
    let current = 0
    const rig = await makeRig({
      scripts: files,
      // The hold ends at the common start of the round, so the commit and the save meet.
      holdWrite: () => {
        spinUntil(start + BigInt(current) * PERIOD_NS)
        return Promise.resolve()
      },
    })
    rigs.push(rig)
    rig.storage.watch()
    await rig.waitSyncs(1)
    const child = fork(
      SAVE_CHILD,
      [JSON.stringify({ mode: 'save', dir: rig.scripts, rounds: ROUNDS, periodNs: Number(PERIOD_NS) })],
      {
        execArgv: [],
        stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
      },
    )
    children.add(child)
    const killer = setTimeout(() => child.kill('SIGKILL'), CHILD_MS)
    const result = new Promise<{ results: SaveResult[] }>((resolve, reject) => {
      child.on('message', (message: { op: string }) => {
        if (message.op === 'done') {
          clearTimeout(killer)
          resolve(message as unknown as { results: SaveResult[] })
        }
      })
      child.once('exit', () => {
        reject(new Error('the child ended before its result'))
      })
    })
    result.catch(() => undefined)
    await new Promise<void>((resolve, reject) => {
      child.once('message', (message: { op: string }) => {
        if (message.op === 'ready') {
          resolve()
        }
      })
      child.once('exit', () => {
        reject(new Error('the child ended before its ready message'))
      })
    })
    start = process.hrtime.bigint() + 300_000_000n
    child.send({ op: 'start', t0: start.toString() })
    for (current = 0; current < ROUNDS; current += 1) {
      const count = rig.syncs.length
      spinUntil(start + BigInt(current) * PERIOD_NS - 60_000_000n)
      await rig.send({ [`scripts/R${String(current)}.ts`]: `part of round ${String(current)}` })
      await rig.until(() => rig.syncs.length > count, Math.max(1, deadline - Date.now()))
    }
    const { results } = await Promise.race([
      result,
      new Promise<never>((_resolve, reject) => {
        setTimeout(
          () => {
            child.kill('SIGKILL')
            reject(new Error('the common deadline ended'))
          },
          Math.max(1, deadline - Date.now()),
        ).unref()
      }),
    ])
    // The storage takes the last hand edits, and then the folder and the part agree.
    await rig.until(
      () => {
        const names = fs.readdirSync(rig.scripts)
        return (
          !names.some((name) => /\.(tmp|wishem-old|save)$/.test(name)) &&
          names.every((name) => rig.part()[`scripts/${name}`] === fs.readFileSync(path.join(rig.scripts, name), 'utf8'))
        )
      },
      Math.max(1, deadline - Date.now()),
    )
    const recorded = new Set<string>()
    for (const input of rig.hub.record()) {
      if (input.type === 'code/set-files') {
        for (const text of Object.values((input.payload as { files: Record<string, string | null> }).files)) {
          if (text !== null) {
            recorded.add(text)
          }
        }
      }
    }
    const replaced = rig.replaced().map((entry) => entry.slice(entry.indexOf('=') + 1))
    const lost = results
      .filter((entry) => entry.ok)
      .filter((entry) => {
        const file = path.join(rig.scripts, `R${String(entry.round)}.ts`)
        const onDisk = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === entry.text
        return !onDisk && !recorded.has(entry.text) && !replaced.includes(entry.text)
      })
    // Most saves worked, and at least one save met a write of the storage.
    expect(results.filter((entry) => entry.ok).length).toBeGreaterThan(ROUNDS / 2)
    expect(rig.lines.filter((line) => line.includes('was edited by hand at the same time')).length).toBeGreaterThan(0)
    expect(results).toHaveLength(ROUNDS)
    // a save by a new file that lands during the rename of a commit is replaced
    expect(lost.filter((entry) => !['rename', 'rmnew'].includes(entry.way))).toEqual([])
  }, 100_000)
})
