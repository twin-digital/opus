// @vitest-environment node
// Steps 1 to 9 of "Step 1" of the test guide of the change 1642: the start script as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port, type RemoteLink } from '@thrashplay/wishem-hub'
import { alive, untilGone } from './test/process-gone.js'
import { SLOW_TYPES } from './test/slow-types.js'

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const workbenchModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'code-check')

// Expected: the start 3 s, the first pass 8 s, a check after a change 3 s, the stop 2 s. Each limit is 3 times or more.
const START_LIMIT_MS = 30_000
const FIRST_PASS_LIMIT_MS = 30_000
const CHANGE_LIMIT_MS = 10_000
const GONE_LIMIT_MS = 20_000
const STOP_LIMIT_MS = 15_000
const FIRST_PASS_END_LIMIT_MS = 20_000
const STEP_TIMEOUT = 60_000

const RUNS_TEXT = 'The code check of the scripts and the views runs.'
const COLOR_ERROR_LINE = "  'time/advance': () => ({ color: 7 }),"
const COLOR_TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'

interface Row {
  severity: string
  message: string
  source: string
  file?: string
  line?: number
  column?: number
  thing?: { label?: string }
}

interface SetPayload {
  key: string
  problems: Row[]
}

const until = async (check: () => boolean, describeState: () => string, ms: number) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

/**
 * The IDs of the children of a process whose command line holds `check/process`.
 */
const checkProcessesOf = (parent: number): number[] =>
  readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .flatMap((name) => {
      try {
        const stat = readFileSync(`/proc/${name}/stat`, 'utf8')
        const parentId = Number(
          stat
            .slice(stat.lastIndexOf(')') + 1)
            .trim()
            .split(' ')[1],
        )
        const command = readFileSync(`/proc/${name}/cmdline`, 'utf8')
        return parentId === parent && command.includes('check/process') ? [Number(name)] : []
      } catch {
        return []
      }
    })

