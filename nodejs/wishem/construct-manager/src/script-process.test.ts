import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageReadPaths, scriptPackages } from '@thrashplay/wishem-scripts/node'
import { afterEach, describe, expect, it } from 'vitest'
import { scriptProcessOptions } from './script-process.js'
import { NOISE, PNG, makeLayout } from './script-packages-support.js'

const PACKAGE_FOLDER = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const REPOSITORY_ROOT = fileURLToPath(new URL('../../../..', import.meta.url))

const PREFIX = '--allow-fs-read='

const readPaths = (execArgv: readonly string[]): string[] =>
  execArgv.filter((flag) => flag.startsWith(PREFIX)).map((flag) => flag.slice(PREFIX.length))

const withoutPath = (execArgv: readonly string[]): string[] => execArgv.filter((flag) => !flag.startsWith(PREFIX))

describe('scriptProcessOptions flags', () => {
  it('gives --permission and only --allow-fs-read flags for Node.js 24.16.0', () => {
    for (const link of [true, false]) {
      const { execArgv } = scriptProcessOptions(SAMPLE_SCRIPTS, { link, nodeVersion: '24.16.0' })
      expect(withoutPath(execArgv)).toEqual(['--permission'])
    }
  })

  it('gives --allow-net only to a product construct process on Node.js 26.1.0 and 25.0.0', () => {
    for (const nodeVersion of ['26.1.0', '25.0.0']) {
      expect(withoutPath(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, nodeVersion }).execArgv)).toEqual([
        '--permission',
        '--allow-net',
      ])
      expect(withoutPath(scriptProcessOptions(SAMPLE_SCRIPTS, { link: false, nodeVersion }).execArgv)).toEqual([
        '--permission',
      ])
    }
  })

  it('gives no --allow-net to a check on each version', () => {
    for (const nodeVersion of ['24.16.0', '25.0.0', '26.1.0']) {
      const { execArgv } = scriptProcessOptions(SAMPLE_SCRIPTS, { link: false, nodeVersion })
      expect(execArgv).not.toContain('--allow-net')
    }
  })
})

describe('scriptProcessOptions with the option net', () => {
  it('gives --allow-net to a process with net on Node.js 25 and later only', () => {
    for (const [nodeVersion, expected] of [
      ['24.16.0', ['--permission']],
      ['25.0.0', ['--permission', '--allow-net']],
      ['26.1.0', ['--permission', '--allow-net']],
    ] as const) {
      const { execArgv } = scriptProcessOptions(SAMPLE_SCRIPTS, { link: false, net: true, nodeVersion })
      expect(withoutPath(execArgv)).toEqual(expected)
    }
  })

  it('gives no --allow-net with net false or with no net on each version', () => {
    for (const nodeVersion of ['24.16.0', '26.1.0']) {
      expect(scriptProcessOptions(SAMPLE_SCRIPTS, { link: false, net: false, nodeVersion }).execArgv).not.toContain(
        '--allow-net',
      )
      expect(scriptProcessOptions(SAMPLE_SCRIPTS, { link: false, nodeVersion }).execArgv).not.toContain('--allow-net')
    }
  })

  it('gives --allow-net once when link and net are both true', () => {
    const { execArgv } = scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, net: true, nodeVersion: '26.1.0' })
    expect(execArgv.filter((flag) => flag === '--allow-net')).toHaveLength(1)
  })
})

describe('scriptProcessOptions environment', () => {
  const parent = { SystemRoot: 'C:\\Windows', WISHEM_TEST_SECRET: 'secret', PATH: '/bin' }

  it('is empty on Linux', () => {
    expect(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, platform: 'linux', env: parent }).env).toEqual({})
  })

  it('holds only SystemRoot on Windows', () => {
    expect(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, platform: 'win32', env: parent }).env).toEqual({
      SystemRoot: 'C:\\Windows',
    })
  })

  it('is empty on Windows when the parent has no SystemRoot', () => {
    expect(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, platform: 'win32', env: { PATH: '/bin' } }).env).toEqual(
      {},
    )
  })
})

