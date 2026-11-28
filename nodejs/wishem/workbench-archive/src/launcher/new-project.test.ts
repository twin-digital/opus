import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { modelFolder } from '@thrashplay/wishem-workbench'
import { afterEach, describe, expect, it, vi } from 'vitest'

const fault = vi.hoisted(() => ({ on: false }))

vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...original,
    writeFile: (async (...args: Parameters<typeof original.writeFile>) => {
      if (fault.on && typeof args[0] === 'string' && args[0].endsWith('behaviors.mjs')) {
        throw new Error('injected fault')
      }
      return original.writeFile(...args)
    }) as typeof original.writeFile,
  }
})

const { newProject } = await import('./new-project.js')
const { ProjectError } = await import('./project-paths.js')

const folders: string[] = []

afterEach(async () => {
  fault.on = false
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-new-unit-'))
  folders.push(folder)
  return folder
}

const tree = async (root: string, base = ''): Promise<string[]> => {
  const out: string[] = []
  for (const entry of await readdir(join(root, base), { withFileTypes: true })) {
    const path = join(base, entry.name)
    out.push(entry.isDirectory() ? `${path}/` : path)
    if (entry.isDirectory()) {
      out.push(...(await tree(root, path)))
    }
  }
  return out.sort()
}

describe('newProject', () => {
  it('quotes a path with a space in the cd lines of README.txt', async () => {
    const target = join(await temp(), 'empty game')
    await newProject(target)
    const text = await readFile(join(target, 'README.txt'), 'utf8')
    expect(text).toContain(`  cd '${target}'\n`)
    expect(text).not.toContain(`  cd ${target}\n`)
  })

  it('writes the layout with the exact files', async () => {
    const target = join(await temp(), 'my-game')
    const paths = await newProject(target)
    expect(paths.root).toBe(target)
    expect(paths.productCode).toBe(join(target, 'product', 'behaviors.mjs'))
    const own = (await tree(target)).filter(
      (path) => !path.startsWith('workbench/model/') || path === 'workbench/model/',
    )
    expect(own).toEqual(
      [
        '.gitignore',
        'README.txt',
        'product/',
        'product/behaviors.mjs',
        'product/model/',
        'product/model/definitions/',
        'product/model/state.json',
        'product/views/',
        'product/views/react/',
        'workbench/',
        'workbench/model/',
      ].sort(),
    )
    expect(await readFile(join(target, 'product', 'model', 'state.json'), 'utf8')).toBe('{ "entities": [] }\n')
    expect(await readFile(join(target, 'product', 'behaviors.mjs'), 'utf8')).toBe('export const behaviors = []\n')
    expect(await readFile(join(target, '.gitignore'), 'utf8')).toBe('.wishem/\nbuild/\n')
    expect(await readdir(join(target, 'product', 'model', 'definitions'))).toEqual([])
    expect(await readdir(join(target, 'product', 'views', 'react'))).toEqual([])
  })

  it('writes a README.txt with the commands and the paths of the project', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    expect(await readFile(join(target, 'README.txt'), 'utf8')).toBe(
      [
        'This is a Wishem project.',
        '',
        'Start the workbench:',
        `  cd ${target}`,
        '  wishem workbench',
        '',
        'Build the product:',
        `  cd ${target}`,
        '  wishem build --product product/model --product-code ./product/behaviors.mjs --product-views product/views/react --name my-game --out build/my-game',
        '',
      ].join('\n'),
    )
  })

  it('copies the model folder of the workbench', async () => {
    const target = join(await temp(), 'my-game')
    await newProject(target)
    const copy = join(target, 'workbench', 'model')
    expect(await tree(copy)).toEqual(await tree(modelFolder))
    expect(await readFile(join(copy, 'state.json'), 'utf8')).toBe(
      await readFile(join(modelFolder, 'state.json'), 'utf8'),
    )
  })

  it('refuses a folder that is not empty and changes nothing', async () => {
    const target = await temp()
    await writeFile(join(target, 'mine.txt'), 'keep')
    await mkdir(join(target, 'sub'))
    const error = await newProject(target).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ProjectError)
    expect((error as InstanceType<typeof ProjectError>).reason).toBe('exists')
    expect((error as Error).message).toBe(`${target} exists and is not empty`)
    expect(await tree(target)).toEqual(['mine.txt', 'sub/'])
    expect(await readFile(join(target, 'mine.txt'), 'utf8')).toBe('keep')
    expect((await readdir(join(target, '..'))).filter((name) => name.includes('.new-'))).toEqual([])
  })

  it('replaces an empty folder', async () => {
    const target = await temp()
    const paths = await newProject(target)
    expect(paths.root).toBe(target)
    expect(existsSync(join(target, 'product', 'behaviors.mjs'))).toBe(true)
  })

  it('leaves no folder after a write that fails in the middle', async () => {
    const parent = await temp()
    const target = join(parent, 'my-game')
    fault.on = true
    await expect(newProject(target)).rejects.toThrow('injected fault')
    expect(existsSync(target)).toBe(false)
    expect(await readdir(parent)).toEqual([])
  })
})