describe('the test guide: a start with the code check of the product files', () => {
  let folder = ''
  let paths: string[] = []
  let product = ''
  let child: ChildProcess
  let output = ''
  let exit: Promise<number | null>
  let link: RemoteLink | undefined
  let port: Port
  const sets: SetPayload[] = []
  const seenKeys: string[][] = []
  const originals = new Map<string, string>()
  const seenChecks = new Set<number>()

  const at = (...names: string[]) => join(product, ...names)
  const read = (...names: string[]) => readFileSync(at(...names), 'utf8')

  // A temporary file outside the folders, and a rename.
  const save = (relative: string, text: string) => {
    writeFileSync(join(folder, 'save.tmp'), text)
    renameSync(join(folder, 'save.tmp'), at(relative))
  }

  const part = () => (port.read().problems ?? {}) as Record<string, Row[] | undefined>

  // Each read of the part checks that no text of it holds the temporary folder.
  const rows = (key: string): Row[] | undefined => {
    const current = part()
    const text = JSON.stringify(current)
    for (const path of paths) {
      expect(text).not.toContain(path)
    }
    return current[key]
  }
  const checkRows = (file?: string): Row[] =>
    (rows('check') ?? []).filter((row) => file === undefined || row.file === file)

  const untilRows = async (what: string, check: (rows: Row[]) => boolean, ms = CHANGE_LIMIT_MS) => {
    await until(
      () => check(rows('check') ?? []),
      () => `${what}: ${JSON.stringify(rows('check'))}`,
      ms,
    )
    return rows('check') ?? []
  }
  const untilNoFile = (file: string) => untilRows(`no row of ${file}`, (list) => list.every((row) => row.file !== file))

  // Each file that a step changes is restored, also when the step fails.
  const changing = async (relative: string, text: string, step: () => Promise<void>) => {
    const original = originals.get(relative) ?? read(relative)
    originals.set(relative, original)
    save(relative, text)
    try {
      await step()
    } finally {
      save(relative, original)
    }
  }

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-code-check-'))
    paths = [...new Set([folder, realpathSync(folder)])]
    product = join(folder, 'p')
    const model = join(folder, 'model')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(fixture, product, { recursive: true })
    mkdirSync(join(folder, 'views'))
    child = spawn(
      'node',
      [
        script,
        ...['--model', model, '--views', join(folder, 'views'), '--no-view-types'],
        ...['--port', '0', '--hub-port', '0', '--product', './p/model'],
        ...['--product-scripts', './p/scripts', '--product-views', './p/views'],
      ],
      {
        env: { ...process.env, INIT_CWD: folder, WISHEM_TEST_CODE_CHECK_LOG: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      },
    )
    child.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()))
    exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    await until(
      () => output.includes('wishem: workbench at') || child.exitCode !== null,
      () => output,
      START_LIMIT_MS,
    )
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(output)?.[1]
    if (address === undefined) {
      expect.fail(`the script stopped with no address:\n${output}`)
    }
    link = await openLink(await webSocketChannel(new WebSocket(address)), [{ id: 'guide-reader', kind: 'input' }])
    port = link.ports['guide-reader']
    const first = part()
    if (first.check !== undefined) {
      sets.push({ key: 'check', problems: first.check })
    }
    port.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'problems/set') {
        sets.push(event.input.payload as SetPayload)
        seenKeys.push(Object.keys(part()))
      }
    })
  }, START_LIMIT_MS * 2)

  afterAll(async () => {
    link?.close()
    const ids = [...seenChecks, ...checkProcessesOf(child.pid ?? 0)]
    if (child.exitCode === null && child.signalCode === null) {
      // The process group holds the script and each child that it started.
      try {
        process.kill(-(child.pid ?? 0), 'SIGKILL')
      } catch {
        // the group ended
      }
      await exit
    }
    for (const id of ids) {
      if (id > 1 && alive(id)) {
        process.kill(id, 'SIGKILL')
      }
    }
    rmSync(folder, { recursive: true, force: true })
    for (const id of ids) {
      expect(alive(id)).toBe(false)
    }
  })

  it(
    'does the step 1: the start prints the page address, and the first pass shows the running row',
    {
      timeout: STEP_TIMEOUT,
    },
    async () => {
      expect(output).toContain('wishem: workbench at')
      await until(
        () => sets.some((set) => set.key === 'check'),
        () => `no set of the key check: ${output}`,
        FIRST_PASS_LIMIT_MS,
      )
      const firstSet = sets.find((set) => set.key === 'check')
      expect(firstSet?.problems).toEqual([{ severity: 'message', source: 'script', message: RUNS_TEXT }])
      await until(
        () => rows('check') === undefined,
        () => JSON.stringify(rows('check')),
        FIRST_PASS_END_LIMIT_MS,
      )
    },
  )

  it('does the steps 2 and 3: a type error of a script, and the repair', { timeout: STEP_TIMEOUT }, async () => {
    const lines = read('scripts', 'Color.ts').split('\n')
    lines[6] = COLOR_ERROR_LINE
    await changing('scripts/Color.ts', lines.join('\n'), async () => {
      const found = await untilRows('the row of Color.ts', (list) => list.some((row) => row.file === 'Color.ts'))
      expect(found).toHaveLength(1)
      expect(found[0]).toMatchObject({
        severity: 'error',
        source: 'script',
        file: 'Color.ts',
        line: 7,
        thing: { label: 'Script Color · Color' },
      })
      expect(typeof found[0]?.column).toBe('number')
      expect(found[0]?.message).toMatch(/^TS2322 /)
      const started = await port.submit(constructInputs.start('play'))
      expect(started.ok).toBe(true)
      await until(
        () => (port.read().constructs as ConstructList).constructs.play.status === 'running',
        () => JSON.stringify(port.read().constructs),
        START_LIMIT_MS,
      )
    })
    await untilNoFile('Color.ts')
    expect(checkRows('Color.ts')).toEqual([])
  })

  it(
    'does the step 4: a syntax error of a script shows the row of the check and the row of the loader',
    {
      timeout: STEP_TIMEOUT,
    },
    async () => {
      await changing('scripts/Count.ts', 'export default {', async () => {
        const found = await untilRows('the row of Count.ts', (list) => list.some((row) => row.file === 'Count.ts'))
        expect(found).toHaveLength(1)
        expect(found[0]).toMatchObject({ severity: 'error', file: 'Count.ts', line: 1 })
        expect(typeof found[0]?.column).toBe('number')
        expect(found[0]?.message).toMatch(/^TS1005 /)
        await until(
          () => (rows('scripts') ?? []).some((row) => row.file === 'Count.ts'),
          () => JSON.stringify(rows('scripts')),
          CHANGE_LIMIT_MS,
        )
      })
      await untilNoFile('Count.ts')
    },
  )

  it(
    'does the step 5: a view that reads a prop that the model has not gives a row of the view',
    {
      timeout: STEP_TIMEOUT,
    },
    async () => {
      const text = read('views', 'Count.tsx')
        .replace('count: number | undefined', 'count: number | undefined\n  label: string')
        .replace('({ count })', '({ count, label })')
        .replace('Count {count}', '{label} {count}')
      await changing('views/Count.tsx', text, async () => {
        const found = await untilRows('the row of Count.tsx', (list) => list.some((row) => row.file === 'Count.tsx'))
        expect(found.find((row) => row.file === 'Count.tsx')).toMatchObject({ severity: 'error', source: 'view' })
        expect(typeof found.find((row) => row.file === 'Count.tsx')?.line).toBe('number')
      })
      await untilNoFile('Count.tsx')
    },
  )

  it(
    'does the step 6: a field removed from a definition gives rows with no change of a code file',
    {
      timeout: STEP_TIMEOUT,
    },
    async () => {
      const definition = `model/definitions/${COLOR_TYPE}.json`
      const changed = JSON.stringify({ ...(JSON.parse(read(definition)) as object), fields: [] }, null, 2)
      // The model must stay correct: the value of the field leaves the state first, and comes back last.
      const state = JSON.parse(read('model/state.json')) as {
        entities: { components: { type: string; fields: object }[] }[]
      }
      for (const component of state.entities.flatMap((entity) => entity.components)) {
        if (component.type === COLOR_TYPE) {
          component.fields = {}
        }
      }
      await changing('model/state.json', JSON.stringify(state, null, 2), async () => {
        await changing(definition, changed, async () => {
          const found = await untilRows(
            'the rows of Color.ts and ClearColor',
            (list) =>
              list.some((row) => row.file === 'Color.ts' || row.file === 'Color.script.json') &&
              list.some((row) => row.file === 'ClearColor.tsx' || row.file === 'ClearColor.view.json'),
          )
          expect(found.length).toBeGreaterThanOrEqual(2)
        })
      })
      await untilRows('no row after the restore', (list) =>
        list.every((row) => row.file?.startsWith('Color.') !== true && row.file?.startsWith('ClearColor') !== true),
      )
    },
  )

  it('does the step 7: 60 type errors give 50 rows and the row of the rest', { timeout: STEP_TIMEOUT }, async () => {
    const errors = Array.from({ length: 60 }, (_, index) => `export const a${String(index)}: number = 'x'`)
    await changing('scripts/Count.ts', `${read('scripts', 'Count.ts')}\n${errors.join('\n')}\n`, async () => {
      const found = await untilRows('the rows of Count.ts', (list) =>
        list.some((row) => row.message === '10 more problems of Count.ts are not shown.'),
      )
      expect(found.filter((row) => row.file === 'Count.ts' && row.severity === 'error')).toHaveLength(50)
    })
    await untilNoFile('Count.ts')
  })

  it('does the steps 8 and 9: the stop during a check ends the check process', { timeout: STEP_TIMEOUT }, async () => {
    // Step 8 is the check of `rows` in each step above: no text of the part holds the temporary folder.
    const starts = () => [...output.matchAll(/wishem: test: the code check of Count starts/g)].length
    const before = starts()
    const countText = `${read('scripts', 'Count.ts')}\n${SLOW_TYPES}`
    save('scripts/Count.ts', countText)
    await until(
      () => starts() > before,
      () => output,
      CHANGE_LIMIT_MS,
    )
    const pids = checkProcessesOf(child.pid ?? 0)
    pids.forEach((pid) => seenChecks.add(pid))
    expect(pids.length).toBeGreaterThan(0)
    const checkSets = sets.filter((set) => set.key === 'check').length
    process.kill(-(child.pid ?? 0), 'SIGINT')
    for (const pid of pids) {
      await untilGone(pid, GONE_LIMIT_MS)
    }
    const code = await Promise.race([exit, new Promise((resolve) => setTimeout(resolve, STOP_LIMIT_MS, 'limit'))])
    expect(code).toBe(0)
    expect(sets.filter((set) => set.key === 'check')).toHaveLength(checkSets)
    expect(checkProcessesOf(child.pid ?? 0)).toEqual([])
  })
})
