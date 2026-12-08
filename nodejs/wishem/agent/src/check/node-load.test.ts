import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { startCheck } from './check-program.js'
import type { CodeProblem } from './problems.js'

// The load of Node.js is the reference for the files that the check reads.
const run = promisify(execFile)
const major = Number(process.versions.node.split('.')[0])
const CHILD = join(dirname(fileURLToPath(import.meta.url)), 'load-scripts.child.ts')
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const SIDECAR = JSON.stringify({ componentType: COLOR, props: {} })
const definition = { id: COLOR, label: 'Color', fields: [] } as unknown as ComponentTypeDefinition

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

/**
 * True when the load of the scripts folder prints `LOADED`.
 */
const nodeLoads = async (files: Record<string, string>): Promise<boolean> => {
  const base = await mkdtemp(join(tmpdir(), 'wishem-node-load-'))
  folders.push(base)
  const folder = join(base, 'scripts')
  const all = { 'A.script.json': JSON.stringify({ componentType: 'ct_x', props: {} }), ...files }
  for (const [path, text] of Object.entries(all)) {
    await mkdir(dirname(join(folder, path)), { recursive: true })
    await writeFile(join(folder, path), text)
  }
  const { stdout } = await run(process.execPath, [CHILD, folder], { timeout: 60_000, killSignal: 'SIGKILL' })
  return stdout.includes('LOADED')
}

const checkProblems = (files: Record<string, string>): readonly CodeProblem[] => {
  const folder = '/virtual/project/scripts'
  const running = startCheck({
    kind: 'script',
    name: 'A',
    code: files['A.ts'] ?? '',
    sidecar: SIDECAR,
    definitions: [definition],
    folder,
    root: folder,
    others: [],
  })
  for (let round = 0; round < 40; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    running.give(Object.fromEntries(needs.map((path) => [path, Object.hasOwn(files, path) ? files[path] : null])))
  }
  return running.run().problems
}

const ESM = "import 'node:fs'\nconsole.log('LOADED')\n"
const CJS = "require('node:fs')\nconsole.log('LOADED')\n"
const DECOY = 'export {}\n'
const entry = (line: string) => `${line}\nexport default {}\n`
const viaCjs = (specifier: string) => ({
  'A.ts': entry("import './h.cjs'"),
  'h.cjs': `require(${JSON.stringify(specifier)})\n`,
  'h.cjs.ts': DECOY,
})

interface Case {
  title: string
  files: Record<string, string>
  /**
   * The file with the problem, and a part of its message.
   */
  problem: [file: string, message: string]
}

const MODULE = 'node:fs'
const OUT = 'is out of the folder'