describe('scriptProcessOptions with builtInScripts', () => {
  let root = ''

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const packageAt = async (folder: string, dependencies: string[]) => {
    await mkdir(folder, { recursive: true })
    await writeFile(
      join(folder, 'package.json'),
      JSON.stringify({ dependencies: Object.fromEntries(dependencies.map((name) => [name, '1.0.0'])) }),
    )
  }

  it('adds the folder and the package folders of the closure of the package above it', async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-built-in-')))
    const pack = join(root, 'pack')
    await packageAt(pack, ['dep'])
    await packageAt(join(pack, 'node_modules/dep'), [])
    await mkdir(join(pack, 'stages'))
    const before = readPaths(scriptProcessOptions(undefined, { link: false }).execArgv)
    const builtInScripts = join(pack, 'stages')
    const { execArgv } = scriptProcessOptions(undefined, { link: false, builtInScripts })
    expect(
      readPaths(execArgv)
        .filter((path) => !before.includes(path))
        .sort(),
    ).toEqual([join(pack, 'node_modules/dep'), pack, builtInScripts].sort())
    expect(withoutPath(execArgv)).toEqual(['--permission'])
  })

  it('adds only the folder when no package.json is above it', async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-built-in-')))
    const before = readPaths(scriptProcessOptions(undefined, { link: false }).execArgv)
    const after = readPaths(scriptProcessOptions(undefined, { link: false, builtInScripts: root }).execArgv)
    expect(after.filter((path) => !before.includes(path))).toEqual([root])
  })
})

describe('scriptProcessOptions read paths', () => {
  it('holds the folder of the scripts one time', () => {
    const paths = readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)
    expect(paths.filter((path) => path === SAMPLE_SCRIPTS.replace(/\/$/, ''))).toHaveLength(1)
  })

  it('holds no folder of scripts when the folder is undefined', () => {
    const paths = readPaths(scriptProcessOptions(undefined, { link: true }).execArgv)
    const scripts = SAMPLE_SCRIPTS.replace(/\/$/, '')
    expect(paths).toContain(PACKAGE_FOLDER)
    expect(paths).not.toContain(scripts)
    expect(readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)).toEqual([...paths, scripts])
  })

  it('holds the real folder of construct-manager and of each package of its dependencies', async () => {
    const paths = readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)
    const names = ['clock', 'core', 'host-nodejs', 'hub', 'scripts', 'update']
    for (const name of names) {
      expect(paths).toContain(await realpath(join(PACKAGE_FOLDER, 'node_modules/@thrashplay', `wishem-${name}`)))
    }
    expect(paths).toContain(await realpath(PACKAGE_FOLDER))
  })

  it('holds the real folder of a third-party dependency of a dependency', async () => {
    const paths = readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)
    const hostNodejs = await realpath(join(PACKAGE_FOLDER, 'node_modules/@thrashplay/wishem-host-nodejs'))
    expect(paths).toContain(await realpath(join(hostNodejs, 'node_modules/ws')))
  })

  it('holds only real paths', async () => {
    const paths = readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)
    expect(paths.length).toBeGreaterThan(5)
    for (const path of paths) {
      expect(await realpath(path)).toBe(path)
    }
  })

  it('holds no model folder, home folder, or repository root', () => {
    const paths = readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)
    const forbidden = [MODEL_FOLDER, homedir(), REPOSITORY_ROOT].map((path) => path.replace(/\/$/, ''))
    for (const path of forbidden) {
      expect(paths).not.toContain(path)
    }
  })
})

describe('scriptProcessOptions installed layout', () => {
  const roots: string[] = []

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
  })

  it('holds the real node_modules folder of a package with no dependencies field, and no folder above it', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-installed-')))
    roots.push(root)
    const nodeModules = join(root, 'install', 'node_modules')
    const packageFolder = join(nodeModules, '@thrashplay', 'wishem-construct-manager')
    await mkdir(packageFolder, { recursive: true })
    await writeFile(
      join(packageFolder, 'package.json'),
      JSON.stringify({ name: '@thrashplay/wishem-construct-manager', version: '1.0.0' }),
    )
    const paths = readPaths(
      scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, packageJson: join(packageFolder, 'package.json') }).execArgv,
    )
    expect(paths).toContain(nodeModules)
    expect(paths).not.toContain(join(root, 'install'))
    expect(paths).not.toContain(root)
    expect(paths.filter((path) => path.startsWith(root)).sort()).toEqual([packageFolder, nodeModules].sort())
  })

  it('holds each enclosing node_modules folder of a nested package with no dependencies field, so a hoisted dependency is readable', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-nested-')))
    roots.push(root)
    const outer = join(root, 'install', 'node_modules')
    const inner = join(outer, '@thrashplay', 'wishem', 'node_modules')
    const packageFolder = join(inner, '@thrashplay', 'wishem-construct-manager')
    await mkdir(packageFolder, { recursive: true })
    await mkdir(join(outer, 'ws'), { recursive: true })
    await writeFile(
      join(packageFolder, 'package.json'),
      JSON.stringify({ name: '@thrashplay/wishem-construct-manager', version: '1.0.0' }),
    )
    const paths = readPaths(
      scriptProcessOptions(SAMPLE_SCRIPTS, { link: true, packageJson: join(packageFolder, 'package.json') }).execArgv,
    )
    expect(paths).toContain(inner)
    expect(paths).toContain(outer)
    expect(paths).not.toContain(join(root, 'install'))
    expect(paths.filter((path) => path.startsWith(root)).sort()).toEqual([packageFolder, inner, outer].sort())
  })

  it('holds no node_modules folder for a package of the checkout', () => {
    const paths = readPaths(scriptProcessOptions(SAMPLE_SCRIPTS, { link: true }).execArgv)
    expect(paths).not.toContain(join(PACKAGE_FOLDER, 'node_modules'))
  })
})

