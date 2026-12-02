import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { hasHardLinks } from './replace-file.js'
import { repairCodeFolders } from './repair-code-folders.js'

const posix = process.platform !== 'win32'
const here = path.dirname(fileURLToPath(import.meta.url))
const CHILD = path.join(here, 'fixtures', 'replace-child.mjs')
const S = 'text before the write'
const N = 'text of the write'
const H = 'text of a hand edit'
const T3 = 'third text of a person'

const errno = (code: string) => Object.assign(new Error(`${code}: mocked`), { code })
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('hasHardLinks', () => {
  let folder: string

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hard-links-'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  it('gives true and leaves no file', async () => {
    expect(await hasHardLinks(folder)).toBe(true)
    expect(fs.readdirSync(folder)).toEqual([])
  })

  it.each(['EPERM', 'ENOTSUP', 'EXDEV', 'ENOSYS', 'EMLINK', 'EACCES', 'EIO'])(
    'gives false for %s of the link, and leaves no file',
    async (code) => {
      vi.spyOn(fs, 'linkSync').mockImplementation(() => {
        throw errno(code)
      })
      expect(await hasHardLinks(folder)).toBe(false)
      expect(fs.readdirSync(folder)).toEqual([])
    },
  )

  it('gives undefined when the file cannot be made, and when the folder does not exist', async () => {
    const open = vi.spyOn(fs, 'openSync').mockImplementation(() => {
      throw errno('EACCES')
    })
    expect(await hasHardLinks(folder)).toBeUndefined()
    open.mockRestore()
    expect(await hasHardLinks(path.join(folder, 'missing'))).toBeUndefined()
    expect(fs.readdirSync(folder)).toEqual([])
  })

  it('makes a file with the name of a temporary file of the folder', async () => {
    const open = vi.spyOn(fs, 'openSync')
    await hasHardLinks(folder)
    expect(path.basename(String(open.mock.calls[0]?.[0]))).toMatch(/^\.wishem\.[0-9a-f]{8}\.tmp$/)
  })
})

