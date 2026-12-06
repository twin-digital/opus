import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { CodeCheckError, createCodeChecker } from './checker.js'
import type { CodeChecker } from './checker.js'
import { installPackage, makeProject } from './packages-test-support.js'

// The tests start real processes of `dist/check/process.js`. Build the package first.
const TEST_TIMEOUT = 30_000

const roots: string[] = []
const checkers: CodeChecker[] = []

afterEach(async () => {
  for (const checker of checkers.splice(0)) {
    await checker.close()
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

const project = (lists: Parameters<typeof makeProject>[0]): string => {
  const root = makeProject(lists)
  roots.push(root)
  return root
}

const start = (): CodeChecker => {
  const checker = createCodeChecker({ timeoutMs: 20_000 })
  checkers.push(checker)
  return checker
}

const folderOf = (root: string) => ({ folder: join(root, 'product', 'scripts') })
const linkOf = (root: string, name: string, file = 'index.d.ts') => join(root, 'product', 'node_modules', name, file)

describe('resolvePackage of the checker with a real process', () => {
  it(
    'gives the types file of a typed package',
    async () => {
      const root = project({ product: { dependencies: ['noise'] } })
      installPackage(root, 'product', 'noise')
      expect(await start().resolvePackage(folderOf(root), ['noise'])).toEqual([linkOf(root, 'noise')])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the types file of the @types package',
    async () => {
      const root = project({ product: { dependencies: ['noise', '@types/noise'] } })
      installPackage(root, 'product', 'noise', 'plain')
      installPackage(root, 'product', 'noise', 'types-package')
      expect(await start().resolvePackage(folderOf(root), ['noise'])).toEqual([linkOf(root, '@types/noise')])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives null for a plain package, and for a package of the other side',
    async () => {
      const root = project({ product: { dependencies: ['plain'] }, workbench: { dependencies: ['png'] } })
      installPackage(root, 'product', 'plain', 'plain')
      installPackage(root, 'workbench', 'png')
      expect(await start().resolvePackage(folderOf(root), ['plain', 'png'])).toEqual([null, null])
    },
    TEST_TIMEOUT,
  )

  it(
    'resolves a subpath of exports, and the same process serves the next call',
    async () => {
      const root = project({ product: { dependencies: ['noise'] } })
      installPackage(root, 'product', 'noise')
      const folder = join(root, 'product', 'node_modules', 'noise')
      writeFileSync(
        join(folder, 'package.json'),
        JSON.stringify({
          name: 'noise',
          version: '1.0.0',
          exports: { '.': { types: './index.d.ts' }, './sub': { types: './sub.d.ts' } },
        }),
      )
      writeFileSync(join(folder, 'sub.d.ts'), 'export declare const sub: 1\n')
      const exits: number[] = []
      const checker = createCodeChecker({
        timeoutMs: 20_000,
        onExit: (pid) => exits.push(pid),
      })
      checkers.push(checker)
      expect(await checker.resolvePackage(folderOf(root), ['noise', 'noise/sub'])).toEqual([
        linkOf(root, 'noise'),
        linkOf(root, 'noise', 'sub.d.ts'),
      ])
      expect(await checker.resolvePackage(folderOf(root), ['noise'])).toEqual([linkOf(root, 'noise')])
      expect(exits).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'rejects with the reason closed after the close of the checker',
    async () => {
      const root = project({ product: { dependencies: ['noise'] } })
      const checker = start()
      await checker.close()
      const error = await checker.resolvePackage(folderOf(root), ['noise']).catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(CodeCheckError)
      expect((error as CodeCheckError).reason).toBe('closed')
    },
    TEST_TIMEOUT,
  )
})
