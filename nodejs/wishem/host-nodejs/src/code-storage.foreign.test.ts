import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { hubInputs } from '@thrashplay/wishem-hub'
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
const SMALL = 'export const small = 1\n'
const MORE = 'export const more = 2\n'
const BIG = 256 * 1024
const isRoot = process.getuid?.() === 0

describe('a rewind does not remove a file that was not state', () => {
  const { state, start, settle, afterJob } = useControlled()
  const file = (name: string, folder = state.rig.scripts) => path.join(folder, name)
  const keptLine = (name: string) => `wishem: ${file(name)} is not removed: it was not state at that position`
  const keptLines = () => state.rig.lines.filter((line) => line.includes('is not removed'))

  // Runs before the hook of `useControlled`, so the rig is open.
  afterEach(() => {
    for (const folder of [state.rig.scripts, state.rig.views]) {
      if (fs.existsSync(folder) && fs.lstatSync(folder).isDirectory()) {
        expect(fs.readdirSync(folder).filter((name) => /^\..*\.(tmp|wishem-old)$/.test(name))).toEqual([])
      }
    }
    hooks.readdir = undefined
  })

  /**
   * `F.ts` is not state at the start. The test makes it a small file, rewinds to the first position, and then rewinds
   * forward and edits it.
   */
  const run = async (
    options: Parameters<typeof start>[0],
    make: () => void,
    check: (rig: typeof state.rig) => void = () => undefined,
  ) => {
    await start(options)
    const rig = state.rig
    expect(rig.part()['scripts/F.ts']).toBeUndefined()
    check(rig)
    make()
    await settle(rig.scripts, 'F.ts', () => rig.part()['scripts/F.ts'] === SMALL)
    const end = rig.hub.record().length
    await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
    await rig.until(() => !('scripts/F.ts' in rig.part()) && keptLines().length > 0)
    await vi.advanceTimersByTimeAsync(100)
    expect(fs.readFileSync(file('F.ts'), 'utf8')).toBe(SMALL)
    expect(keptLines()).toEqual([keptLine('F.ts')])
    await afterJob(() => rig.person.submit(hubInputs.rewind(end)))
    await rig.until(() => rig.part()['scripts/F.ts'] === SMALL)
    expect(fs.readFileSync(file('F.ts'), 'utf8')).toBe(SMALL)
    fs.writeFileSync(file('F.ts'), MORE)
    await settle(rig.scripts, 'F.ts', () => rig.part()['scripts/F.ts'] === MORE)
    expect(keptLines()).toHaveLength(1)
  }

  const small = () => {
    fs.rmSync(file('F.ts'), { force: true, recursive: true })
    fs.writeFileSync(file('F.ts'), SMALL)
  }

  const reasons: [string, (scripts: string) => void][] = [
    [
      'a link',
      (scripts) => {
        fs.writeFileSync(path.join(scripts, '..', 'target.txt'), 'x')
        fs.symlinkSync(path.join(scripts, '..', 'target.txt'), path.join(scripts, 'F.ts'))
      },
    ],
    [
      'a folder',
      (scripts) => {
        fs.mkdirSync(path.join(scripts, 'F.ts'))
      },
    ],
    [
      'a FIFO',
      (scripts) => {
        execFileSync('mkfifo', [path.join(scripts, 'F.ts')])
      },
    ],
    [
      'a file of 262145 bytes',
      (scripts) => {
        fs.writeFileSync(path.join(scripts, 'F.ts'), 'a'.repeat(BIG + 1))
      },
    ],
    [
      'a file that is not UTF-8',
      (scripts) => {
        fs.writeFileSync(path.join(scripts, 'F.ts'), Buffer.from([0xff, 0xfe, 0x41]))
      },
    ],
    [
      'a file with U+0000',
      (scripts) => {
        fs.writeFileSync(path.join(scripts, 'F.ts'), 'a\u0000b')
      },
    ],
  ]
  for (const [name, prepare] of reasons) {
    it(`keeps ${name}`, async () => {
      await run(
        {
          scripts: { 'Other.ts': A },
          prepare: ({ scripts }) => {
            prepare(scripts)
          },
        },
        small,
      )
    })
  }

  it.skipIf(isRoot)('keeps a file with no read permission', async () => {
    await run(
      {
        scripts: { 'Other.ts': A },
        prepare: ({ scripts }) => {
          fs.writeFileSync(path.join(scripts, 'F.ts'), SMALL, { mode: 0o000 })
        },
      },
      () => {
        fs.chmodSync(file('F.ts'), 0o644)
      },
    )
  })

  it('keeps a file that a mock gives EACCES for', async () => {
    const real = fs.openSync.bind(fs)
    let deny = true
    vi.spyOn(fs, 'openSync').mockImplementation((target: fs.PathLike, ...rest: unknown[]) => {
      if (deny && String(target).endsWith('F.ts')) {
        throw Object.assign(new Error('EACCES: permission denied, open'), { code: 'EACCES' })
      }
      return (real as (...args: unknown[]) => number)(target, ...rest)
    })
    await run(
      {
        scripts: { 'Other.ts': A },
        prepare: ({ scripts }) => {
          fs.writeFileSync(path.join(scripts, 'F.ts'), SMALL)
        },
      },
      () => {
        deny = false
        fs.writeFileSync(file('F.ts'), SMALL)
      },
    )
  })

  it('keeps the file above the total', async () => {
    const big: Record<string, string> = {}
    for (let index = 0; index < 16; index += 1) {
      big[`B${String(index).padStart(2, '0')}.ts`] = 'b'.repeat(BIG)
    }
    await run(
      {
        scripts: big,
        prepare: ({ scripts }) => {
          fs.writeFileSync(path.join(scripts, 'F.ts'), SMALL)
        },
      },
      () => {
        fs.writeFileSync(file('B00.ts'), 'tiny\n')
      },
    )
  })

  it('keeps the 1001st file', async () => {
    const many: Record<string, string> = {}
    for (let index = 0; index < 1000; index += 1) {
      many[`A${String(index).padStart(4, '0')}.ts`] = A
    }
    await run(
      {
        scripts: many,
        prepare: ({ scripts }) => {
          fs.writeFileSync(path.join(scripts, 'F.ts'), SMALL)
        },
      },
      () => {
        fs.rmSync(file('A0000.ts'))
      },
      (rig) => {
        expect(Object.keys(rig.part())).toHaveLength(1000)
      },
    )
  })

  it('keeps a file that the hub refused', async () => {
    await start({
      scripts: { 'Other.ts': A },
      beforeSubmit: async (_input, hub) => {
        if (!('scripts/Fill00.ts' in (hub.read().code as object))) {
          await fillTotal(hub, 1000)
        }
      },
    })
    const rig = state.rig
    fs.writeFileSync(file('F.ts'), 'x'.repeat(2000))
    await settle(rig.scripts, 'F.ts')
    expect(rig.part()['scripts/F.ts']).toBeUndefined()
    expect(rig.lines[0]).toContain('the limit is')
    fs.writeFileSync(file('F.ts'), SMALL)
    await settle(rig.scripts, 'F.ts', () => rig.part()['scripts/F.ts'] === SMALL)
    await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
    await rig.until(() => !('scripts/F.ts' in rig.part()) && keptLines().length > 0)
    await vi.advanceTimersByTimeAsync(100)
    expect(fs.readFileSync(file('F.ts'), 'utf8')).toBe(SMALL)
    expect(keptLines()).toEqual([keptLine('F.ts')])
  })

  it('removes a file that the storage wrote, after a rewind to a position before the file was state', async () => {
    await start({
      scripts: { 'O.ts': A },
      prepare: ({ scripts }) => {
        fs.writeFileSync(path.join(scripts, 'F.ts'), 'x'.repeat(BIG + 1))
      },
    })
    const rig = state.rig
    fs.rmSync(file('F.ts'))
    fs.writeFileSync(file('F.ts'), SMALL)
    await settle(rig.scripts, 'F.ts', () => rig.part()['scripts/F.ts'] === SMALL)
    fs.rmSync(file('F.ts'))
    await settle(rig.scripts, 'F.ts', () => !('scripts/F.ts' in rig.part()))
    const without = rig.hub.record().length
    await afterJob(() => rig.send({ 'scripts/F.ts': MORE }))
    await rig.until(() => fs.existsSync(file('F.ts')) && fs.readFileSync(file('F.ts'), 'utf8') === MORE)
    await afterJob(() => rig.person.submit(hubInputs.rewind(without)))
    await rig.until(() => !fs.existsSync(file('F.ts')))
    await vi.advanceTimersByTimeAsync(100)
    expect(rig.part()['scripts/F.ts']).toBeUndefined()
    expect(keptLines()).toEqual([])
  })

  it('removes a file that the storage wrote in a role that could not be listed at the start', async () => {
    hooks.readdir = (folder) => {
      if (folder.endsWith('scripts')) {
        throw Object.assign(new Error('EACCES: cannot list'), { code: 'EACCES' })
      }
    }
    await start({ scripts: { 'A.ts': A } }, false)
    hooks.readdir = undefined
    const rig = state.rig
    rig.storage.watch()
    await rig.until(() => 'scripts/A.ts' in rig.part())
    const before = rig.hub.record().length
    await afterJob(() => rig.send({ 'scripts/N.ts': MORE }))
    await rig.until(() => fs.existsSync(file('N.ts')))
    await afterJob(() => rig.person.submit(hubInputs.rewind(before)))
    await rig.until(() => !fs.existsSync(file('N.ts')))
    await vi.advanceTimersByTimeAsync(100)
    expect(fs.readdirSync(rig.scripts)).toEqual(['A.ts'])
    expect(rig.part()['scripts/N.ts']).toBeUndefined()
    expect(keptLines()).toEqual([])
  })

  for (const code of ['EACCES', 'EMFILE']) {
    it(`keeps each file of a role that cannot be listed at the start (${code})`, async () => {
      hooks.readdir = (folder) => {
        if (folder.endsWith('scripts')) {
          throw Object.assign(new Error(`${code}: cannot list`), { code })
        }
      }
      await start({ scripts: { 'A.ts': A, 'B.ts': A } }, false)
      hooks.readdir = undefined
      const rig = state.rig
      rig.storage.watch()
      await rig.until(() => Object.keys(rig.part()).length === 2)
      await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
      await rig.until(() => keptLines().length === 2)
      await vi.advanceTimersByTimeAsync(100)
      expect(rig.part()).toEqual({})
      expect(fs.readdirSync(rig.scripts).sort()).toEqual(['A.ts', 'B.ts'])
      expect(keptLines().sort()).toEqual([keptLine('A.ts'), keptLine('B.ts')])
    })
  }

  it('prints no line of its own for a views folder that the start reported as unreadable', async () => {
    await start({ scripts: { 'S.ts': A }, missingViews: true }, false)
    const rig = state.rig
    vi.spyOn(fs, 'watch').mockImplementation((folder) => {
      throw Object.assign(new Error(`ENOENT: no such file or directory, watch '${String(folder)}'`), { code: 'ENOENT' })
    })
    rig.storage.watch()
    await vi.advanceTimersByTimeAsync(100)
    expect(rig.lines.filter((line) => line.includes(rig.views))).toEqual([])
  })

  it('removes the files of a views folder that did not exist at the start', async () => {
    await start({ scripts: { 'S.ts': A }, missingViews: true })
    const rig = state.rig
    fs.mkdirSync(rig.views)
    fs.writeFileSync(file('New.tsx', rig.views), A)
    await settle(rig.views, 'New.tsx', () => rig.part()['views/New.tsx'] === A)
    fs.writeFileSync(file('S.ts'), SMALL)
    await settle(rig.scripts, 'S.ts', () => rig.part()['scripts/S.ts'] === SMALL)
    await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
    await rig.until(() => !fs.existsSync(file('New.tsx', rig.views)))
    expect(fs.readFileSync(file('S.ts'), 'utf8')).toBe(A)
    expect(keptLines()).toEqual([])
  })

  it('removes a file of aside with the line removed when it is back, and not with the line of foreign', async () => {
    let armed = true
    await start({
      scripts: { 'A.ts': A },
      onCommitStep: (step, target) => {
        if (step === 'start' && armed) {
          armed = false
          fs.writeFileSync(target, 'hand\n')
        }
      },
    })
    const rig = state.rig
    const actual = fs.renameSync.bind(fs)
    const link = vi.spyOn(fs, 'linkSync').mockImplementation((from: fs.PathLike) => {
      throw Object.assign(new Error(String(from).endsWith('.wishem-old') ? 'EACCES' : 'EEXIST'), {
        code: String(from).endsWith('.wishem-old') ? 'EACCES' : 'EEXIST',
      })
    })
    const rename = vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
      if (String(from).endsWith('.wishem-old') && !String(to).endsWith('.wishem-old')) {
        throw Object.assign(new Error('EACCES: permission denied, rename'), { code: 'EACCES' })
      }
      actual(from, to)
    })
    await rig.send({ 'scripts/A.ts': null })
    await rig.until(() => rig.lines.some((line) => line.includes('cannot put back')))
    await rig.until(() => rig.syncs.length >= 3)
    expect(fs.existsSync(file('A.ts'))).toBe(false)
    link.mockRestore()
    rename.mockRestore()
    fs.writeFileSync(file('A.ts'), A)
    await settle(rig.scripts, 'A.ts', () => rig.lines.some((line) => line.startsWith('wishem: removed ')))
    expect(fs.existsSync(file('A.ts'))).toBe(false)
    expect(rig.lines.filter((line) => line.startsWith(`wishem: removed ${file('A.ts')}`))).toHaveLength(1)
    expect(keptLines()).toEqual([])
    expect(rig.replaced().sort()).toEqual([`scripts/A.ts=${A}`, 'scripts/A.ts=hand\n'].sort())
  })
})