describe('repairCodeFolders', () => {
  let root: string
  let model: string
  let scripts: string
  let views: string
  let lines: string[]

  const log = (line: string) => lines.push(line)
  const read = (file: string) => fs.readFileSync(file, 'utf8')
  const color = () => path.join(scripts, 'Color.ts')
  const movedName = (name: string, hex: string) => path.join(scripts, `.${name}.${hex}.wishem-old`)
  const repair = (readOnly: ('scripts' | 'views')[] = []) =>
    repairCodeFolders({ folders: { scripts, views, readOnly }, modelFolder: model, log })
  const replacedFiles = (): { name: string; folder: string; text: string }[] => {
    const parent = path.join(model, '.wishem', 'replaced')
    if (!fs.existsSync(parent)) {
      return []
    }
    return fs.readdirSync(parent).flatMap((folder) => {
      const roleFolder = path.join(parent, folder, 'scripts')
      return fs.existsSync(roleFolder) ?
          fs.readdirSync(roleFolder).map((name) => ({ name, folder, text: read(path.join(roleFolder, name)) }))
        : []
    })
  }
  const snapshot = () =>
    fs
      .readdirSync(root, { recursive: true })
      .map(String)
      .sort()
      .map((entry) => {
        const info = fs.lstatSync(path.join(root, entry))
        return `${entry}:${String(info.ino)}:${info.isFile() ? read(path.join(root, entry)) : ''}`
      })

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-'))
    model = path.join(root, 'model')
    scripts = path.join(model, 'scripts')
    views = path.join(model, 'views')
    fs.mkdirSync(scripts, { recursive: true })
    fs.mkdirSync(views)
    lines = []
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('puts back a moved file when the path has no file, with one line', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    const inode = fs.lstatSync(movedName('Color.ts', '1a2b3c4d')).ino
    await repair()
    expect(read(color())).toBe(S)
    expect(fs.lstatSync(color()).ino).toBe(inode)
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
    expect(lines).toEqual([`wishem: ${color()} was put back: a write of it did not end`])
    expect(fs.existsSync(path.join(model, '.wishem'))).toBe(false)
  })

  it('moves the moved file to a replaced folder when the path has a different file', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    fs.writeFileSync(color(), T3)
    await repair()
    expect(read(color())).toBe(T3)
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
    const files = replacedFiles()
    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({ name: 'Color.ts', text: S })
    const place = path.join(model, '.wishem', 'replaced', files[0]?.folder ?? '', 'scripts', 'Color.ts')
    expect(lines).toEqual([
      `wishem: ${color()} has a newer file, so the file of a write that did not end is in ${place}`,
    ])
  })

  it('removes only the second name of a file that is linked back, with no line and no folder', async () => {
    fs.writeFileSync(color(), S)
    fs.linkSync(color(), movedName('Color.ts', '1a2b3c4d'))
    await repair()
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
    expect(read(color())).toBe(S)
    expect(lines).toEqual([])
    expect(fs.existsSync(path.join(model, '.wishem'))).toBe(false)
  })

  it('puts back the newest of three moved files and keeps the others in two replaced folders', async () => {
    fs.writeFileSync(movedName('Color.ts', '00000001'), 'first')
    await sleep(20)
    fs.writeFileSync(movedName('Color.ts', '00000002'), 'second')
    await sleep(20)
    fs.writeFileSync(movedName('Color.ts', '00000003'), 'third')
    await repair()
    expect(read(color())).toBe('third')
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
    const files = replacedFiles()
    expect(files.map((file) => file.text).sort()).toEqual(['first', 'second'])
    expect(new Set(files.map((file) => file.folder)).size).toBe(2)
    expect(lines).toHaveLength(3)
  })

  it('makes a new replaced folder and leaves the folder of an earlier repair as it is', async () => {
    const earlier = path.join(model, '.wishem', 'replaced', '2000-01-01T00-00-00-000Z-abcd', 'scripts')
    fs.mkdirSync(earlier, { recursive: true })
    fs.writeFileSync(path.join(earlier, 'Color.ts'), 'kept by the first repair')
    fs.writeFileSync(color(), T3)
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    await repair()
    expect(read(path.join(earlier, 'Color.ts'))).toBe('kept by the first repair')
    const files = replacedFiles()
    expect(files).toHaveLength(2)
    expect(files.find((file) => file.text === S)?.folder).not.toBe('2000-01-01T00-00-00-000Z-abcd')
  })

  it('copies the file in the same call when the move gives EXDEV', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    fs.writeFileSync(color(), T3)
    const original = fs.renameSync.bind(fs)
    vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (String(to).includes('replaced')) {
        throw errno('EXDEV')
      }
      original(from, to)
    })
    await repair()
    expect(replacedFiles().map((file) => file.text)).toEqual([S])
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
    expect(lines).toHaveLength(1)
  })

  it('does not touch a folder that is only read, with no line', async () => {
    fs.writeFileSync(path.join(views, '.AppBar.tsx.1a2b3c4d.wishem-old'), S)
    fs.writeFileSync(path.join(views, '.AppBar.tsx.1a2b3c4d.tmp'), S)
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    await repair(['views'])
    expect(fs.readdirSync(views).sort()).toEqual(['.AppBar.tsx.1a2b3c4d.tmp', '.AppBar.tsx.1a2b3c4d.wishem-old'])
    expect(lines).toEqual([`wishem: ${color()} was put back: a write of it did not end`])
  })

  it('gives no line for a folder that does not exist and for a role with no folder', async () => {
    await expect(
      repairCodeFolders({
        folders: { scripts: path.join(root, 'missing'), views: undefined },
        modelFolder: model,
        log,
      }),
    ).resolves.toBeUndefined()
    expect(lines).toEqual([])
  })

  it('leaves a name that is no code file name', async () => {
    fs.writeFileSync(path.join(scripts, '.notes.md.1a2b3c4d.wishem-old'), S)
    fs.writeFileSync(path.join(scripts, '.Color.TS.1a2b3c4d.wishem-old'), S)
    fs.writeFileSync(path.join(scripts, '.Color.ts.1a2b3c.wishem-old'), S)
    await repair()
    expect(fs.readdirSync(scripts)).toHaveLength(3)
    expect(lines).toEqual([])
  })

  it.skipIf(!posix)('puts back a moved link as a link', async () => {
    fs.writeFileSync(path.join(root, 'outside.txt'), 'outside')
    fs.symlinkSync(path.join(root, 'outside.txt'), movedName('Color.ts', '1a2b3c4d'))
    await repair()
    expect(fs.lstatSync(color()).isSymbolicLink()).toBe(true)
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
  })

  it('unlinks a temporary file that is the same file as its path and keeps one that is not', async () => {
    fs.writeFileSync(color(), S)
    fs.linkSync(color(), path.join(scripts, '.Color.ts.1a2b3c4d.tmp'))
    fs.writeFileSync(path.join(scripts, '.Color.ts.5e6f7a8b.tmp'), S)
    fs.writeFileSync(path.join(scripts, '.New.ts.1a2b3c4d.tmp'), S)
    await repair()
    expect(fs.readdirSync(scripts).sort()).toEqual(['.Color.ts.5e6f7a8b.tmp', '.New.ts.1a2b3c4d.tmp', 'Color.ts'])
    expect(lines).toEqual([])
  })

  it('keeps a moved file whose inode number equals the one of the path only as a number', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    fs.writeFileSync(color(), T3)
    const original = fs.lstatSync
    vi.spyOn(fs, 'lstatSync').mockImplementation((file: fs.PathLike, ...rest: unknown[]) => {
      const result = (original as (...args: unknown[]) => unknown)(file, ...rest) as fs.BigIntStats | undefined
      const options = rest[0] as { bigint?: boolean } | undefined
      if (result !== undefined && options?.bigint === true) {
        if (String(file) === movedName('Color.ts', '1a2b3c4d')) {
          result.ino = 2n ** 63n + 1n
        }
        if (String(file) === color()) {
          result.ino = 2n ** 63n + 2n
        }
      }
      return result
    })
    await repair()
    expect(replacedFiles().map((file) => file.text)).toEqual([S])
    expect(read(color())).toBe(T3)
  })

  it('leaves the moved file and gives one line when the replaced folder cannot be made', async () => {
    fs.writeFileSync(path.join(model, '.wishem'), 'a file')
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    fs.writeFileSync(color(), T3)
    await repair()
    expect(read(movedName('Color.ts', '1a2b3c4d'))).toBe(S)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain(`wishem: cannot put back ${color()}:`)
    expect(lines[0]).toContain(`The file is ${movedName('Color.ts', '1a2b3c4d')}`)
  })

  it('gives one line and does not throw when each way of the put back fails', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    for (const name of ['linkSync', 'renameSync'] as const) {
      vi.spyOn(fs, name).mockImplementation(() => {
        throw errno('EACCES')
      })
    }
    await repair()
    expect(read(movedName('Color.ts', '1a2b3c4d'))).toBe(S)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain(`wishem: cannot put back ${color()}:`)
  })

  it('gives one line and does not throw for an error that is not a failed way', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    const original = fs.lstatSync
    vi.spyOn(fs, 'lstatSync').mockImplementation(((file: fs.PathLike, ...rest: unknown[]) => {
      if (String(file) === color() && (rest[0] as { bigint?: boolean } | undefined)?.bigint === true) {
        throw errno('EACCES')
      }
      return (original as (...args: unknown[]) => unknown)(file, ...rest)
    }) as typeof fs.lstatSync)
    await repair()
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('wishem: cannot put back')
  })

  it.skipIf(!posix)('puts back with a rename when the folder has no hard links', async () => {
    fs.writeFileSync(movedName('Color.ts', '1a2b3c4d'), S)
    vi.spyOn(fs, 'linkSync').mockImplementation(() => {
      throw errno('EPERM')
    })
    await repair()
    expect(read(color())).toBe(S)
    expect(fs.readdirSync(scripts)).toEqual(['Color.ts'])
    expect(lines).toHaveLength(1)
  })

  it('makes no file in a folder with no moved file', async () => {
    fs.writeFileSync(color(), S)
    const before = snapshot()
    await repair()
    expect(snapshot()).toEqual(before)
    expect(lines).toEqual([])
  })

  it('changes nothing and gives no line in a second call', async () => {
    fs.writeFileSync(movedName('Color.ts', '00000001'), 'first')
    await sleep(20)
    fs.writeFileSync(movedName('Color.ts', '00000002'), 'second')
    fs.writeFileSync(movedName('Other.ts', '00000003'), 'other')
    fs.writeFileSync(path.join(scripts, 'Other.ts'), 'other')
    await repair()
    const before = snapshot()
    lines.length = 0
    await repair()
    expect(snapshot()).toEqual(before)
    expect(lines).toEqual([])
  })
})

