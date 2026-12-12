// @vitest-environment node
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  hasListOption,
  listArgs,
  listedProjects,
  listOutput,
  projectFilters,
  serverNames,
  usesStyleGuide,
  withoutSeparator,
} from '../scripts/e2e-server-selection.ts'

const styleGuideSpecPath = resolve(import.meta.dirname, '..', 'tests', 'style-guide.spec.ts')

const projects = [
  { name: 'style-guide', servers: [] },
  { name: 'run', servers: ['run', 'workbench'] },
  { name: 'refs-write', servers: ['refs-write'] },
  { name: 'refs-play', servers: ['refs-write'] },
  { name: 'product', servers: ['product'] },
]

describe('projectFilters', () => {
  it('reads each form of the option', () => {
    expect(
      projectFilters(['test', '--project=run', '-g', 'x', '--project', 'refs*', 'product', '--workers=1']),
    ).toEqual(['run', 'refs*', 'product'])
  })

  it('gives no value for a command with no option', () => {
    expect(projectFilters(['test', '--grep-invert=style-guide', 'tests/run.guide.spec.ts'])).toEqual([])
  })
})

describe('serverNames', () => {
  it('gives each server for a command with no selection of tests', () => {
    expect(serverNames(['test'], {}, projects, () => ['run'])).toBeUndefined()
    expect(serverNames(['test', '--grep-invert=x'], {}, projects, () => ['run'])).toBeUndefined()
  })

  it.each([
    ['tests/product.spec.ts'],
    ['product'],
    ['-g', 'x'],
    ['--grep', 'x'],
    ['--grep=x'],
    ['--last-failed'],
    ['--only-changed'],
  ])('gives the servers of the listed projects for %s', (...args) => {
    expect(serverNames(['node', 'cli.js', 'test', ...args], {}, projects, () => ['product'])).toEqual(['product'])
  })

  it('makes no list for UI mode', () => {
    expect(serverNames(['test', '--ui', 'tests/product.spec.ts'], {}, projects, () => ['product'])).toBeUndefined()
  })

  it('makes no list for a process that is not a test command', () => {
    expect(serverNames(['node', 'worker.js'], {}, projects, () => ['product'])).toBeUndefined()
  })

  it('gives the servers of the listed projects for a shard', () => {
    expect(serverNames(['test', '--shard=1/2'], {}, projects, () => ['refs-play', 'product'])).toEqual([
      'refs-write',
      'product',
    ])
  })

  it('reads an empty list as no list', () => {
    expect(serverNames(['test', 'tests/product.spec.ts'], {}, projects, () => [])).toBeUndefined()
    expect(serverNames(['test', '--project=run', '--shard', '2/2'], {}, projects, () => [])).toEqual([
      'run',
      'workbench',
    ])
  })

  it('gives no server for an empty list of a command with --list', () => {
    expect(serverNames(['test', '--list', 'tests/product.spec.ts'], {}, projects, () => [])).toEqual([])
  })

  it('gives each server for a shard with no list', () => {
    expect(serverNames(['test', '--shard=1/2'], {}, projects, () => undefined)).toBeUndefined()
  })

  it('gives no server for the project of the style guide', () => {
    expect(serverNames(['test', '--project=style-guide'], {}, projects)).toEqual([])
  })

  it('gives each server of a selected project', () => {
    expect(serverNames(['test', '--project=run'], {}, projects)).toEqual(['run', 'workbench'])
  })

  it('gives each server once for a wildcard, with no regard to the case', () => {
    expect(serverNames(['test', '--project', 'REFS-*', 'product'], {}, projects)).toEqual(['refs-write', 'product'])
  })

  it('does not read a dot of the option as a wildcard', () => {
    expect(serverNames(['test', '--project=r.n'], {}, projects)).toEqual([])
  })

  it('gives the list of WISHEM_E2E_SERVERS before the list of the projects', () => {
    expect(serverNames(['test', '--project=run'], { WISHEM_E2E_SERVERS: 'list, product' }, projects)).toEqual([
      'list',
      'product',
    ])
    expect(serverNames(['test'], { WISHEM_E2E_SERVERS: 'none' }, projects)).toEqual(['none'])
  })

  it('reads an empty WISHEM_E2E_SERVERS as no list', () => {
    expect(serverNames(['test', '--project=product'], { WISHEM_E2E_SERVERS: '' }, projects)).toEqual(['product'])
  })
})

describe('listedProjects', () => {
  it('gives each project of the list once', () => {
    const output = [
      'Listing tests:',
      '  [run] › run.guide.spec.ts:3:1 › a [b] › c',
      '  [run] › run.guide.spec.ts:9:1 › d',
      '  [product] › product.spec.ts:3:1 › e',
      'Total: 3 tests in 2 files',
    ].join('\n')
    expect(listedProjects(output)).toEqual(['run', 'product'])
  })
})

