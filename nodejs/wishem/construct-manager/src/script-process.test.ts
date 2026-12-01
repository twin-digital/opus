import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { scriptProcessOptions } from './script-process.js'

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
