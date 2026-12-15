import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/**
 * The recorder and the replay child run the built packages (`dist/`): build `update` and `construct-manager` first.
 */
const RECORD = fileURLToPath(new URL('./fixtures/record-code.mjs', import.meta.url))
const REPLAY = fileURLToPath(new URL('./fixtures/replay-record.mjs', import.meta.url))
const STAGES = fileURLToPath(new URL('../../image-pipeline/stages', import.meta.url))

// A child takes about 1 to 2 seconds in CI. The limit of a child is more than 3 times that, and shorter than the test limit.
const CHILD_LIMIT_MS = 30_000
const TEST_LIMIT_MS = 90_000

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const SIDECAR = JSON.stringify({ componentType: THING, props: { count: COUNT } })

const thing = (by: number): string =>
  `export default { 'time/advance': ({ count }) => ({ count: (count ?? 0) + ${String(by)} }) }\n`

const filesOf = (by: number): Record<string, string> => ({
  'scripts/Thing.script.json': SIDECAR,
  'scripts/Thing.ts': thing(by),
})

type Parts = Record<string, unknown>
interface Recorded {
  record: { start: { seq: number; state: Parts }; inputs: unknown[] }
  parts: Parts
  marks: Record<string, number>
}
interface Replayed {
  latest: number
  versions: Record<string, string | null>
  scripts: Record<string, string[] | null>
  parts?: Parts
  error?: { seq: number; messages: string[] }
}

const NOT_LOADED = (version: number) => `The version ${String(version)} of the scripts is not loaded in this process.`
const OTHER_CODE = (version: number) =>
  `The version ${String(version)} of the scripts in this process is not the version of the record.`