describe('listOutput', () => {
  const run = (code: string, timeoutMs = 20_000) => listOutput(['-e', code], process.env, timeoutMs)

  it('gives the output of the list process', () => {
    expect(run('console.log("listed")')).toBe('listed\n')
  }, 30_000)

  it('gives no output for a list process that fails', () => {
    expect(run('process.exit(1)')).toBeUndefined()
  }, 30_000)

  it('throws when the list process passes the time limit', () => {
    const hang = 'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000)'
    expect(() => run(hang, 1000)).toThrow('the list of the tests did not end in 1000 ms')
  }, 30_000)
})

describe('hasListOption', () => {
  it('counts only a --list before the first --', () => {
    expect(hasListOption(['test', '--list'])).toBe(true)
    expect(hasListOption(['test', '--', 'a.spec.ts'])).toBe(false)
    expect(hasListOption(['test', '--', '--list'])).toBe(false)
  })
})

describe('listArgs', () => {
  it('appends the list options when the command has no --', () => {
    expect(listArgs(['cli.js', 'test', 'a.spec.ts'])).toEqual([
      'cli.js',
      'test',
      'a.spec.ts',
      '--list',
      '--reporter=list',
    ])
  })

  it('puts the list options before the first --', () => {
    expect(listArgs(['cli.js', 'test', '--', 'a.spec.ts'])).toEqual([
      'cli.js',
      'test',
      '--list',
      '--reporter=list',
      '--',
      'a.spec.ts',
    ])
  })
})

describe('serverNames with --', () => {
  it('does not take a --list after -- as the list option', () => {
    expect(serverNames(['test', '--', '--list'], {}, projects, () => [])).toBeUndefined()
  })
})

describe('withoutSeparator', () => {
  it('removes the first -- and keeps the other arguments', () => {
    expect(withoutSeparator(['node', 'x.ts', 'playwright', 'test', '--', 'a.spec.ts', '--', 'b'])).toEqual([
      'node',
      'x.ts',
      'playwright',
      'test',
      'a.spec.ts',
      '--',
      'b',
    ])
    expect(withoutSeparator(['test', 'a.spec.ts'])).toEqual(['test', 'a.spec.ts'])
  })
})

describe('usesStyleGuide', () => {
  it.each([
    [['playwright', 'test']],
    [['playwright', 'test', '--workers', '1']],
    [['playwright', 'test', '-g', 'x']],
    [['playwright', 'test', '--shard=1/2']],
    [['playwright', 'test', '--last-failed']],
    [['playwright', 'test', '--ui']],
    [['playwright', 'test', '--unknown-option', 'tests/product.spec.ts']],
    [['playwright', 'test', 'tests/style-guide.spec.ts']],
    [['playwright', 'test', 'style-guide']],
    [['playwright', 'test', 'tests/style-guide.spec.ts:12']],
    [['playwright', 'test', './tests/style-guide.spec.ts']],
    [['playwright', 'test', 'Style-Guide.spec.ts']],
    [['playwright', 'test', 'STYLE-GUIDE']],
    [['playwright', 'test', '/style-guide/']],
    [['playwright', 'test', '/STYLE/i']],
    [['playwright', 'test', '/style-guide/:12']],
    [['playwright', 'test', '/STYLE/i:3:4']],
    [['playwright', 'test', 'style-guide.spec.ts:12:']],
    [['playwright', 'test', '--only-changed', 'main']],
    [['playwright', 'test', 'workbench-app/tests/style-guide.spec.ts']],
    [['playwright', 'test', styleGuideSpecPath]],
    [['playwright', 'test', `${styleGuideSpecPath}:12:3`]],
    [['playwright', 'test', 'tests/product.spec.ts', 'style-guide.spec']],
    [['playwright', 'test', 'spec.ts']],
    [['playwright', 'test', '--project=style-guide']],
    [['playwright', 'test', '--project', 'style*', 'run']],
    [['playwright', 'show-report']],
  ])('is true for %j', (argv) => {
    expect(usesStyleGuide(argv)).toBe(true)
  })

  it.each([
    [['playwright', 'test', 'tests/product.spec.ts']],
    [['playwright', 'test', 'product', '-g', 'x']],
    [['playwright', 'test', '--workers=1', 'tests/product.spec.ts']],
    [['playwright', 'test', '-j', '1', '--reporter', 'list', 'tests/run.guide.spec.ts', 'tests/code.guide.spec.ts']],
    [['playwright', 'test', '--project=run']],
    [['playwright', 'test', styleGuideSpecPath.replace('style-guide', 'product')]],
    [['playwright', 'test', '--project', 'run', 'refs*']],
    [['playwright', 'test', '--list', 'tests/product.spec.ts']],
    [['playwright', 'test', '--shard=1/2', 'tests/product.spec.ts']],
  ])('is false for %j', (argv) => {
    expect(usesStyleGuide(argv)).toBe(false)
  })
})
