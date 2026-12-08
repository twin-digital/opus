import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { foreignLockfiles, upgradeProject, WORKSPACE_FILES, writeWorkspace } from './workspace.js'

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-workspace-unit-'))
  folders.push(folder)
  return folder
}

/**
 * A project of an earlier version: the two folders, and no workspace file.
 */
const earlierProject = async (gitignore?: string) => {
  const root = await temp()
  await mkdir(join(root, 'workbench', 'model'), { recursive: true })
  await mkdir(join(root, 'product', 'model'), { recursive: true })
  if (gitignore !== undefined) {
    await writeFile(join(root, '.gitignore'), gitignore)
  }
  return root
}

const read = (root: string, path: string) => readFile(join(root, path), 'utf8')

describe('WORKSPACE_FILES', () => {
  it('has the exact text of the workspace file', () => {
    expect(WORKSPACE_FILES['pnpm-workspace.yaml']).toBe(
      'packages:\n  - workbench\n  - product\nallowBuilds: {}\nstrictDepBuilds: false\nhoistWorkspacePackages: false\n',
    )
  })

  it('does not link the workspace packages into the virtual store', () => {
    expect(WORKSPACE_FILES['pnpm-workspace.yaml']).toMatch(/^hoistWorkspacePackages: false$/m)
  })

  it('has the exact text of the two package files', () => {
    expect(WORKSPACE_FILES['product/package.json']).toBe(
      '{ "name": "product", "private": true, "type": "module", "dependencies": {}, "devDependencies": {} }\n',
    )
    expect(WORKSPACE_FILES['workbench/package.json']).toBe(
      '{ "name": "workbench", "private": true, "type": "module", "dependencies": {}, "devDependencies": {} }\n',
    )
  })

  it('has no packageManager field', () => {
    for (const text of Object.values(WORKSPACE_FILES)) {
      expect(text).not.toContain('packageManager')
    }
  })
})

describe('writeWorkspace', () => {
  it('writes the three files and no package.json at the root', async () => {
    const root = await temp()
    await writeWorkspace(root)
    for (const [path, text] of Object.entries(WORKSPACE_FILES)) {
      expect(await read(root, path)).toBe(text)
    }
    expect(existsSync(join(root, 'package.json'))).toBe(false)
  })

  it('replaces no file', async () => {
    const root = await temp()
    await mkdir(join(root, 'product'))
    await writeFile(join(root, 'product', 'package.json'), '{"name":"mine"}\n')
    await writeFile(join(root, 'pnpm-workspace.yaml'), 'packages: []\n')
    await writeWorkspace(root)
    expect(await read(root, 'product/package.json')).toBe('{"name":"mine"}\n')
    expect(await read(root, 'pnpm-workspace.yaml')).toBe('packages: []\n')
    expect(await read(root, 'workbench/package.json')).toBe(WORKSPACE_FILES['workbench/package.json'])
  })
})

