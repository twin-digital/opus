// @vitest-environment node
// Runs the steps 1 to 9 of "Step 1" of the test guide of the change 1637 with the script as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { alive, untilGone } from './test/process-gone.js'

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const workbenchModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sampleModel = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const sampleScripts = join(import.meta.dirname, '..', '..', 'sample-product', 'scripts')

// Measured: the start takes about 3 s, a check about 1 s. Each wait has its own limit, less than the timeout.
const START_LIMIT_MS = 30_000
const PART_LIMIT_MS = 5_000
const STOP_LIMIT_MS = 45_000
// The check limit is 5 s: only an abort of the check ends the child within this limit. Expected: under 1 s.
const ABORT_LIMIT_MS = 3_000
const TEST_TIMEOUT = 120_000

const GOOD = [
  "import type { Handlers } from './Count.script.gen.js'",
  "console.log('guide: loaded in ' + process.pid)",
  'export default {',
  "  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),",
  '} satisfies Handlers',
  '',
].join('\n')
const SYNTAX_ERROR = 'export default {'
const LOOP = "console.log('pid ' + process.pid); for (;;) {}\n"
const COUNTER_LABEL = 'Script Count · Counter'

interface Row {
  severity: string
  message: string
  source: string
  file?: string
  thing?: { label?: string }
}

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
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

