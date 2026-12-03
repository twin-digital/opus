import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { scriptPackages } from '@thrashplay/wishem-scripts/node'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import { compilerOptions, createCheckHost, createHostSession, nodeFs, type HostFs } from './host.js'
import { installPackage, makeProject } from './packages-test-support.js'

const ROOT = '/virtual/project'
const FOLDER = '/virtual/project/scripts'
const LIB_FOLDER = dirname(ts.getDefaultLibFilePath({}))

const spyFs = (): { fs: HostFs; reads: string[] } => {
  const reads: string[] = []
  const fs: HostFs = {
    readFile: (path) => (reads.push(path), nodeFs.readFile(path)),
    fileExists: (path) => (reads.push(path), nodeFs.fileExists(path)),
    directoryExists: (path) => (reads.push(path), nodeFs.directoryExists(path)),
    realpath: (path) => (reads.push(path), nodeFs.realpath(path)),
    getDirectories: (path) => (reads.push(path), nodeFs.getDirectories(path)),
  }
  return { fs, reads }
}

const programOf = (code: string, answers: Record<string, string | true | null>, fs: HostFs) => {
  const options = compilerOptions('script')
  const memory = new Map([[join(FOLDER, 'A.ts'), code]])
  const host = createCheckHost({
    kind: 'script',
    root: FOLDER,
    folder: FOLDER,
    memory,
    answers: new Map(Object.entries(answers)),
    session: createHostSession(fs),
  })
  return ts.createProgram({ rootNames: [join(FOLDER, 'A.ts')], options, host })
}

const messages = (program: ts.Program) =>
  program.getSemanticDiagnostics().map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))

describe('the host of the check', () => {
  it('resolves a relative import to a file of the answers', () => {
    const program = programOf(
      "import { x } from './b.ts'\nexport const y: number = x",
      { 'b.ts': 'export const x = 1' },
      nodeFs,
    )
    expect(messages(program)).toEqual([])
  })

  it('resolves .js, .mts, .mjs, and a name with a dot', () => {
    const answers = {
      'b.ts': 'export const b = 1',
      'c.mts': 'export const c = 2',
      'd.mjs': 'export const d = 3',
      'e.script.gen.ts': 'export type E = string',
    }
    const code = [
      "import { b } from './b.js'",
      "import { c } from './c.mts'",
      "import { d } from './d.mjs'",
      "import type { E } from './e.script.gen'",
      'export const all: [number, number, number] = [b, c, d]',
      'export type F = E',
    ].join('\n')
    expect(messages(programOf(code, answers, nodeFs))).toEqual([])
  })

  it('does not resolve a missing file', () => {
    const program = programOf("import { x } from './nope.ts'\nexport const y = x", { 'nope.ts': null }, nodeFs)
    expect(messages(program).join('\n')).toContain('Cannot find module')
  })

  it('resolves the files of a cycle and the helper of a helper', () => {
    const answers = {
      'b.ts': "import { c } from './c.ts'\nexport const b = 1\nexport const bc = c",
      'c.ts': "import { b } from './b.ts'\nexport const c = 2\nexport const cb = b",
    }
    expect(messages(programOf("import { bc } from './b.ts'\nexport const z: number = bc", answers, nodeFs))).toEqual([])
  })

  it('resolves a .js helper file', () => {
    const answers = { 'h.js': 'export const h = 5' }
    expect(messages(programOf("import { h } from './h.js'\nexport const z: number = h", answers, nodeFs))).toEqual([])
  })

  it('does not report a refused import of a helper file as a resolution', () => {
    const answers = { 'b.ts': "import { x } from '../secret.ts'\nexport const b: number = x" }
    const program = programOf("import { b } from './b.ts'\nexport const z = b", answers, nodeFs)
    expect(messages(program).join('\n')).toContain('Cannot find module')
  })

  it('gives the types of the type packages and the lib', () => {
    const code = [
      "import type { Script } from '@thrashplay/wishem-scripts'",
      'export const s: Script = {}',
      'export const m = new Map<string, number>()',
    ].join('\n')
    expect(messages(programOf(code, {}, nodeFs))).toEqual([])
  })

  it('resolves the relative imports and the reference directives of the packages', () => {
    const files = programOf(
      "import type { Script } from '@thrashplay/wishem-scripts'\nexport type S = Script",
      {},
      nodeFs,
    )
      .getSourceFiles()
      .map((file) => file.fileName)
    expect(files.some((name) => name.endsWith('/scripts/dist/types.d.ts'))).toBe(true)
    expect(files.some((name) => name.startsWith(realpathSync(LIB_FOLDER)) || name.startsWith(LIB_FOLDER))).toBe(true)
  })

  it('resolves a package that a package imports, and a relative import of a package', () => {
    const files = programOf(
      "import type { Script } from '@thrashplay/wishem-scripts'\nexport type S = Script",
      {},
      nodeFs,
    )
      .getSourceFiles()
      .map((file) => file.fileName)
    expect(files.some((name) => name.includes('/core/dist/'))).toBe(true)
  })

  it('reads no path out of the lib folder, the package folders, and the answers for a refused import', () => {
    const { fs, reads } = spyFs()
    const code = [
      "import fs from 'node:fs'",
      "import s from '../secret.ts'",
      "import h from '/etc/hostname'",
      "import o from 'lodash'",
      'export const all = [fs, s, h, o]',
    ].join('\n')
    programOf(code, {}, fs).getSemanticDiagnostics()
    const outside = reads.filter((path) => !path.startsWith(LIB_FOLDER))
    expect(outside).toEqual([])
  })

  it('reads no path out of the allowed folders for a reference directive and a type reference', () => {
    const { fs, reads } = spyFs()
    const code = [
      '/// <reference path="/etc/hostname" />',
      '/// <reference types="node" />',
      '/// <reference lib="dom" />',
      'export const a = 1',
    ].join('\n')
    const program = programOf(code, {}, fs)
    program.getSemanticDiagnostics()
    expect(reads.filter((path) => !path.startsWith(LIB_FOLDER))).toEqual([])
    expect(program.getSourceFiles().some((file) => file.fileName.endsWith('lib.dom.d.ts'))).toBe(false)
  })

  it('serves no file of the folder from the disk', () => {
    const { fs, reads } = spyFs()
    programOf("import { x } from './b.ts'\nexport const y = x", { 'b.ts': null }, fs).getSemanticDiagnostics()
    expect(reads.some((path) => path.startsWith(ROOT))).toBe(false)
  })
})