describe('upgradeProject', () => {
  it('writes the three files and the gitignore line, and lists the paths in order', async () => {
    const root = await earlierProject('.wishem/\nbuild/\n')
    expect(await upgradeProject(root)).toEqual([
      'pnpm-workspace.yaml',
      'workbench/package.json',
      'product/package.json',
      '.gitignore',
    ])
    expect(await read(root, 'pnpm-workspace.yaml')).toBe(WORKSPACE_FILES['pnpm-workspace.yaml'])
    expect(await read(root, 'workbench/package.json')).toBe(WORKSPACE_FILES['workbench/package.json'])
    expect(await read(root, 'product/package.json')).toBe(WORKSPACE_FILES['product/package.json'])
    expect(await read(root, '.gitignore')).toBe('.wishem/\nbuild/\nnode_modules/\n')
  })

  it('changes no file of a project that has a workspace file', async () => {
    const root = await earlierProject('build/\n')
    await writeFile(join(root, 'pnpm-workspace.yaml'), 'packages: []\n')
    expect(await upgradeProject(root)).toEqual([])
    expect(existsSync(join(root, 'workbench', 'package.json'))).toBe(false)
    expect(existsSync(join(root, 'product', 'package.json'))).toBe(false)
    expect(await read(root, '.gitignore')).toBe('build/\n')
  })

  it('keeps a package.json that the designer wrote', async () => {
    const root = await earlierProject('build/\n')
    const mine = '{ "name": "product", "dependencies": { "noise": "1.0.0" } }\n'
    await writeFile(join(root, 'product', 'package.json'), mine)
    expect(await upgradeProject(root)).toEqual(['pnpm-workspace.yaml', 'workbench/package.json', '.gitignore'])
    expect(await read(root, 'product/package.json')).toBe(mine)
  })

  it('writes no .gitignore when the project has none', async () => {
    const root = await earlierProject()
    expect(await upgradeProject(root)).toEqual([
      'pnpm-workspace.yaml',
      'workbench/package.json',
      'product/package.json',
    ])
    expect(existsSync(join(root, '.gitignore'))).toBe(false)
  })

  it('starts the added text with a newline when .gitignore has no final newline', async () => {
    const root = await earlierProject('build/')
    await upgradeProject(root)
    expect(await read(root, '.gitignore')).toBe('build/\nnode_modules/\n')
  })

  it('adds the line to an empty .gitignore with no leading newline', async () => {
    const root = await earlierProject('')
    await upgradeProject(root)
    expect(await read(root, '.gitignore')).toBe('node_modules/\n')
  })

  it.each(['node_modules', 'node_modules/', '/node_modules', '/node_modules/'])(
    'does not change a .gitignore that has the line %s',
    async (line) => {
      const root = await earlierProject(`build/\n${line}\n`)
      expect(await upgradeProject(root)).toEqual([
        'pnpm-workspace.yaml',
        'workbench/package.json',
        'product/package.json',
      ])
      expect(await read(root, '.gitignore')).toBe(`build/\n${line}\n`)
    },
  )

  it('does not change a .gitignore whose last line is node_modules with no final newline', async () => {
    const root = await earlierProject('build/\nnode_modules')
    await upgradeProject(root)
    expect(await read(root, '.gitignore')).toBe('build/\nnode_modules')
  })

  it('writes nothing in a second call', async () => {
    const root = await earlierProject('build/')
    await upgradeProject(root)
    const before = await Promise.all(
      ['pnpm-workspace.yaml', 'workbench/package.json', 'product/package.json', '.gitignore'].map((path) =>
        read(root, path),
      ),
    )
    expect(await upgradeProject(root)).toEqual([])
    const after = await Promise.all(
      ['pnpm-workspace.yaml', 'workbench/package.json', 'product/package.json', '.gitignore'].map((path) =>
        read(root, path),
      ),
    )
    expect(after).toEqual(before)
  })

  it('writes the workspace file last, so an interrupted upgrade runs again', async () => {
    const root = await earlierProject('build/')
    // A folder in place of .gitignore makes the gitignore step fail after the package files.
    await rm(join(root, '.gitignore'))
    await mkdir(join(root, '.gitignore'))
    await expect(upgradeProject(root)).rejects.toThrow()
    expect(existsSync(join(root, 'pnpm-workspace.yaml'))).toBe(false)
    expect(existsSync(join(root, 'product', 'package.json'))).toBe(true)
  })
})

describe('foreignLockfiles', () => {
  it('gives no path for a project with no such file', async () => {
    expect(foreignLockfiles(await earlierProject())).toEqual([])
  })

  it('finds each of the six places', async () => {
    const root = await earlierProject()
    const places = [
      'package-lock.json',
      'yarn.lock',
      'workbench/package-lock.json',
      'workbench/yarn.lock',
      'product/package-lock.json',
      'product/yarn.lock',
    ]
    for (const place of places) {
      await writeFile(join(root, place), '')
    }
    expect(foreignLockfiles(root)).toEqual(places)
  })

  it.each([
    'package-lock.json',
    'yarn.lock',
    'workbench/package-lock.json',
    'workbench/yarn.lock',
    'product/package-lock.json',
    'product/yarn.lock',
  ])('finds only %s', async (place) => {
    const root = await earlierProject()
    await writeFile(join(root, place), '')
    expect(foreignLockfiles(root)).toEqual([place])
  })

  it('ignores pnpm-lock.yaml and a lockfile in a deeper folder', async () => {
    const root = await earlierProject()
    await writeFile(join(root, 'pnpm-lock.yaml'), '')
    await mkdir(join(root, 'product', 'scripts'))
    await writeFile(join(root, 'product', 'scripts', 'yarn.lock'), '')
    expect(foreignLockfiles(root)).toEqual([])
  })
})
