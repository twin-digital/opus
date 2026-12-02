import { describe, expect, it } from 'vitest'
import { constructProcessOptions } from './construct-options.js'

describe('constructProcessOptions', () => {
  it.each(['24.16.0', '24.0.0'])(
    'gives the permission flags and the read path of the build for Node.js %s',
    (nodeVersion) => {
      const { execArgv } = constructProcessOptions('/build', { nodeVersion })

      expect(execArgv).toEqual(['--permission', '--allow-fs-read=/build'])
    },
  )

  it.each(['25.0.0', '26.1.0'])('adds --allow-net for Node.js %s', (nodeVersion) => {
    const { execArgv } = constructProcessOptions('/build', { nodeVersion })

    expect(execArgv).toEqual(['--permission', '--allow-fs-read=/build', '--allow-net'])
  })

  it('gives no --allow-* flag other than the read paths and the network', () => {
    const { execArgv } = constructProcessOptions('/build', { nodeVersion: '26.1.0', preload: '/test/hold.ts' })

    expect(execArgv.filter((flag) => flag.startsWith('--allow-')).map((flag) => flag.split('=')[0])).toEqual([
      '--allow-fs-read',
      '--allow-fs-read',
      '--allow-net',
    ])
  })

  it('adds the import and the read path of a preload only with a preload', () => {
    expect(constructProcessOptions('/build', { nodeVersion: '24.16.0' }).execArgv.join(' ')).not.toContain('--import')

    const { execArgv } = constructProcessOptions('/build', { nodeVersion: '24.16.0', preload: '/test/hold.ts' })

    expect(execArgv).toEqual([
      '--permission',
      '--allow-fs-read=/build',
      '--import=/test/hold.ts',
      '--allow-fs-read=/test/hold.ts',
    ])
  })

  it('gives an empty environment on Linux', () => {
    const { env } = constructProcessOptions('/build', {
      platform: 'linux',
      env: { SystemRoot: 'C:\\Windows', WISHEM_TEST_SECRET: 'secret', PATH: '/bin' },
    })

    expect(env).toEqual({})
  })

  it('gives only SystemRoot on Windows', () => {
    const { env } = constructProcessOptions('/build', {
      platform: 'win32',
      env: { SystemRoot: 'C:\\Windows', WISHEM_TEST_SECRET: 'secret', PATH: 'C:\\bin' },
    })

    expect(env).toEqual({ SystemRoot: 'C:\\Windows' })
  })

  it('gives an empty environment on Windows with no SystemRoot', () => {
    expect(constructProcessOptions('/build', { platform: 'win32', env: { PATH: 'C:\\bin' } }).env).toStrictEqual({})
  })

  it('uses the running Node.js and platform by default', () => {
    const { execArgv, env } = constructProcessOptions('/build')

    expect(execArgv.slice(0, 2)).toEqual(['--permission', '--allow-fs-read=/build'])
    expect(Object.keys(env).every((key) => key === 'SystemRoot')).toBe(true)
  })
})