describe('recordedLibrary in a new process', () => {
  let specs = ''
  let temporary = ''
  const children = new Set<ChildProcess>()

  beforeEach(async () => {
    specs = await mkdtemp(join(tmpdir(), 'wishem-recorded-specs-'))
    temporary = await mkdtemp(join(tmpdir(), 'wishem-recorded-tmp-'))
  })

  afterEach(async () => {
    for (const child of children) {
      child.kill('SIGKILL')
    }
    children.clear()
    const left = await readdir(temporary)
    await rm(specs, { recursive: true, force: true })
    await rm(temporary, { recursive: true, force: true })
    expect(left).toEqual([])
  })

  /**
   * Runs a child program with a spec. Its temporary folder is `temporary`.
   */
  const run = async <T>(program: string, spec: unknown): Promise<T> => {
    const file = join(specs, `spec-${String(children.size)}-${String(Date.now())}-${String(Math.random())}.json`)
    await writeFile(file, JSON.stringify(spec))
    const child = spawn(process.execPath, [program, file], {
      env: { ...process.env, TMPDIR: temporary },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    children.add(child)
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      err += chunk.toString()
    })
    const code = await new Promise<number | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        reject(new Error(`The child ${program} did not end in ${String(CHILD_LIMIT_MS)} ms.`))
      }, CHILD_LIMIT_MS)
      child.on('error', reject)
      child.on('close', (status) => {
        clearTimeout(timer)
        resolve(status)
      })
    })
    children.delete(child)
    if (code !== 0) {
      throw new Error(`The child ${program} ended with ${String(code)}: ${err}`)
    }
    return JSON.parse(out) as T
  }

  const record = (spec: Record<string, unknown>) =>
    run<Recorded>(RECORD, { codePart: 'code', checkpointInterval: 1000, recordLimit: 100000, ...spec })
  const replay = (spec: Record<string, unknown>) => run<Replayed>(REPLAY, spec)
  const sameParts = (replayed: Replayed, recorded: Recorded) => {
    for (const id of ['store', 'update', 'code', 'time']) {
      expect(replayed.parts?.[id]).toEqual(recorded.parts[id])
    }
  }

  it(
    'gives the parts of the first hub after a reload and a rewind to a different version',
    async () => {
      const first = await record({
        files: filesOf(1),
        steps: [
          { op: 'tick' },
          { op: 'tick' },
          { op: 'mark', name: 'before' },
          { op: 'edit', files: filesOf(10) },
          { op: 'tick' },
          { op: 'tick' },
          { op: 'rewind', to: 'before' },
          { op: 'tick' },
        ],
      })
      const update = first.parts.update as { version: number }
      expect(update.version).toBe(1)
      const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, first)
      expect(replayed.latest).toBe(2)
    },
    TEST_LIMIT_MS,
  )

  it(
    'gives the versions of a record of a process with a built-in scripts folder, with its scripts',
    async () => {
      const first = await record({
        files: filesOf(1),
        builtInScripts: STAGES,
        steps: [{ op: 'tick' }, { op: 'edit', files: filesOf(10) }, { op: 'tick' }],
      })
      const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code', builtInScripts: STAGES })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, first)
      const stageNames = (await readdir(STAGES))
        .filter((name) => name.endsWith('.script.json'))
        .map((name) => name.slice(0, -'.script.json'.length))
      const names = [...stageNames, 'Thing'].sort()
      expect(replayed.scripts).toEqual({ '1': names, '2': names })
    },
    TEST_LIMIT_MS,
  )

  it(
    'replays a rewind forward to the code that a rewind undid',
    async () => {
      const first = await record({
        files: filesOf(1),
        steps: [
          { op: 'tick' },
          { op: 'edit', files: filesOf(10) },
          { op: 'tick' },
          { op: 'mark', name: 'late' },
          { op: 'rewind', to: 2 },
          { op: 'rewind', to: 'late' },
          { op: 'tick' },
        ],
      })
      const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
      sameParts(replayed, first)
      expect((first.parts.update as { version: number }).version).toBe(2)
    },
    TEST_LIMIT_MS,
  )

  it(
    'gives the count of a product record with ticks before and after a reload',
    async () => {
      const workbench = await record({
        codePart: 'product-code',
        files: filesOf(1),
        steps: [{ op: 'edit', files: filesOf(10) }],
      })
      const product = await run<Recorded>(RECORD, {
        files: filesOf(1),
        steps: [{ op: 'tick' }, { op: 'tick' }, { op: 'edit', files: filesOf(10) }, { op: 'tick' }, { op: 'tick' }],
      })
      const replayed = await replay({ record: product.record, code: workbench.record, part: 'product-code' })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, product)
      const fields = (parts: Parts) =>
        (parts.store as { entities: { components: { fields: Record<string, number> }[] }[] }).entities[0]?.components[0]
          ?.fields
      expect(fields(product.parts)[COUNT]).toBe(22)
      expect(fields(replayed.parts as Parts)[COUNT]).toBe(22)
    },
    TEST_LIMIT_MS,
  )

  it(
    'follows a helper file that changes between two versions',
    async () => {
      const files = (step: number): Record<string, string> => ({
        'scripts/Thing.script.json': SIDECAR,
        'scripts/Thing.ts': `import { step } from './helper.ts'\nexport default { 'time/advance': ({ count }) => ({ count: (count ?? 0) + step }) }\n`,
        'scripts/helper.ts': `export const step = ${String(step)}\n`,
      })
      const first = await record({
        files: files(1),
        steps: [
          { op: 'tick' },
          { op: 'edit', files: { 'scripts/helper.ts': files(7)['scripts/helper.ts'] } },
          { op: 'tick' },
        ],
      })
      const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, first)
      const count = (first.parts.store as { entities: { components: { fields: Record<string, number> }[] }[] })
        .entities[0]?.components[0]?.fields[COUNT]
      expect(count).toBe(8)
    },
    TEST_LIMIT_MS,
  )

  it(
    'follows a script that a later version removes',
    async () => {
      const extra = {
        'scripts/Extra.script.json': JSON.stringify({
          componentType: 'ct_22222222-2222-4222-8222-222222222222',
          props: {},
        }),
        'scripts/Extra.ts': `export default { 'time/advance': () => undefined }\n`,
      }
      const first = await record({
        files: { ...filesOf(1), ...extra },
        steps: [
          { op: 'tick' },
          { op: 'edit', files: { 'scripts/Extra.script.json': null, 'scripts/Extra.ts': null } },
          { op: 'tick' },
        ],
      })
      const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, first)
    },
    TEST_LIMIT_MS,
  )

  it(
    'replays a trimmed record whose first version is 3',
    async () => {
      const first = await record({
        files: filesOf(1),
        checkpointInterval: 2,
        recordLimit: 6,
        steps: [
          { op: 'edit', files: filesOf(10) },
          { op: 'edit', files: filesOf(100) },
          ...Array.from({ length: 10 }, () => ({ op: 'tick' })),
        ],
      })
      expect((first.record.start.state.update as { version: number }).version).toBe(3)
      expect(first.record.start.seq).toBeGreaterThan(5)
      const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, first)
      expect(Object.keys(replayed.versions).map(Number)).toEqual([1, 2, 3])
      expect(replayed.versions['1']).toBe('')
      expect(replayed.versions['2']).toBeNull()
      expect(replayed.versions['3']).toBe((first.parts.update as { digest: string }).digest)
    },
    TEST_LIMIT_MS,
  )

  it(
    'replays a record with no script',
    async () => {
      const first = await run<Recorded>(RECORD, { library: 'none', files: {}, steps: [{ op: 'tick' }, { op: 'tick' }] })
      const replayed = await replay({ record: first.record, part: 'code' })
      expect(replayed.error).toBeUndefined()
      sameParts(replayed, first)
      expect(replayed.versions).toEqual({ '1': '' })
    },
    TEST_LIMIT_MS,
  )

  describe('a version that cannot load', () => {
    const importing = (text: string): Record<string, string> => ({
      'scripts/Thing.script.json': SIDECAR,
      'scripts/Thing.ts': text,
    })
    const cases = [
      {
        name: 'an import of ./lib/x.ts of a sub-folder',
        files: importing(
          `import { by } from './lib/x.ts'\nexport default { 'time/advance': ({ count }) => ({ count: (count ?? 0) + by }) }\n`,
        ),
        extra: { 'lib/x.ts': 'export const by = 3\n' },
      },
      {
        name: 'an import of a package that does not exist in the replay',
        files: importing(
          `import { by } from 'wishem-fake-package'\nexport default { 'time/advance': ({ count }) => ({ count: (count ?? 0) + by }) }\n`,
        ),
        extra: {
          'node_modules/wishem-fake-package/package.json': JSON.stringify({
            name: 'wishem-fake-package',
            type: 'module',
            exports: './index.js',
          }),
          'node_modules/wishem-fake-package/index.js': 'export const by = 5\n',
        },
      },
    ]
    for (const { name, files, extra } of cases) {
      it(
        `gives no set for the version with ${name}, and the error of a version that is not loaded`,
        async () => {
          const first = await record({
            files: filesOf(1),
            steps: [{ op: 'tick' }, { op: 'edit', files, extra }, { op: 'edit', files: filesOf(100) }, { op: 'tick' }],
          })
          const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
          const digest = (first.parts.update as { digest: string }).digest
          expect(replayed.latest).toBe(3)
          expect(replayed.versions['1']).not.toBeNull()
          expect(replayed.versions['2']).toBeNull()
          expect(replayed.versions['3']).toBe(digest)
          expect(replayed.error?.messages).toEqual([NOT_LOADED(2)])
        },
        TEST_LIMIT_MS,
      )

      it(
        `runs the other versions of a trimmed record when the version with ${name} is before its start`,
        async () => {
          const first = await record({
            files: filesOf(1),
            checkpointInterval: 2,
            recordLimit: 6,
            steps: [
              { op: 'edit', files, extra },
              { op: 'edit', files: filesOf(100) },
              ...Array.from({ length: 10 }, () => ({ op: 'tick' })),
            ],
          })
          expect((first.record.start.state.update as { version: number }).version).toBe(3)
          const replayed = await replay({ record: first.record, part: 'code', hubCode: 'code' })
          expect(replayed.error).toBeUndefined()
          sameParts(replayed, first)
          expect(replayed.versions['2']).toBeNull()
        },
        TEST_LIMIT_MS,
      )
    }
  })

  describe('a digest that no code of the record has', () => {
    it(
      'gives the error of another version 1 at the first input',
      async () => {
        const first = await record({ files: filesOf(1), steps: [{ op: 'tick' }] })
        const other = await record({ files: filesOf(2), steps: [] })
        const replayed = await replay({ record: first.record, code: other.record, part: 'code', hubCode: 'code' })
        expect(replayed.error?.seq).toBe(1)
        expect(replayed.error?.messages).toEqual([OTHER_CODE(1)])
        expect(replayed.versions).toEqual({ '1': '' })
      },
      TEST_LIMIT_MS,
    )

    it(
      'gives the error of a version 2 that is not loaded at the reload, and runs no code of a different version',
      async () => {
        const first = await record({
          files: filesOf(1),
          steps: [{ op: 'tick' }, { op: 'edit', files: filesOf(10) }, { op: 'tick' }],
        })
        const other = await record({ files: filesOf(1), steps: [{ op: 'tick' }] })
        const replayed = await replay({ record: first.record, code: other.record, part: 'code', hubCode: 'code' })
        const reload = first.record.inputs.findIndex((input) => (input as { type: string }).type === 'update/reload')
        expect(replayed.error?.seq).toBe((first.record.inputs[reload] as { seq: number }).seq)
        expect(replayed.error?.messages).toEqual([NOT_LOADED(2)])
        expect(replayed.parts).toBeUndefined()
        expect(replayed.latest).toBe(1)
      },
      TEST_LIMIT_MS,
    )
  })
})
