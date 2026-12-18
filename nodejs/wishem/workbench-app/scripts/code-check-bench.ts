// Times the first pass of the code check on a product of N scripts and N views. Usage: node code-check-bench.ts [--count n]
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { createCodeChecker } from '@thrashplay/wishem-agent'
import type { CodeChecker } from '@thrashplay/wishem-agent'
import { attachProblemList, createCode, createProblems, createStore, isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole, ProblemsPart } from '@thrashplay/wishem-core'
import { PRODUCT_CODE_ID, PRODUCT_ID, readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import { CHECK_PROBLEMS_KEY, startCodeCheckProblems } from './code-check-problems.ts'

const FIXTURE = join(import.meta.dirname, '..', 'tests', 'fixtures', 'code-check')
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const TYPE_LIMIT_MS = 10_000
const IDLE_MS = 400_000

const typeId = (index: number): string => `ct_00000000-0000-4000-8000-${String(index).padStart(12, '0')}`

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

const mb = (bytes: number): number => Math.round((bytes / 1024 / 1024) * 10) / 10

const peakMb = (pid: number): number | undefined => {
  try {
    const match = /^VmHWM:\s+(\d+) kB/m.exec(readFileSync(`/proc/${String(pid)}/status`, 'utf8'))
    return match?.[1] === undefined ? undefined : Math.round((Number(match[1]) / 1024) * 10) / 10
  } catch {
    return undefined
  }
}

const readRole = (folder: string, role: CodeRole): CodePart =>
  Object.fromEntries(
    readdirSync(join(folder, role))
      .filter((name) => isCodeFileName(role, name))
      .map((name) => [`${role}/${name}`, readFileSync(join(folder, role, name), 'utf8')]),
  )

// Writes the product: copies of Count (script and view) with a new name and a new component type each.
const writeProduct = (folder: string, count: number): void => {
  cpSync(join(FIXTURE, 'model'), join(folder, 'model'), { recursive: true })
  mkdirSync(join(folder, 'scripts'))
  mkdirSync(join(folder, 'views'))
  const read = (path: string) => readFileSync(join(FIXTURE, path), 'utf8')
  const definition = read(`model/definitions/${COUNTER}.json`)
  for (let index = 0; index < count; index++) {
    const name = `Count${String(index).padStart(2, '0')}`
    const id = typeId(index)
    const swap = (text: string) => text.replaceAll(COUNTER, id).replaceAll('Count.script', `${name}.script`)
    writeFileSync(join(folder, 'model', 'definitions', `${id}.json`), swap(definition))
    writeFileSync(join(folder, 'scripts', `${name}.ts`), swap(read('scripts/Count.ts')))
    writeFileSync(join(folder, 'scripts', `${name}.script.json`), swap(read('scripts/Count.script.json')))
    writeFileSync(join(folder, 'scripts', `${name}.script.gen.ts`), swap(read('scripts/Count.script.gen.ts')))
    writeFileSync(join(folder, 'views', `${name}.tsx`), swap(read('views/Count.tsx')).replaceAll('Count', name))
    writeFileSync(join(folder, 'views', `${name}.view.json`), swap(read('views/Count.view.json')))
  }
}

const run = async (count: number): Promise<void> => {
  const base = mkdtempSync(join(tmpdir(), 'code-check-bench-'))
  let checker: CodeChecker | undefined
  let source: ReturnType<typeof startCodeCheckProblems> | undefined
  try {
    const folder = join(base, 'product')
    writeProduct(folder, count)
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
    hub.start()
    const pids: number[] = []
    checker = createCodeChecker({
      timeoutMs: TYPE_LIMIT_MS,
      onStarted: (pid) => {
        pids.push(pid)
      },
    })
    const starts: number[] = []
    source = startCodeCheckProblems({
      hub,
      list,
      checker,
      folders: { scripts: join(folder, 'scripts'), views: join(folder, 'views') },
      testLog: () => {
        starts.push(performance.now())
      },
    })
    const rssBefore = process.memoryUsage().rss
    const begin = performance.now()
    source.start()
    let timer: NodeJS.Timeout | undefined
    try {
      await Promise.race([
        source.idle(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`the first pass did not end in ${String(IDLE_MS)} ms`))
          }, IDLE_MS)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
    const end = performance.now()
    const peaks = pids.map(peakMb).filter((value): value is number => value !== undefined)
    const rssAfter = process.memoryUsage().rss
    const durations = starts.map((start, index) => (starts[index + 1] ?? end) - start)
    const rows = (hub.read().problems as ProblemsPart)[CHECK_PROBLEMS_KEY] ?? []
    console.log(
      JSON.stringify({
        files: count * 2,
        checks: starts.length,
        rows: rows.length,
        firstPassMs: Math.round(end - begin),
        perFileMs: { median: Math.round(median(durations)), max: Math.round(Math.max(...durations)) },
        checkProcessPeakMb: peaks.length === 0 ? null : Math.max(...peaks),
        benchRssMb: { before: mb(rssBefore), after: mb(rssAfter) },
      }),
    )
    if (rows.length > 0) {
      throw new Error(`the first pass gave ${String(rows.length)} rows`)
    }
  } finally {
    await source?.close()
    await checker?.close()
    rmSync(base, { recursive: true, force: true })
  }
}

const { values } = parseArgs({ options: { count: { type: 'string', default: '20' } }, strict: true })
const count = Number(values.count)
if (!Number.isInteger(count) || count < 1) {
  console.error('code-check-bench: --count is a whole number of 1 or more')
  process.exit(2)
}
run(count).then(
  () => {
    process.exit(0)
  },
  (error: unknown) => {
    console.error(`code-check-bench: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  },
)