describe('the own packages of the host', () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  const setup = () => {
    const root = makeProject({ product: { dependencies: ['noise'] }, workbench: { dependencies: ['png'] } })
    roots.push(root)
    installPackage(root, 'product', 'noise')
    installPackage(root, 'workbench', 'png', 'typed', "export declare const secret: 'workbench-secret'\n")
    return root
  }

  const run = (root: string, specifier: string) => {
    const folder = join(root, 'product', 'scripts')
    const packages = scriptPackages(folder)
    const reads: string[] = []
    const fs: HostFs = { ...nodeFs, readFile: (path) => (reads.push(path), nodeFs.readFile(path)) }
    const session = createHostSession(fs)
    const file = join(folder, 'A.ts')
    const memory = new Map([[file, `import * as m from ${JSON.stringify(specifier)}\nexport const y: 1 = m\n`]])
    const host = createCheckHost({ kind: 'script', root, folder, memory, answers: new Map(), session, packages })
    const program = ts.createProgram({ rootNames: [file], options: compilerOptions('script'), host })
    program.getSemanticDiagnostics()
    return { program, reads, session }
  }

  const expectRefused = (root: string, specifier: string, secret: string) => {
    const { program, reads, session } = run(root, specifier)
    expect(program.getSourceFiles().filter((source) => source.fileName.includes(secret))).toEqual([])
    expect([...session.packageFolders].filter((folder) => folder.includes(secret))).toEqual([])
    expect(reads.filter((path) => path.includes(secret))).toEqual([])
  }

  it('resolves a package of the own side', () => {
    const root = setup()
    const { program } = run(root, 'noise')
    expect(program.getSourceFiles().some((source) => source.fileName.endsWith('noise/index.d.ts'))).toBe(true)
  })

  it('refuses a specifier that leaves its package for a package of the other side', () => {
    const root = setup()
    expectRefused(root, 'noise/../../../workbench/node_modules/png/index', 'png')
  })

  it('refuses a specifier that leaves its package for a file outside the root', () => {
    const root = setup()
    const outside = mkdtempSync(join(tmpdir(), 'wishem-outside-'))
    roots.push(outside)
    writeFileSync(join(outside, 'package.json'), '{"name":"outside"}')
    writeFileSync(join(outside, 'secret.d.ts'), "export declare const secret: 'outside-secret'\n")
    const up = relative(join(root, 'product', 'node_modules', 'noise'), join(outside, 'secret'))
    expectRefused(root, `noise/${up}`, 'secret')
  })

  it('refuses a link inside a package that leads to a package of the other side', () => {
    const root = setup()
    const store = join(root, 'node_modules', '.pnpm', 'noise@1.0.0', 'node_modules', 'noise')
    symlinkSync(join(root, 'node_modules', '.pnpm', 'png@1.0.0', 'node_modules', 'png'), join(store, 'link_png'), 'dir')
    expectRefused(root, 'noise/link_png/index', 'png')
  })

  const slotModules = (root: string, slot: string) => join(root, 'node_modules', '.pnpm', slot, 'node_modules')

  it('refuses a package outside the project that a package of the side imports', () => {
    const outer = mkdtempSync(join(tmpdir(), 'wishem-outer-'))
    roots.push(outer)
    const root = makeProject({ product: { dependencies: ['noise'] } }, outer)
    roots.push(root)
    installPackage(root, 'product', 'noise', 'typed', "export { key } from 'zsecret'\n")
    mkdirSync(join(outer, 'node_modules', 'zsecret'), { recursive: true })
    writeFileSync(join(outer, 'node_modules', 'zsecret', 'package.json'), '{"name":"zsecret","types":"index.d.ts"}')
    writeFileSync(join(outer, 'node_modules', 'zsecret', 'index.d.ts'), "export declare const key: 'outer-secret'\n")
    const { program, reads, session } = run(root, 'noise')
    expect(
      program
        .getSourceFiles()
        .map((source) => source.fileName)
        .filter((name) => name.includes('zsecret')),
    ).toEqual([])
    expect([...session.packageFolders].filter((folder) => folder.includes('zsecret'))).toEqual([])
    expect(reads.filter((path) => path.endsWith('zsecret/index.d.ts'))).toEqual([])
  })

  it('refuses a package of the other side that a package of the side reaches outside its own folder', () => {
    const root = makeProject({ product: { dependencies: ['noise'] }, workbench: { dependencies: ['png'] } })
    roots.push(root)
    installPackage(root, 'product', 'noise', 'typed', "export { secret } from 'png'\n")
    installPackage(root, 'workbench', 'png', 'typed', "export declare const secret: 'workbench-secret'\n")
    const hidden = join(root, 'node_modules', '.pnpm', 'node_modules')
    mkdirSync(hidden, { recursive: true })
    symlinkSync(join(slotModules(root, 'png@1.0.0'), 'png'), join(hidden, 'png'), 'dir')
    const { program, session } = run(root, 'noise')
    expect(
      program
        .getSourceFiles()
        .map((source) => source.fileName)
        .filter((name) => name.includes('png')),
    ).toEqual([])
    expect([...session.packageFolders].filter((folder) => folder.includes('png'))).toEqual([])
  })

  it('resolves a package that a package of the side declares', () => {
    const root = makeProject({ product: { dependencies: ['noise'] } })
    roots.push(root)
    installPackage(root, 'product', 'noise', 'typed', "export { secret } from 'png'\n")
    installPackage(root, 'product', 'png', 'typed', "export declare const secret: 'declared'\n")
    symlinkSync(join(slotModules(root, 'png@1.0.0'), 'png'), join(slotModules(root, 'noise@1.0.0'), 'png'), 'dir')
    const { program } = run(root, 'noise')
    expect(program.getSourceFiles().some((source) => source.fileName.endsWith('png/index.d.ts'))).toBe(true)
  })

  it('resolves no package that has the name of a Node.js module', () => {
    const root = makeProject({ product: { dependencies: ['fs'] } })
    roots.push(root)
    installPackage(root, 'product', 'fs', 'typed', "export declare const secret: 'fs-package'\n")
    for (const specifier of ['fs', 'node:fs']) {
      const { program, session } = run(root, specifier)
      expect(
        program
          .getSourceFiles()
          .map((source) => source.fileName)
          .filter((name) => name.includes('/fs@')),
      ).toEqual([])
      expect([...session.packageFolders].filter((folder) => folder.includes('/fs@'))).toEqual([])
    }
  })

  it('registers a package folder only when its path has a node_modules segment', () => {
    const root = setup()
    const model = join(root, 'product', 'model')
    mkdirSync(model, { recursive: true })
    writeFileSync(join(model, 'package.json'), '{"name":"noise","types":"index.d.ts"}')
    writeFileSync(join(model, 'index.d.ts'), "export declare const secret: 'model-secret'\n")
    const link = join(root, 'product', 'node_modules', 'noise')
    unlinkSync(link)
    symlinkSync(model, link, 'dir')
    const { program, reads, session } = run(root, 'noise')
    expect(program.getSourceFiles().filter((source) => source.fileName.includes('product/model'))).toEqual([])
    expect([...session.packageFolders].filter((folder) => folder.includes('product/model'))).toEqual([])
    expect(reads.filter((path) => path.includes('product/model/index.d.ts'))).toEqual([])
  })
})
