import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { compilerOptions, createCheckHost, createHostSession, nodeFs, type HostFs } from './host.js'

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