describe('scriptProcessOptions folders that differ from their real paths', () => {
  const roots: string[] = []

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
  })

  const makeRoot = async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-paths-')))
    roots.push(root)
    return root
  }

  it('holds the real path of a folder of scripts that is a symbolic link', async () => {
    const root = await makeRoot()
    await mkdir(join(root, 'real'))
    await symlink(join(root, 'real'), join(root, 'link'))
    const paths = readPaths(scriptProcessOptions(join(root, 'link'), { link: false }).execArgv)
    expect(paths).toContain(join(root, 'real'))
    expect(paths).not.toContain(join(root, 'link'))
  })

  it('holds the absolute path of a folder of scripts that does not exist', () => {
    const paths = readPaths(scriptProcessOptions('missing-scripts-folder', { link: false }).execArgv)
    expect(paths).toContain(resolve('missing-scripts-folder'))
    expect(paths).not.toContain('missing-scripts-folder')
  })

  it('holds the real folder of a package.json that is a symbolic link', async () => {
    const root = await makeRoot()
    await mkdir(join(root, 'real'))
    await mkdir(join(root, 'link'))
    await writeFile(join(root, 'real', 'package.json'), JSON.stringify({ name: 'x', dependencies: {} }))
    await symlink(join(root, 'real', 'package.json'), join(root, 'link', 'package.json'))
    const paths = readPaths(
      scriptProcessOptions(undefined, { link: false, packageJson: join(root, 'link', 'package.json') }).execArgv,
    )
    expect(paths).toEqual([join(root, 'real')])
  })
})

