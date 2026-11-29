import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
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
    expect(paths).toContain(PACKAGE_FOLDER)
    expect(paths).not.toContain(SAMPLE_SCRIPTS.replace(/\/$/, ''))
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