const CASES: Case[] = [
  {
    title: 'a js file beside a ts file',
    files: { 'A.ts': entry("import './k.js'"), 'k.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a js file beside a ts file, from a ts helper',
    files: { 'A.ts': entry("import './h.ts'"), 'h.ts': "export * from './k.js'\n", 'k.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a js file beside a ts file, from a js helper',
    files: { 'A.ts': entry("import './h.js'"), 'h.js': "import './k.js'\n", 'k.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a dynamic import with a template literal',
    files: { 'A.ts': entry('await import(`./k.js`)'), 'k.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a percent escape',
    files: { 'A.ts': entry("import './%6b.js'"), '%6b.js': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a query',
    files: { 'A.ts': entry("import './k.js?a'"), 'k.js?a.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a hash',
    files: { 'A.ts': entry("import './k.js#a'"), 'k.js#a.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a space at the end',
    files: { 'A.ts': entry("import './k.js '"), 'k.js .ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a tab in the path',
    files: { 'A.ts': entry("import './k\\t.js'"), 'k\t.ts': DECOY, 'k.js': ESM },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a backslash in the path',
    files: { 'A.ts': entry("import './s\\\\k.js'"), 's/k.ts': DECOY, 's/k.js': ESM },
    problem: ['s/k.js', MODULE],
  },
  {
    title: 'a cjs file beside a ts file',
    files: { 'A.ts': entry("import './h.ts'"), 'h.ts': "import './k.cjs'\n", 'k.cjs.ts': DECOY, 'k.cjs': CJS },
    problem: ['k.cjs', MODULE],
  },
  {
    title: 'a file with no extension beside a ts file',
    files: { 'A.ts': entry("import './h.ts'"), 'h.ts': "import './k'\n", 'k.ts': DECOY, k: ESM },
    problem: ['k', MODULE],
  },
  {
    title: 'a require of a path with no extension',
    files: { ...viaCjs('./k'), 'k.ts': DECOY, 'k.js': CJS },
    problem: ['k.js', MODULE],
  },
  {
    title: 'a require of an exact file',
    files: { ...viaCjs('./k'), 'k.ts': DECOY, 'k.js': DECOY, k: CJS },
    problem: ['k', MODULE],
  },
  {
    title: 'a require of a folder with a main',
    files: { ...viaCjs('./d'), 'd.ts': DECOY, 'd/package.json': '{"main":"m"}', 'd/m.js': CJS },
    problem: ['d/m.js', MODULE],
  },
  {
    title: 'a require of a folder with an index.js',
    files: { ...viaCjs('./d'), 'd.ts': DECOY, 'd/index.js': CJS },
    problem: ['d/index.js', MODULE],
  },
  {
    title: 'a require of a path with a percent sign',
    files: { ...viaCjs('./%6b.js'), 'k.js': DECOY, '%6b.js': CJS },
    problem: ['%6b.js', MODULE],
  },
  {
    title: 'a require of a file with another extension',
    files: { ...viaCjs('./k.txt'), 'k.txt.ts': DECOY, 'k.txt': CJS },
    problem: ['k.txt', MODULE],
  },
  {
    title: 'a cts file beside a ts file',
    files: { 'A.ts': entry("import './h.ts'"), 'h.ts': "import './k.cts'\n", 'k.cts.ts': DECOY, 'k.cts': CJS },
    problem: ['k.cts', "Cannot find name 'require'"],
  },
  {
    title: 'a ts file behind a percent escape',
    files: { 'A.ts': entry("import './%6b.ts'"), '%6b.ts': DECOY, 'k.ts': ESM },
    problem: ['k.ts', MODULE],
  },
  {
    title: 'a declaration file behind a percent escape',
    files: { 'A.ts': entry("import './k%2ed.ts'"), 'k%2ed.ts': DECOY, 'k.d.ts': "console.log('LOADED')\n" },
    problem: ['A.ts', 'The declaration file'],
  },
  {
    title: 'a wasm file beside a ts file',
    files: {
      'A.ts': entry("import './h.ts'"),
      'h.ts': "import './k.wasm'\nconsole.log('LOADED')\n",
      'k.wasm.ts': DECOY,
      'k.wasm': '\0asm\u0001\0\0\0',
    },
    problem: ['h.ts', 'The check cannot read'],
  },
  {
    title: 'encoded dots out of the folder',
    files: { 'A.ts': entry("import './%2e%2e/k.js'"), '%2e%2e/k.js': DECOY, '../k.js': ESM },
    problem: ['A.ts', OUT],
  },
  {
    title: 'a main out of the folder',
    files: { ...viaCjs('./d'), 'd.ts': DECOY, 'd/package.json': '{"main":"../../k.js"}', '../k.js': CJS },
    problem: ['h.cjs', OUT],
  },
]

describe.skipIf(major < 26)('the files that Node.js loads (Node.js 26)', () => {
  it.each(CASES)(
    'checks $title',
    async ({ files, problem: [file, message] }: Case) => {
      expect(await nodeLoads(files)).toBe(true)
      const found = checkProblems(files).filter((problem) => problem.file === file)
      expect(found.map((problem) => problem.message).join('\n')).toContain(message)
    },
    60_000,
  )

  it('does not read the twin of a type import', () => {
    const files = {
      'A.ts': entry("import type { V } from './k.js'"),
      'k.ts': 'export type V = 1\n',
      'k.js': ESM,
    }
    expect(checkProblems(files)).toEqual([])
  })
})
