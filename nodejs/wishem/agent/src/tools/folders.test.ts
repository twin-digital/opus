import { execFileSync } from 'node:child_process'
import { closeSync, openSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { wishemPath } from '../test-support.js'
import { FileLimitError, FolderError, codeFileExists, isCodeName, readCodeFile, readTargetFolders } from './folders.js'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, readFile: vi.fn(actual.readFile) }
})

const CT = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const FLD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wishem-folders-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('isCodeName', () => {
  it('accepts a name of letters and digits that starts with a letter', () => {
    expect(isCodeName('Color')).toBe(true)
    expect(isCodeName('AppBar2')).toBe(true)
  })

  it.each(['../secret', 'color.ts', '', '2Color', 'a/b', 'a b', 'Color.script.gen'])('rejects %j', (name) => {
    expect(isCodeName(name)).toBe(false)
  })
})

describe('readCodeFile', () => {
  it('gives the text of a file of the folder', async () => {
    await writeFile(join(root, 'Color.ts'), 'export default {}\n')
    expect(await readCodeFile(root, 'Color.ts')).toBe('export default {}\n')
  })

  it('gives undefined for a file that does not exist', async () => {
    expect(await readCodeFile(root, 'Missing.ts')).toBeUndefined()
  })

  it('throws for a symbolic link to a file out of the folder', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'wishem-outside-'))
    try {
      await writeFile(join(outside, 'secret.ts'), 'secret')
      await symlink(join(outside, 'secret.ts'), join(root, 'Color.ts'))
      await expect(readCodeFile(root, 'Color.ts')).rejects.toThrow(FolderError)
      await expect(readCodeFile(root, 'Color.ts')).rejects.toThrow('Color.ts')
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })
})

describe('readCodeFile with a limit', () => {
  it('reads a regular file at the limit', async () => {
    await writeFile(join(root, 'a.ts'), 'x'.repeat(100))
    expect(await readCodeFile(root, 'a.ts', 100)).toBe('x'.repeat(100))
  })

  it('throws a FileLimitError for a file one byte above the limit, with no read', async () => {
    await writeFile(join(root, 'a.ts'), 'x'.repeat(101))
    vi.mocked(readFile).mockClear()
    const error = await readCodeFile(root, 'a.ts', 100).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(FileLimitError)
    expect(error).toBeInstanceOf(FolderError)
    expect((error as Error).message).toBe('The file a.ts has more than 100 bytes.')
    expect(readFile).not.toHaveBeenCalled()
  })

  it('throws a FolderError for a folder, with no read', async () => {
    await mkdir(join(root, 'sub'))
    vi.mocked(readFile).mockClear()
    await expect(readCodeFile(root, 'sub', 100)).rejects.toThrow('The file sub is not a regular file.')
    expect(readFile).not.toHaveBeenCalled()
  })

  it.skipIf(process.platform !== 'linux')('throws a FolderError for a FIFO and does not wait', async () => {
    const fifo = join(root, 'pipe.ts')
    execFileSync('mkfifo', [fifo])
    let timer: NodeJS.Timeout | undefined
    try {
      const outcome = await Promise.race([
        readCodeFile(root, 'pipe.ts', 100).then(
          () => 'read',
          (error: unknown) => (error instanceof FolderError ? 'refused' : 'other'),
        ),
        new Promise<string>((resolve) => {
          timer = setTimeout(() => {
            resolve('waited')
          }, 3000)
        }),
      ])
      expect(outcome).toBe('refused')
    } finally {
      clearTimeout(timer)
      closeSync(openSync(fifo, 'r+'))
    }
  })

  it('keeps the old behavior with no limit', async () => {
    await writeFile(join(root, 'a.ts'), 'x'.repeat(1000))
    expect(await readCodeFile(root, 'a.ts')).toHaveLength(1000)
  })
})

describe('codeFileExists', () => {
  it('is true for a regular file and false for a file that does not exist or a folder', async () => {
    await writeFile(join(root, 'a.png'), 'x')
    await mkdir(join(root, 'sub'))
    expect(await codeFileExists(root, 'a.png')).toBe(true)
    expect(await codeFileExists(root, 'b.png')).toBe(false)
    expect(await codeFileExists(root, 'sub')).toBe(false)
  })

  it('throws for a link out of the folder', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'wishem-outside-'))
    try {
      await writeFile(join(outside, 'a.png'), 'x')
      await symlink(join(outside, 'a.png'), join(root, 'a.png'))
      await expect(codeFileExists(root, 'a.png')).rejects.toThrow(FolderError)
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })
})

describe('readTargetFolders', () => {
  it('gives empty lists for a target with no folders', async () => {
    expect(await readTargetFolders(undefined)).toEqual({ scripts: [], views: [], warnings: [] })
  })

  it('reads the scripts of a folder and ignores the file of the generator', async () => {
    await writeFile(join(root, 'Color.script.json'), JSON.stringify({ componentType: CT, props: { color: FLD } }))
    await writeFile(join(root, 'Color.script.gen.ts'), 'export {}')
    await writeFile(join(root, 'Color.ts'), 'export {}')
    const result = await readTargetFolders({ scripts: root })
    expect(result.scripts).toEqual([{ name: 'Color', componentType: CT, props: { color: FLD } }])
    expect(result.warnings).toEqual([])
  })

  it('reads the scripts of the sample product', async () => {
    const result = await readTargetFolders({ scripts: wishemPath('sample-product/scripts') })
    expect(result.scripts.map((script) => script.name)).toEqual(['Color', 'Count'])
  })

  it('reads the views of a folder with a kind', async () => {
    await writeFile(
      join(root, 'ClearColor.view.json'),
      JSON.stringify({ kind: 'react', componentType: CT, props: { color: FLD } }),
    )
    const result = await readTargetFolders({ views: root })
    expect(result.views).toEqual([{ name: 'ClearColor', kind: 'react', componentType: CT, props: { color: FLD } }])
  })

  it('reads the views of the sample product', async () => {
    const result = await readTargetFolders({ views: wishemPath('sample-product/views/react') })
    expect(result.views.map((view) => view.name)).toEqual(['ClearColor', 'Count', 'Sprite'])
  })

  it('gives a warning that names the file of a sidecar that does not parse', async () => {
    await writeFile(join(root, 'Bad.script.json'), JSON.stringify({ props: {} }))
    await writeFile(join(root, 'Broken.script.json'), '{ not json')
    const result = await readTargetFolders({ scripts: root })
    expect(result.scripts).toEqual([])
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings[0]).toContain('Bad.script.json')
    expect(result.warnings[1]).toContain('Broken.script.json')
  })

  it('gives a warning for a view sidecar with no kind', async () => {
    await writeFile(join(root, 'Old.view.json'), JSON.stringify({ componentType: CT, props: {} }))
    const result = await readTargetFolders({ views: root })
    expect(result.views).toEqual([])
    expect(result.warnings[0]).toContain('Old.view.json')
  })

  it('throws for a sidecar that is a symbolic link out of the folder', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'wishem-outside-'))
    try {
      await writeFile(join(outside, 'x.json'), JSON.stringify({ componentType: CT, props: {} }))
      await symlink(join(outside, 'x.json'), join(root, 'Color.script.json'))
      await expect(readTargetFolders({ scripts: root })).rejects.toThrow(FolderError)
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })

  it('throws for a folder that does not exist', async () => {
    await mkdir(join(root, 'a'))
    await expect(readTargetFolders({ scripts: join(root, 'missing') })).rejects.toThrow(FolderError)
  })
})