describe('the test guide: a start with a problem of the product scripts', () => {
  let folder = ''
  let paths: string[] = []
  let product = ''
  let model = ''
  let scripts = ''
  const runs: Run[] = []
  const links: { close: () => void }[] = []

  // A temporary file outside the folder of the scripts, and a rename.
  const save = (name: string, text: string) => {
    writeFileSync(join(folder, 'save.tmp'), text)
    renameSync(join(folder, 'save.tmp'), join(scripts, name))
  }

  const start = (): Run => {
    const child = spawn(
      'node',
      [
        script,
        ...['--model', model, '--views', join(folder, 'views'), '--no-view-types'],
        ...['--port', '0', '--hub-port', '0', '--product', product, '--product-scripts', './scripts'],
      ],
      { env: { ...process.env, INIT_CWD: folder }, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
    )
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const run = {
      child,
      output: () => text,
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
    runs.push(run)
    return run
  }

  const started = async (run: Run) => {
    await until(
      () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
      () => run.output(),
      START_LIMIT_MS,
    )
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1]
    if (address === undefined) {
      expect.fail(`the script stopped with no address:\n${run.output()}`)
    }
    const socket = new WebSocket(address)
    const link = await openLink(await webSocketChannel(socket), [{ id: 'guide-reader', kind: 'input' }])
    links.push(link)
    return link.ports['guide-reader'] as Port
  }

  // The part `scripts` of the problems, and a check that no text of it holds the temporary folder.
  const rowsOf = (port: Port): Row[] | undefined => {
    const part = (port.read().problems ?? {}) as Record<string, Row[]>
    const text = JSON.stringify(part)
    for (const path of paths) {
      expect(text).not.toContain(path)
    }
    return part.scripts
  }

  const untilRow = async (port: Port, check: (row: Row) => boolean, what: string) => {
    await until(
      () => {
        const rows = rowsOf(port)
        return rows?.length === 1 && check(rows[0])
      },
      () => `${what}: ${JSON.stringify(rowsOf(port))}`,
      PART_LIMIT_MS,
    )
    return (rowsOf(port) as Row[])[0]
  }

  const untilNoRow = (port: Port) =>
    until(
      () => rowsOf(port) === undefined,
      () => JSON.stringify(rowsOf(port)),
      PART_LIMIT_MS,
    )

  // Each file that a step changes is restored, also when the step fails.
  const changing = async (
    name: string,
    text: string | undefined,
    original: string | undefined,
    step: () => Promise<void>,
  ) => {
    if (text !== undefined) {
      save(name, text)
    }
    try {
      await step()
    } finally {
      if (original === undefined) {
        rmSync(join(scripts, name), { force: true })
      } else {
        save(name, original)
      }
    }
  }

  const checkChildren = (): number[] =>
    runs
      .flatMap((run) => [...run.output().matchAll(/wishem: check: (?:guide: loaded in|pid) (\d+)/g)])
      .map((match) => Number(match[1]))

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-script-problems-'))
    paths = [...new Set([folder, realpathSync(folder)])]
    model = join(folder, 'model')
    product = join(folder, 'product')
    scripts = join(folder, 'scripts')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(sampleModel, product, { recursive: true })
    cpSync(sampleScripts, scripts, { recursive: true })
    writeFileSync(join(scripts, 'Count.ts'), SYNTAX_ERROR)
  })

  afterEach(async () => {
    links.splice(0).forEach((link) => {
      link.close()
    })
    const ids = checkChildren()
    for (const run of runs.splice(0)) {
      if (run.child.exitCode === null && run.child.signalCode === null) {
        // The process group holds the script and each child that it started.
        try {
          process.kill(-(run.child.pid ?? 0), 'SIGKILL')
        } catch {
          // the group ended
        }
        await run.exit
      }
    }
    for (const id of ids) {
      if (Number.isInteger(id) && id > 1 && alive(id)) {
        process.kill(id, 'SIGKILL')
      }
    }
    rmSync(folder, { recursive: true, force: true })
  })

  it(
    'does the steps 1 to 8: the start continues, and each save changes the row',
    { timeout: TEST_TIMEOUT },
    async () => {
      // Step 1: the start continues with the problem.
      const run = start()
      const port = await started(run)
      const output = run.output()
      expect(output).toMatch(
        /wishem: the product scripts are not correct: Count\.ts: the code file cannot be loaded: .*\nwishem: the workbench starts with this problem; the problems panel shows it\n(?:.*\n)*wishem: workbench at /,
      )
      const first = await untilRow(port, (row) => row.file === 'Count.ts', 'the first row')
      expect(first).toMatchObject({
        severity: 'error',
        source: 'script',
        file: 'Count.ts',
        thing: { label: COUNTER_LABEL },
      })

      // Step 2: a correct file removes the key.
      save('Count.ts', GOOD)
      await untilNoRow(port)
      expect(Object.keys(port.read().problems ?? {})).not.toContain('scripts')

      // Step 3: with no Run, the syntax error gives the row again.
      save('Count.ts', SYNTAX_ERROR)
      await untilRow(port, (row) => row.file === 'Count.ts', 'the row is back')

      // Step 4: a sidecar that is not JSON.
      await changing('Count.script.json', '{', undefined, async () => {
        const row = await untilRow(port, (item) => item.file === 'Count.script.json', 'the sidecar row')
        expect(row.message).toBe('the text is not valid JSON')
      })
      // Step 4 restores the sidecar: the sidecar of the sample comes back from the sample folder.
      cpSync(join(sampleScripts, 'Count.script.json'), join(scripts, 'Count.script.json'))
      await untilRow(port, (row) => row.file === 'Count.ts', 'the row after the restore')

      // The code file is correct from here, so that the fault of each step is the only fault.
      save('Count.ts', GOOD)
      await untilNoRow(port)

      // Step 5: a sidecar with no code file.
      await changing(
        'Extra.script.json',
        JSON.stringify({ componentType: 'ct_00000000-0000-4000-8000-000000000001', props: {} }),
        undefined,
        async () => {
          const row = await untilRow(port, (item) => item.file === 'Extra.script.json', 'the sidecar with no code')
          expect(row.message).toBe('the script has no code file Extra.ts')
        },
      )

      // Step 6: a file that imports a file that is not there.
      save('Count.ts', "import './missing.js'\nexport default {}\n")
      await untilRow(port, (row) => row.file === 'Count.ts' && row.message !== '', 'the missing import')

      // Step 7: Run starts the construct, and it fails. The restore of the file removes the row.
      await changing('Count.ts', undefined, GOOD, async () => {
        await port.submit(constructInputs.start('play'))
        await until(
          () => (port.read().constructs as ConstructList).constructs.play.status === 'failed',
          () => JSON.stringify(port.read().constructs),
          START_LIMIT_MS,
        )
      })
      await untilNoRow(port)

      // Step 8 is the check of `rowsOf` in each step above: no text of the part holds the temporary folder.
      run.child.kill('SIGINT')
      expect(
        await Promise.race([run.exit, new Promise((resolve) => setTimeout(resolve, STOP_LIMIT_MS, 'limit'))]),
      ).toBe(0)
      for (const id of checkChildren()) {
        expect(alive(id)).toBe(false)
      }
    },
  )

  it('does the step 9: the stop during a check ends the check child', { timeout: TEST_TIMEOUT }, async () => {
    writeFileSync(join(scripts, 'Count.ts'), LOOP)
    const run = start()
    await until(
      () => /wishem: check: pid \d+/.test(run.output()) || run.child.exitCode !== null,
      () => run.output(),
      START_LIMIT_MS,
    )
    const pid = Number(/wishem: check: pid (\d+)/.exec(run.output())?.[1])
    expect(Number.isInteger(pid)).toBe(true)
    expect(pid).not.toBe(run.child.pid)
    expect(alive(pid)).toBe(true)

    run.child.kill('SIGINT')
    await untilGone(pid, ABORT_LIMIT_MS)
    const code = await Promise.race([run.exit, new Promise((resolve) => setTimeout(resolve, STOP_LIMIT_MS, 'limit'))])
    expect(code).toBe(0)
    expect(alive(pid)).toBe(false)
  })
})
