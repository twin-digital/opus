import { execFileSync, fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

import { codeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fillTotal, useControlled } from './test/code.js'

const hooks = vi.hoisted(() => ({
  readdir: undefined as undefined | ((folder: string) => void),
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    readdir: ((folder: string, ...rest: unknown[]) => {
      hooks.readdir?.(folder)
      return (actual.readdir as (...args: unknown[]) => unknown)(folder, ...rest)
    }) as typeof actual.readdir,
  }
})

const A = 'export const a = 1\n'
const B = 'export const b = 1\n'
const HAND = 'export const hand = 1\n'
const PART = 'export const part = 1\n'
const BIG = 'x'.repeat(2000)

describe('failures of the code storage', () => {
  const { state, start, settle, afterJob, target, read } = useControlled()

  // Runs before the hook of `useControlled`, so the rig is open.
  afterEach(() => {
    const folder = state.rig.scripts
    if (fs.existsSync(folder)) {
      expect(fs.readdirSync(folder).filter((name) => /^\..*\.(tmp|wishem-old)$/.test(name))).toEqual([])
    }
    hooks.readdir = undefined
  })

  const failOnce = (name: 'renameSync' | 'linkSync', test: (from: string, to: string) => boolean, code = 'EACCES') => {
    const actual = fs[name].bind(fs)
    let failed = 0
    vi.spyOn(fs, name).mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
      if (failed === 0 && test(String(from), String(to))) {
        failed += 1
        throw Object.assign(new Error(`${code}: mock, ${name}`), { code })
      }
      actual(from, to)
    })
    return () => failed
  }

  const cannotWrite = () => state.rig.lines.filter((line) => line.includes('cannot write'))

  describe('a failed write', () => {
    it('leaves the old text at the path after a failed link of the old file, and writes at the next try', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const failed = failOnce('linkSync', (_from, to) => to.endsWith('.wishem-old'), 'EBUSY')
      await state.rig.send({ 'scripts/Color.ts': PART })
      await state.rig.waitSyncs(2)
      expect(failed()).toBe(1)
      expect(read('Color.ts')).toBe(A)
      expect(cannotWrite()).toHaveLength(1)
      expect(cannotWrite()[0]).toContain(target('Color.ts'))
      expect(state.rig.part()['scripts/Color.ts']).toBe(PART)
      await state.rig.send({ 'scripts/Other.ts': B })
      await state.rig.until(() => read('Color.ts') === PART)
      expect(read('Other.ts')).toBe(B)
    })

    it('leaves the old text at the path after a failed rename of the new file, and writes at the next try', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const failed = failOnce('renameSync', (from, to) => from.endsWith('.tmp') && to.endsWith('Color.ts'), 'ENOSPC')
      await state.rig.send({ 'scripts/Color.ts': PART })
      await state.rig.waitSyncs(2)
      expect(failed()).toBe(1)
      expect(read('Color.ts')).toBe(A)
      expect(cannotWrite()).toHaveLength(1)
      expect(cannotWrite()[0]).toContain('ENOSPC')
      expect(state.rig.part()['scripts/Color.ts']).toBe(PART)
      await state.rig.send({ 'scripts/Other.ts': B })
      await state.rig.until(() => read('Color.ts') === PART)
    })

    it('stops before the sidecar when the write of a code file fails', async () => {
      await start({ scripts: { 'Color.ts': A, 'Color.script.json': '{}' } })
      failOnce('linkSync', (from, to) => from.endsWith('Color.ts') && to.endsWith('.wishem-old'), 'EBUSY')
      await state.rig.send({ 'scripts/Color.ts': PART, 'scripts/Color.script.json': '{"a":1}' })
      await state.rig.waitSyncs(2)
      expect(read('Color.script.json')).toBe('{}')
      expect(read('Color.ts')).toBe(A)
      expect(cannotWrite()).toHaveLength(1)
    })
  })

  describe('an edit that the hub refuses', () => {
    const counter = () => {
      let attempts = 0
      return {
        attempts: () => attempts,
        beforeSubmit: async (_input: unknown, hub: Hub) => {
          attempts += 1
          if (attempts === 1) {
            await fillTotal(hub, 1000)
          }
        },
      }
    }

    it('keeps the file, prints the problem, and sends the edit again only at a change', async () => {
      const count = counter()
      await start({ scripts: { 'Color.ts': A }, beforeSubmit: count.beforeSubmit })
      const rig = state.rig
      fs.writeFileSync(target('Color.ts'), BIG)
      await settle(rig.scripts, 'Color.ts')
      expect(count.attempts()).toBe(1)
      expect(rig.lines.filter((line) => line.includes('the limit is'))).toHaveLength(1)
      await settle(rig.scripts, 'Color.ts')
      await settle(rig.scripts, 'Color.ts')
      expect(count.attempts()).toBe(1)
      expect(read('Color.ts')).toBe(BIG)
      // A rewind changes the part and frees the room: the edit is sent again.
      await rig.person.submit(hubInputs.rewind(0))
      for (let round = 0; round < 6 && count.attempts() < 2; round += 1) {
        await settle(rig.scripts, 'Color.ts')
      }
      await settle(rig.scripts, 'Color.ts', () => rig.part()['scripts/Color.ts'] === BIG)
      expect(count.attempts()).toBe(2)
      expect(read('Color.ts')).toBe(BIG)
    })

    it('prints the line of a path that is not written after a rewind of the file', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const rig = state.rig
      await fillTotal(rig.hub, 1000)
      const full = rig.hub.record().length
      await afterJob(() => rig.send({ 'scripts/Color.ts': B }))
      await rig.until(() => read('Color.ts') === B)
      fs.writeFileSync(target('Color.ts'), BIG)
      await settle(rig.scripts, 'Color.ts')
      expect(rig.part()['scripts/Color.ts']).toBe(B)
      const named = () => rig.lines.filter((line) => line.includes(target('Color.ts')))
      const before = named().length
      await afterJob(() => rig.person.submit(hubInputs.rewind(full)))
      await rig.until(() => named().length > before)
      expect(rig.part()['scripts/Color.ts']).toBe(A)
      expect(read('Color.ts')).toBe(BIG)
      // One line names the path, in either variant.
      const lines = named().slice(before)
      expect(lines).toHaveLength(1)
      expect(lines[0]).toMatch(/ is not (written|kept in the state): /)
    })

    it('takes a smaller file after a refused file', async () => {
      const count = counter()
      await start({ scripts: { 'Color.ts': A }, beforeSubmit: count.beforeSubmit })
      const rig = state.rig
      fs.writeFileSync(target('Color.ts'), BIG)
      await settle(rig.scripts, 'Color.ts')
      fs.writeFileSync(target('Color.ts'), HAND)
      await settle(rig.scripts, 'Color.ts', () => rig.part()['scripts/Color.ts'] === HAND)
      expect(read('Color.ts')).toBe(HAND)
    })

    it('takes the good file and the removal of a burst, and a rewind writes the good file', async () => {
      const count = counter()
      await start({ scripts: { 'Color.ts': A, 'Old.ts': B }, beforeSubmit: count.beforeSubmit })
      const rig = state.rig
      fs.writeFileSync(target('Color.ts'), HAND)
      fs.rmSync(target('Old.ts'))
      fs.writeFileSync(target('Big.ts'), BIG)
      await settle(rig.scripts, null, () => rig.part()['scripts/Color.ts'] === HAND)
      await rig.until(() => !('scripts/Old.ts' in rig.part()))
      expect(rig.part()['scripts/Big.ts']).toBeUndefined()
      expect(rig.lines.filter((line) => line.includes('the limit is'))).toHaveLength(1)
      fs.writeFileSync(target('Color.ts'), 'tmp\n')
      await settle(rig.scripts, 'Color.ts', () => rig.part()['scripts/Color.ts'] === 'tmp\n')
      await afterJob(() => rig.person.submit(hubInputs.rewind(rig.hub.record().length - 1)))
      await rig.until(() => read('Color.ts') === HAND)
      expect(read('Big.ts')).toBe(BIG)
    })

    it('refuses a file after the limit of the number of files', async () => {
      let attempts = 0
      await start({
        scripts: { 'Color.ts': A },
        beforeSubmit: async (_input, hub) => {
          attempts += 1
          if (attempts === 1) {
            const filler = hub.attach({ id: 'filler-count', kind: 'input' })
            const files: Record<string, string> = {}
            for (let index = 0; index < 999; index += 1) {
              files[`scripts/F${String(index).padStart(4, '0')}.ts`] = A
            }
            await filler.submit(codeInputs('code').setFiles(files))
            filler.close()
          }
        },
      })
      const rig = state.rig
      fs.writeFileSync(target('New.ts'), HAND)
      await settle(rig.scripts, 'New.ts')
      expect(rig.part()['scripts/New.ts']).toBeUndefined()
      expect(rig.lines.some((line) => line.includes('1000'))).toBe(true)
      expect(read('New.ts')).toBe(HAND)
    })
  })

  describe('files that are not state', () => {
    it('takes the first edit of a folder with 1005 files and holds the five other files', async () => {
      const many: Record<string, string> = {}
      for (let index = 0; index < 1005; index += 1) {
        many[`M${String(index).padStart(4, '0')}.ts`] = A
      }
      await start({ scripts: many })
      const rig = state.rig
      expect(Object.keys(rig.part())).toHaveLength(1000)
      fs.writeFileSync(target('M0007.ts'), HAND)
      await settle(rig.scripts, 'M0007.ts', () => rig.part()['scripts/M0007.ts'] === HAND)
      expect(rig.sent()).toHaveLength(1)
      expect(rig.sent()[0].payload).toEqual({ files: { 'scripts/M0007.ts': HAND } })
      expect(Object.keys(rig.part())).toHaveLength(1000)
    })

    it('holds a link at the start, and does not write it', async () => {
      await start({
        scripts: { 'Color.ts': A },
        prepare: ({ scripts }) => {
          fs.symlinkSync(path.join(scripts, 'Color.ts'), path.join(scripts, 'Leak.ts'))
        },
      })
      const rig = state.rig
      await afterJob(() => rig.send({ 'scripts/Leak.ts': PART }))
      expect(fs.lstatSync(target('Leak.ts')).isSymbolicLink()).toBe(true)
      expect(read('Color.ts')).toBe(A)
      expect(rig.sent()).toHaveLength(0)
    })

    it('holds a link made during the run with one line', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const rig = state.rig
      fs.symlinkSync(target('Color.ts'), target('Leak.ts'))
      await settle(rig.scripts, 'Leak.ts')
      await settle(rig.scripts, 'Leak.ts')
      expect(rig.lines.filter((line) => line.includes('Leak.ts'))).toEqual([
        `wishem: ${target('Leak.ts')} is not kept in the state: it is not a regular file`,
      ])
      expect(rig.sent()).toHaveLength(0)
    })

    it('holds a link at the hold point of a write, with the target unchanged', async () => {
      let armed = true
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          if (armed) {
            armed = false
            fs.writeFileSync(path.join(state.rig.root, 'target.txt'), 'target\n')
            fs.rmSync(target('Color.ts'))
            fs.symlinkSync(path.join(state.rig.root, 'target.txt'), target('Color.ts'))
          }
          return Promise.resolve()
        },
      })
      const rig = state.rig
      await rig.send({ 'scripts/Color.ts': PART })
      await rig.waitSyncs(2)
      await vi.advanceTimersByTimeAsync(200)
      await rig.until(() => rig.lines.some((line) => line.includes('Color.ts')))
      expect(fs.lstatSync(target('Color.ts')).isSymbolicLink()).toBe(true)
      expect(fs.readFileSync(path.join(rig.root, 'target.txt'), 'utf8')).toBe('target\n')
      expect(rig.sent()).toHaveLength(0)
    })

    it('keeps the earlier text of a file that is not text, with a line that names it', async () => {
      await start({ scripts: { 'data.json': '{}' } })
      const rig = state.rig
      fs.writeFileSync(target('data.json'), Buffer.from([0xff, 0xfe, 0x00]))
      await settle(rig.scripts, 'data.json')
      expect(rig.part()['scripts/data.json']).toBe('{}')
      expect(rig.lines).toEqual([`wishem: ${target('data.json')} is not kept in the state: it is not UTF-8 text`])
    })
  })

  describe('a folder that is removed or replaced', () => {
    it('keeps the scripts and takes the view after the scripts folder is removed', async () => {
      await start({ scripts: { 'Color.ts': A }, views: { 'V.tsx': A } })
      const rig = state.rig
      fs.rmSync(rig.scripts, { recursive: true })
      fs.writeFileSync(path.join(rig.views, 'V.tsx'), HAND)
      await settle(rig.views, 'V.tsx', () => rig.part()['views/V.tsx'] === HAND)
      expect(rig.part()['scripts/Color.ts']).toBe(A)
      expect(rig.sent()).toHaveLength(1)
      expect(rig.sent()[0].payload).toEqual({ files: { 'views/V.tsx': HAND } })
      expect(rig.lines.filter((line) => line.includes(rig.scripts))).toHaveLength(1)
    })

    it('stays so when the folder is made again, also 20 times, and sends no removal', async () => {
      await start({ scripts: { 'Color.ts': A }, views: { 'V.tsx': A } })
      const rig = state.rig
      const original = fs.statSync(rig.scripts, { bigint: true })
      fs.rmSync(rig.scripts, { recursive: true })
      for (let round = 0; round < 20; round += 1) {
        fs.mkdirSync(rig.scripts)
        expect(fs.statSync(rig.scripts, { bigint: true }).ino).not.toBe(original.ino)
        fs.rmdirSync(rig.scripts)
      }
      fs.mkdirSync(rig.scripts)
      fs.writeFileSync(path.join(rig.views, 'V.tsx'), HAND)
      await settle(rig.views, 'V.tsx', () => rig.part()['views/V.tsx'] === HAND)
      expect(rig.part()['scripts/Color.ts']).toBe(A)
      expect(rig.sent().every((input) => !JSON.stringify(input.payload).includes('null'))).toBe(true)
      expect(fs.readdirSync(rig.scripts)).toEqual([])
      await afterJob(() => rig.send({ 'scripts/Color.ts': PART }))
      await vi.advanceTimersByTimeAsync(200)
      expect(fs.readdirSync(rig.scripts)).toEqual([])
    })

    it('writes nothing in a second folder that replaces the folder at the hold point', async () => {
      let secondBefore: fs.BigIntStats | undefined
      let armed = true
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          if (armed) {
            armed = false
            const second = path.join(state.rig.root, 'second')
            fs.mkdirSync(second)
            // The same text as the file of the write: only the check of the identity keeps the file unchanged.
            fs.writeFileSync(path.join(second, 'Color.ts'), A)
            secondBefore = fs.statSync(path.join(second, 'Color.ts'), { bigint: true })
            fs.renameSync(state.rig.scripts, path.join(state.rig.root, 'scripts-old'))
            fs.symlinkSync(second, state.rig.scripts)
          }
          return Promise.resolve()
        },
      })
      const rig = state.rig
      await rig.send({ 'scripts/Color.ts': PART })
      await rig.waitSyncs(2)
      await vi.advanceTimersByTimeAsync(200)
      await rig.until(() => rig.lines.some((line) => line.includes('was replaced')))
      expect(fs.readdirSync(path.join(rig.root, 'second'))).toEqual(['Color.ts'])
      const secondAfter = fs.statSync(path.join(rig.root, 'second', 'Color.ts'), { bigint: true })
      expect([secondAfter.ino, secondAfter.ctimeNs]).toEqual([secondBefore?.ino, secondBefore?.ctimeNs])
      expect(fs.readFileSync(path.join(rig.root, 'second', 'Color.ts'), 'utf8')).toBe(A)
      expect(rig.lines.filter((line) => line.includes('was replaced'))).toHaveLength(1)
    })

    it('reads a folder that cannot be listed for one job and then can', async () => {
      await start({ scripts: { 'Color.ts': A }, views: { 'V.tsx': A } })
      const rig = state.rig
      hooks.readdir = (folder) => {
        if (folder.endsWith('scripts')) {
          hooks.readdir = undefined
          throw Object.assign(new Error('EMFILE: too many open files'), { code: 'EMFILE' })
        }
      }
      fs.writeFileSync(target('Color.ts'), HAND)
      await settle(rig.scripts, 'Color.ts')
      expect(rig.lines.filter((line) => line.includes('cannot be read'))).toHaveLength(1)
      expect(rig.sent()).toHaveLength(0)
      expect(rig.part()['scripts/Color.ts']).toBe(A)
      await settle(rig.scripts, 'Color.ts', () => rig.part()['scripts/Color.ts'] === HAND)
    })

    it('prints one line for a watch error, and a later input still reads the disk', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const rig = state.rig
      const entry = state.mock.watchers.find((watcher) => watcher.watcher.folder === rig.scripts)
      entry?.watcher.emit('error', new Error('EIO: watch failed'))
      expect(rig.lines).toEqual([`wishem: the watch of ${rig.scripts} failed: EIO: watch failed`])
      fs.writeFileSync(target('Color.ts'), HAND)
      await afterJob(() => rig.send({ 'scripts/Other.ts': B }))
      await rig.until(() => rig.part()['scripts/Color.ts'] === HAND)
    })
  })
})