describe('scriptProcessOptions package read paths', () => {
  const roots: string[] = []
  const CHECKOUT_WORKBENCH_SCRIPTS = fileURLToPath(new URL('../../workbench/scripts', import.meta.url))

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
  })

  const makeProject = async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-package-paths-')))
    roots.push(root)
    await makeLayout(root, [NOISE, PNG])
    return root
  }

  const pathsOf = (folder: string, link = true) => readPaths(scriptProcessOptions(folder, { link }).execArgv)

  it('adds the two real paths of the side of a product scripts folder', async () => {
    const root = await makeProject()
    const paths = pathsOf(join(root, 'product', 'scripts'))
    expect(paths).toContain(join(root, 'product', 'node_modules'))
    expect(paths).toContain(join(root, 'node_modules', '.pnpm'))
    expect(paths).not.toContain(join(root, 'workbench', 'node_modules'))
  })

  it('adds the paths of the workbench side for a workbench scripts folder', async () => {
    const root = await makeProject()
    const paths = pathsOf(join(root, 'workbench', 'scripts'), false)
    expect(paths).toContain(join(root, 'workbench', 'node_modules'))
    expect(paths).toContain(join(root, 'node_modules', '.pnpm'))
    expect(paths).not.toContain(join(root, 'product', 'node_modules'))
  })

  it('adds no path of the root, of product/model, or of workbench/', async () => {
    const root = await makeProject()
    for (const side of ['product', 'workbench']) {
      const paths = pathsOf(join(root, side, 'scripts'))
      for (const forbidden of [root, join(root, 'product', 'model'), join(root, 'workbench')]) {
        expect(paths).not.toContain(forbidden)
      }
      expect(paths.filter((path) => path.startsWith(root)).sort()).toEqual(
        [join(root, side, 'scripts'), join(root, side, 'node_modules'), join(root, 'node_modules', '.pnpm')].sort(),
      )
    }
  })

  it('adds no package path when node_modules of the side leads to product/model, the root, or workbench/', async () => {
    const root = await makeProject()
    const scripts = join(root, 'product', 'scripts')
    for (const target of [join(root, 'product', 'model'), root, join(root, 'workbench')]) {
      await rm(join(root, 'product', 'node_modules'), { recursive: true, force: true })
      await symlink(target, join(root, 'product', 'node_modules'))
      expect(pathsOf(scripts).filter((path) => path.startsWith(root))).toEqual([scripts])
      await rm(join(root, 'product', 'node_modules'))
    }
  })

  it('adds no package path for a side with a link out of the project, and keeps the other side', async () => {
    const root = await makeProject()
    const outside = await realpath(await mkdtemp(join(tmpdir(), 'wishem-package-paths-outside-')))
    roots.push(outside)
    await symlink(outside, join(root, 'product', 'node_modules', 'x'))
    expect(pathsOf(join(root, 'product', 'scripts')).filter((path) => path.startsWith(root))).toEqual([
      join(root, 'product', 'scripts'),
    ])
    expect(pathsOf(join(root, 'workbench', 'scripts'), false)).toContain(join(root, 'workbench', 'node_modules'))
  })

  it('adds no package path for either side with a link out of the project in .pnpm', async () => {
    const root = await makeProject()
    await mkdir(join(root, 'node_modules', '.pnpm', 'node_modules'))
    await symlink(join(root, 'product'), join(root, 'node_modules', '.pnpm', 'node_modules', 'product'))
    for (const side of ['product', 'workbench']) {
      expect(pathsOf(join(root, side, 'scripts')).filter((path) => path.startsWith(root))).toEqual([
        join(root, side, 'scripts'),
      ])
    }
  })

  const slotOf = (root: string, name: string) => join(root, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules')

  const makeSlotProject = async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-slot-paths-')))
    roots.push(root)
    await makeLayout(root, [NOISE, { ...PNG, imports: ['zlib'] }, { name: 'zlib', code: '' }])
    return root
  }

  const packagesOf = (folder: string) => {
    const packages = scriptPackages(folder)
    if (packages === undefined) {
      throw new Error(`no project: ${folder}`)
    }
    return packages
  }

  const below = (root: string, execArgv: readonly string[]) =>
    readPaths(execArgv)
      .filter((path) => path.startsWith(root))
      .sort()

  it('adds the slot folders of the closure and no .pnpm with slots', async () => {
    const root = await makeSlotProject()
    const scripts = join(root, 'workbench', 'scripts')
    const options = scriptProcessOptions(scripts, { link: false, slots: true })
    expect(below(root, options.execArgv)).toEqual(
      [scripts, join(root, 'workbench', 'node_modules'), slotOf(root, 'png'), slotOf(root, 'zlib')].sort(),
    )
    expect(options.readPaths).toEqual(packageReadPaths(packagesOf(scripts)))
    expect(options.readPaths?.all).toBe(false)
  })

  it('gives the read paths of the option all with no slots', async () => {
    const root = await makeSlotProject()
    const scripts = join(root, 'product', 'scripts')
    const options = scriptProcessOptions(scripts, { link: true })
    expect(below(root, options.execArgv)).toEqual(
      [scripts, join(root, 'product', 'node_modules'), join(root, 'node_modules', '.pnpm')].sort(),
    )
    expect(options.readPaths).toEqual(packageReadPaths(packagesOf(scripts), undefined, { all: true }))
  })

  it('adds .pnpm and gives a warning when the slot flags are longer than the limit', async () => {
    const root = await makeSlotProject()
    const scripts = join(root, 'workbench', 'scripts')
    const options = scriptProcessOptions(scripts, { link: false, slots: true, readPathsLimit: 1 })
    expect(below(root, options.execArgv)).toContain(join(root, 'node_modules', '.pnpm'))
    expect(below(root, options.execArgv)).not.toContain(slotOf(root, 'png'))
    expect(options.readPaths?.warning).toContain('the scripts of workbench/ use 2 packages')
  })

  it('gives no package read paths for a folder that is not in a project', () => {
    expect(scriptProcessOptions(CHECKOUT_WORKBENCH_SCRIPTS, { link: false, slots: true }).readPaths).toBeUndefined()
  })

  it('changes no option for the scripts folder of the checkout', () => {
    const paths = pathsOf(CHECKOUT_WORKBENCH_SCRIPTS, false)
    expect(paths).not.toContain(join(CHECKOUT_WORKBENCH_SCRIPTS, '..', 'node_modules'))
    expect(paths.some((path) => path.endsWith('.pnpm'))).toBe(false)
    expect(paths).toEqual([
      ...pathsOf(SAMPLE_SCRIPTS, false).filter((path) => path !== SAMPLE_SCRIPTS.replace(/\/$/, '')),
      CHECKOUT_WORKBENCH_SCRIPTS.replace(/\/$/, ''),
    ])
  })
})
