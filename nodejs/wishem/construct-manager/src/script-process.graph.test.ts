import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { scriptProcessOptions } from './script-process.js'

const hoisted = vi.hoisted(() => ({ reads: [] as string[] }))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    readFileSync: ((path: string, ...rest: unknown[]) => {
      hoisted.reads.push(String(path))
      return (actual.readFileSync as (...args: unknown[]) => unknown)(path, ...rest)
    }) as typeof actual.readFileSync,
  }
})

describe('scriptProcessOptions dependency graph', () => {
  let root = ''

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('reads the package.json of a package that two packages need one time', async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-graph-')))
    const modules = join(root, 'node_modules')
    const graph: Record<string, string[]> = { a: ['b', 'c'], b: ['d'], c: ['d'], d: [] }
    for (const [name, dependencies] of Object.entries(graph)) {
      await mkdir(join(modules, name), { recursive: true })
      await writeFile(
        join(modules, name, 'package.json'),
        JSON.stringify({ name, dependencies: Object.fromEntries(dependencies.map((item) => [item, '1.0.0'])) }),
      )
    }
    hoisted.reads.length = 0
    const { execArgv } = scriptProcessOptions(undefined, {
      link: false,
      packageJson: join(modules, 'a', 'package.json'),
    })
    expect(hoisted.reads.filter((path) => path === join(modules, 'd', 'package.json'))).toHaveLength(1)
    expect(execArgv.filter((flag) => flag.startsWith('--allow-fs-read=')).sort()).toEqual(
      ['a', 'b', 'c', 'd'].map((name) => `--allow-fs-read=${join(modules, name)}`),
    )
  })
})