const here = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_CHILD = path.join(here, 'fixtures', 'storage-child.mjs')
const KILL_MS = 30_000
const STEP_MS = 20_000

describe.skipIf(process.platform === 'win32')('a FIFO at the hold point, in a child process', () => {
  const children = new Set<ChildProcess>()
  const roots: string[] = []

  afterEach(() => {
    for (const child of children) {
      child.kill('SIGKILL')
    }
    children.clear()
    for (const root of roots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  // eslint-disable-next-line wishem/limits-fit-timeout -- KILL_MS runs at the same time as each step and ends the child
  it('does not block the process, leaves the FIFO, and prints one line', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-child-'))
    roots.push(root)
    const child = fork(STORAGE_CHILD, [JSON.stringify({ root, hold: true, files: { 'Color.ts': A } })], {
      execArgv: ['--conditions=source'],
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    })
    children.add(child)
    const killer = setTimeout(() => child.kill('SIGKILL'), KILL_MS)
    const messages: { op: string; line?: string }[] = []
    const waiters: (() => void)[] = []
    child.on('message', (message: { op: string; line?: string }) => {
      messages.push(message)
      for (const waiter of [...waiters]) {
        waiter()
      }
    })
    const until = (check: () => boolean) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('the child gave no message in time'))
        }, STEP_MS)
        const test = () => {
          if (check()) {
            clearTimeout(timer)
            waiters.splice(waiters.indexOf(test), 1)
            resolve()
          }
        }
        child.once('exit', () => {
          clearTimeout(timer)
          reject(new Error('the child ended'))
        })
        waiters.push(test)
        test()
      })
    try {
      await until(() => messages.some((message) => message.op === 'ready'))
      child.send({ op: 'send', files: { 'scripts/Color.ts': PART } })
      await until(() => messages.some((message) => message.op === 'hold'))
      const file = path.join(root, 'scripts', 'Color.ts')
      fs.rmSync(file)
      execFileSync('mkfifo', [file])
      child.send({ op: 'resume' })
      await until(() => messages.some((message) => message.op === 'line' && message.line?.includes('Color.ts')))
      child.send({ op: 'ping' })
      await until(() => messages.some((message) => message.op === 'pong'))
      expect(fs.lstatSync(file).isFIFO()).toBe(true)
      expect(
        messages
          .filter((message) => message.op === 'line' && message.line?.includes('Color.ts'))
          .map((message) => message.line?.replace(root, '<root>')),
      ).toEqual(['wishem: <root>/scripts/Color.ts is not kept in the state: it is not a regular file'])
      child.send({ op: 'close' })
      await until(() => messages.some((message) => message.op === 'closed'))
      expect(fs.readdirSync(path.join(root, 'scripts')).filter((name) => /\.(tmp|wishem-old)$/.test(name))).toEqual([])
    } finally {
      clearTimeout(killer)
    }
  }, 40_000)
})