describe('repair after a kill', () => {
  let root: string
  let model: string
  let scripts: string
  const children = new Set<ChildProcess>()

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-kill-'))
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

  type Op = 'write' | 'removal' | 'edit'
  interface Scenario {
    op: Op
    killAt: string
    save: boolean
  }

  const STEPS: Record<Op, string[]> = {
    write: ['start', 'moved', 'compared', 'placed', 'done', 'kept'],
    removal: ['start', 'moved', 'compared', 'placed', 'done', 'kept'],
    edit: ['start', 'moved', 'compared', 'back-linked'],
  }
  const scenarios: Scenario[] = (Object.keys(STEPS) as Op[]).flatMap((op) =>
    STEPS[op].flatMap((killAt) => [false, true].map((save) => ({ op, killAt, save }))),
  )

  const folderOf = (scenario: Scenario) => path.join(root, `${scenario.op}-${scenario.killAt}-${String(scenario.save)}`)

  /**
   * Runs the child of a scenario, which kills itself at its step. Gives the signal.
   */
  const runChild = (scenario: Scenario) =>
    new Promise<string | null>((resolve, reject) => {
      const folder = folderOf(scenario)
      const options = {
        target: path.join(folder, 'scripts', 'Color.ts'),
        text: scenario.op === 'removal' ? null : N,
        expected: S,
        killAt: scenario.killAt,
        modelFolder: folder,
        role: 'scripts',
      }
      const child = spawn(process.execPath, [CHILD, JSON.stringify(options)], { stdio: ['ignore', 'ignore', 'pipe'] })
      children.add(child)
      let stderr = ''
      child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        reject(new Error(`the child of ${folder} did not end in 20 s`))
      }, 20_000)
      child.on('error', reject)
      child.on('exit', (_code, signal) => {
        clearTimeout(timer)
        children.delete(child)
        if (signal !== 'SIGKILL') {
          reject(new Error(`the child of ${folder} ended with ${String(signal)}: ${stderr}`))
        } else {
          resolve(signal)
        }
      })
    })

  const prepare = (scenario: Scenario) => {
    const folder = folderOf(scenario)
    fs.mkdirSync(path.join(folder, 'scripts'), { recursive: true })
    fs.writeFileSync(path.join(folder, 'scripts', 'Color.ts'), scenario.op === 'edit' ? H : S)
    return folder
  }

  /**
   * Runs the children, at most 10 at one time.
   */
  const runAll = async (list: Scenario[]) => {
    const queue = [...list]
    const worker = async () => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        await runChild(next)
      }
    }
    await Promise.all(Array.from({ length: 10 }, worker))
  }

  it('leaves the whole text, and no moved file, after a kill at each step, with and with no save', async () => {
    expect(scenarios.length).toBeLessThanOrEqual(40)
    for (const scenario of scenarios) {
      prepare(scenario)
    }
    await runAll(scenarios)
    const problems: string[] = []
    for (const scenario of scenarios) {
      const name = `${scenario.op} killed at ${scenario.killAt}${scenario.save ? ' with a save' : ''}`
      const folder = folderOf(scenario)
      const target = path.join(folder, 'scripts', 'Color.ts')
      const movedText = scenario.op === 'edit' ? H : S
      const lines: string[] = []
      if (scenario.save) {
        fs.writeFileSync(target, T3)
      }
      const repairOnce = () =>
        repairCodeFolders({
          folders: { scripts: path.join(folder, 'scripts') },
          modelFolder: folder,
          log: (l) => lines.push(l),
        })
      await repairOnce()
      const files = fs.readdirSync(path.join(folder, 'scripts'))
      const replaced = path.join(folder, '.wishem', 'replaced')
      const kept: string[] =
        fs.existsSync(replaced) ?
          fs.readdirSync(replaced).flatMap((entry) => {
            const roleFolder = path.join(replaced, entry, 'scripts')
            return fs.readdirSync(roleFolder).map((file) => fs.readFileSync(path.join(roleFolder, file), 'utf8'))
          })
        : []
      const pathText = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : 'absent'
      const fail = (why: string) => problems.push(`${name}: ${why}`)
      if (files.some((file) => file.endsWith('.wishem-old'))) {
        fail('a moved file stays')
      }
      if (scenario.save) {
        if (pathText !== T3) {
          fail(`path has ${pathText}`)
        }
        const must = !['start', 'kept'].includes(scenario.killAt)
        if (must && !kept.includes(movedText) && !(scenario.killAt === 'back-linked' && pathText === T3)) {
          fail('the moved text is in no replaced folder')
        }
      } else {
        let want: string
        if (scenario.op === 'write') {
          want = ['placed', 'done', 'kept'].includes(scenario.killAt) ? N : S
        } else if (scenario.op === 'removal') {
          want = scenario.killAt === 'kept' ? 'absent' : S
        } else {
          want = H
        }
        if (pathText !== want) {
          fail(`path has ${pathText}, not ${want}`)
        }
        if (scenario.op !== 'edit' && !(pathText === S || kept.includes(S))) {
          fail('the text before the write is lost')
        }
      }
      if (lines.length > 1) {
        fail(`${String(lines.length)} lines`)
      }
      const before = fs.readdirSync(path.join(folder, 'scripts')).sort()
      lines.length = 0
      await repairOnce()
      if (lines.length > 0 || before.join() !== fs.readdirSync(path.join(folder, 'scripts')).sort().join()) {
        fail('a second repair changes something')
      }
    }
    expect(problems).toEqual([])
  }, 110_000)

  it('puts a moved file back with one line after a kill of a removal', async () => {
    const scenario: Scenario = { op: 'removal', killAt: 'moved', save: false }
    const folder = prepare(scenario)
    await runChild(scenario)
    const lines: string[] = []
    await repairCodeFolders({
      folders: { scripts: path.join(folder, 'scripts') },
      modelFolder: folder,
      log: (l) => lines.push(l),
    })
    expect(fs.readFileSync(path.join(folder, 'scripts', 'Color.ts'), 'utf8')).toBe(S)
    expect(lines).toHaveLength(1)
  }, 110_000)
})
