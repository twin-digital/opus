import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createCheckSession } from './check-program.js'
import { installPackage, makeProject, touchLock } from './packages-test-support.js'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

const project = (lists: Parameters<typeof makeProject>[0]): string => {
  const root = makeProject(lists)
  roots.push(root)
  return root
}

const resolve = (root: string, specifiers: string[], side: 'product' | 'workbench' = 'product') =>
  createCheckSession().resolvePackage({ folder: join(root, side, 'scripts'), specifiers })

const link = (root: string, name: string, file: string, side = 'product'): string =>
  join(root, side, 'node_modules', name, file)

describe('resolvePackage of a check session', () => {
  it('gives the types file of a package with its own types, as the path of the link', () => {
    const root = project({ product: { dependencies: ['noise'] } })
    installPackage(root, 'product', 'noise')
    expect(resolve(root, ['noise'])).toEqual([link(root, 'noise', 'index.d.ts')])
  })

  it('gives the types file of the @types package', () => {
    const root = project({ product: { dependencies: ['noise', '@types/noise'] } })
    installPackage(root, 'product', 'noise', 'plain')
    installPackage(root, 'product', 'noise', 'types-package')
    expect(resolve(root, ['noise'])).toEqual([link(root, '@types/noise', 'index.d.ts')])
  })

  it('gives null for a package with JavaScript only', () => {
    const root = project({ product: { dependencies: ['plain'] } })
    installPackage(root, 'product', 'plain', 'plain')
    expect(resolve(root, ['plain'])).toEqual([null])
  })

  it('gives one result for each specifier, in order, with a subpath of exports', () => {
    const root = project({ product: { dependencies: ['noise'] } })
    installPackage(root, 'product', 'noise')
    const folder = join(root, 'product', 'node_modules', 'noise')
    writeFileSync(
      join(folder, 'package.json'),
      JSON.stringify({
        name: 'noise',
        version: '1.0.0',
        exports: {
          '.': { types: './index.d.ts', default: './index.js' },
          './sub': { types: './sub.d.ts', default: './sub.js' },
        },
      }),
    )
    writeFileSync(join(folder, 'sub.d.ts'), 'export declare const sub: 1\n')
    writeFileSync(join(folder, 'sub.js'), 'export const sub = 1\n')
    expect(resolve(root, ['noise/sub', 'noise', 'noise/missing'])).toEqual([
      link(root, 'noise', 'sub.d.ts'),
      link(root, 'noise', 'index.d.ts'),
      null,
    ])
  })

  it('gives null for a package of the other side', () => {
    const root = project({ product: { dependencies: ['noise'] }, workbench: { dependencies: ['png'] } })
    installPackage(root, 'product', 'noise')
    installPackage(root, 'workbench', 'png')
    expect(resolve(root, ['png', 'noise'])).toEqual([null, link(root, 'noise', 'index.d.ts')])
    expect(resolve(root, ['png', 'noise'], 'workbench')).toEqual([link(root, 'png', 'index.d.ts', 'workbench'), null])
  })

  it('gives null for a package that the side does not list, and for a package that is not installed', () => {
    const root = project({ product: { dependencies: ['absent'] } })
    installPackage(root, 'product', 'noise')
    expect(resolve(root, ['noise', 'absent'])).toEqual([null, null])
  })

  it('gives null for a built-in module and for a relative or absolute specifier', () => {
    const root = project({ product: { dependencies: ['noise'] } })
    installPackage(root, 'product', 'noise')
    expect(resolve(root, ['node:fs', 'fs', './x', '/etc/passwd'])).toEqual([null, null, null, null])
  })

  it('gives null for each specifier when the folder is not the scripts folder of a project', () => {
    const root = project({ product: { dependencies: ['noise'] } })
    installPackage(root, 'product', 'noise')
    mkdirSync(join(root, 'other'))
    expect(createCheckSession().resolvePackage({ folder: join(root, 'other'), specifiers: ['noise'] })).toEqual([null])
  })

  it('resolves the package again after an install between two calls of one session', () => {
    const root = project({ product: { dependencies: ['noise'] } })
    const session = createCheckSession()
    const request = { folder: join(root, 'product', 'scripts'), specifiers: ['noise'] }
    expect(session.resolvePackage(request)).toEqual([null])
    installPackage(root, 'product', 'noise')
    touchLock(root, 'lockfileVersion: 9\n# installed\n')
    expect(session.resolvePackage(request)).toEqual([link(root, 'noise', 'index.d.ts')])
  })
})
