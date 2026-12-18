// @vitest-environment node
import { cpSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCodeChecker } from '@thrashplay/wishem-agent'
import type { CodeChecker } from '@thrashplay/wishem-agent'
import {
  attachProblemList,
  codeInputs,
  createCode,
  createProblems,
  createStore,
  isCodeFileName,
} from '@thrashplay/wishem-core'
import type { CodePart, CodeRole, ProblemsPart, ProductProblem } from '@thrashplay/wishem-core'
import { PRODUCT_CODE_ID, PRODUCT_ID, readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { CHECK_PROBLEMS_KEY, startCodeCheckProblems, type CodeCheckProblems } from '../scripts/code-check-problems.ts'
import { untilGone } from './test/process-gone.ts'
import { SLOW_TYPES } from './test/slow-types.ts'

const FIXTURE = join(import.meta.dirname, '..', 'tests', 'fixtures', 'code-check')
/**
 * The first pass of four files takes about 2 s.
 */
const FIRST_PASS_MS = 20_000
/**
 * One check after a change takes about 3 s.
 */
const CHANGE_MS = 12_000
/**
 * A check that hits the time limit of 2 s takes about 5 s.
 */
const LIMIT_MS = 15_000
const TIMEOUT = 60_000
const TIME_LIMIT_MS = 2000

const COLOR_ERROR = [
  "import type { Handlers } from './Color.script.gen.js'",
  '',
  'export default {',
  "  'time/advance': () => ({ color: 7 }),",
  '} satisfies Handlers',
  '',
].join('\n')

interface Rig {
  hub: Hub
  form: Port
  source: CodeCheckProblems
  folder: string
  part: () => ProblemsPart
}

let base: string | undefined
let current: Rig | undefined
let checker: CodeChecker | undefined
const pids: number[] = []

const readRole = (folder: string, role: CodeRole): CodePart =>
  Object.fromEntries(
    readdirSync(join(folder, role))
      .filter((name) => isCodeFileName(role, name))
      .map((name) => [`${role}/${name}`, readFileSync(join(folder, role, name), 'utf8')]),
  )

const start = async (): Promise<Rig> => {
  base = mkdtempSync(join(tmpdir(), 'code-check-process-'))
  const folder = join(base, 'product')
  cpSync(FIXTURE, folder, { recursive: true })
  const loaded = await readModelFolder(join(folder, 'model'))
  const hub = createHub({
    subsystems: [
      createStore({ id: PRODUCT_ID, model: loaded.data }),
      createCode({ id: PRODUCT_CODE_ID, files: { ...readRole(folder, 'scripts'), ...readRole(folder, 'views') } }),
      createProblems(),
    ],
    checkpointInterval: 50,
    recordLimit: 1000,
  })
  const list = attachProblemList(hub)
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  checker = createCodeChecker({
    timeoutMs: TIME_LIMIT_MS,
    onStarted: (pid) => {
      pids.push(pid)
    },
  })
  const source = startCodeCheckProblems({
    hub,
    list,
    checker,
    folders: { scripts: join(folder, 'scripts'), views: join(folder, 'views') },
  })
  current = { hub, form, source, folder, part: () => hub.read().problems as ProblemsPart }
  source.start()
  return current
}

afterEach(async () => {
  try {
    await current?.source.close()
    await checker?.close()
    for (const pid of pids) {
      await untilGone(pid, 20_000)
    }
  } finally {
    pids.length = 0
    current = undefined
    checker = undefined
    if (base !== undefined) {
      rmSync(base, { recursive: true, force: true })
      base = undefined
    }
  }
})

const idleWithin = async (source: CodeCheckProblems, ms: number): Promise<void> => {
  let timer: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      source.idle(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`timeout: the code check did not end in ${String(ms)} ms`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const save = (rig: Rig, files: Record<string, string>) => rig.form.submit(codeInputs(PRODUCT_CODE_ID).setFiles(files))

const rows = (rig: Rig): readonly ProductProblem[] => rig.part()[CHECK_PROBLEMS_KEY] ?? []

const holdsNoFolder = (rig: Rig): void => {
  const text = JSON.stringify(rig.part())
  expect(text).not.toContain(rig.folder)
  expect(text).not.toContain(realpathSync(rig.folder))
}

describe('the code check with a real checker', () => {
  it(
    'checks the files of the fixture with no row, and gives a type error and then the time limit of a file',
    async () => {
      const rig = await start()
      await idleWithin(rig.source, FIRST_PASS_MS)
      expect(rows(rig)).toEqual([])

      await save(rig, { 'scripts/Color.ts': COLOR_ERROR })
      await idleWithin(rig.source, CHANGE_MS)
      expect(rows(rig)).toMatchObject([
        { severity: 'error', source: 'script', file: 'Color.ts', line: 4, thing: { script: 'Color' } },
      ])
      expect(rows(rig)[0]?.message).toMatch(/^TS2322 /)

      const count = readFileSync(join(rig.folder, 'scripts', 'Count.ts'), 'utf8')
      await save(rig, { 'scripts/Count.ts': `${count}\n${SLOW_TYPES}` })
      await idleWithin(rig.source, LIMIT_MS)
      const shown = rows(rig)
      expect(shown.map((row) => [row.severity, row.file])).toEqual([
        ['error', 'Color.ts'],
        ['message', 'Count.ts'],
      ])
      expect(shown[1]?.message).toMatch(/did not end in 2 seconds/)
      expect(shown[1]?.thing).toMatchObject({ kind: 'script', script: 'Count' })
      holdsNoFolder(rig)
      expect(pids.length).toBeGreaterThan(0)
    },
    TIMEOUT,
  )

  it(
    'gives 50 rows and the row of the rest for 60 type errors of a file',
    async () => {
      const rig = await start()
      await idleWithin(rig.source, FIRST_PASS_MS)
      const count = readFileSync(join(rig.folder, 'scripts', 'Count.ts'), 'utf8')
      const errors = Array.from(
        { length: 60 },
        (_, index) => `export const e${String(index)}: string = ${String(index)}`,
      )
      await save(rig, { 'scripts/Count.ts': `${count}\n${errors.join('\n')}\n` })
      await idleWithin(rig.source, CHANGE_MS)
      const shown = rows(rig)
      expect(shown.filter((row) => row.severity === 'error')).toHaveLength(50)
      expect(shown.at(-1)).toMatchObject({
        severity: 'message',
        file: 'Count.ts',
        message: '10 more problems of Count.ts are not shown.',
      })
      expect(shown).toHaveLength(51)
      holdsNoFolder(rig)
      expect(pids.length).toBeGreaterThan(0)
    },
    TIMEOUT,
  )
})
