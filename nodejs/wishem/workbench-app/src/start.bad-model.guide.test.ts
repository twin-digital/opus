// @vitest-environment node
// Runs "Step 2" of the test guide of the change 1663 with the start script as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { constructInputs, RUN_HELD_MESSAGE } from '@thrashplay/wishem-construct-manager'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'

import { folderHashes } from './test/folder-hashes.js'

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const workbenchModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sampleScripts = join(import.meta.dirname, '..', '..', 'sample-product', 'scripts')
const problemsModel = join(import.meta.dirname, '..', 'tests', 'fixtures', 'problems', 'model')

// Measured: the start takes about 2 s. Each wait has its own limit, more than 3 times its time, less than the timeout.
const START_LIMIT_MS = 10_000
const EXIT_LIMIT_MS = 10_000
const LOAD_LIMIT_MS = 5_000
const RUN_LIMIT_MS = 10_000
const TEST_TIMEOUT = 120_000

const NOT_CORRECT = 'wishem: product: the model is not correct, so the product is empty until its files are correct'
const STARTS = 'wishem: the workbench starts with this problem; the problems panel shows it'

interface Row {
  severity: string
  message: string
  file?: string
  line?: number
  column?: number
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

describe('the test guide: a start with a product model that is not correct', () => {
  let folder = ''
  let model = ''
  let product = ''
  const runs: Run[] = []
  const links: { close: () => void }[] = []

  const start = (args: string[] = ['--product', product]): Run => {
    const child = spawn(
      'node',
      [script, ...['--model', model, '--views', join(folder, 'views'), '--no-view-types'], ...args],
      {
        env: { ...process.env, INIT_CWD: folder },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      },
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

  const started = async (run: Run): Promise<Port> => {
    await until(
      () => run.output().includes('wishem: workbench at') || run.child.exitCode !== null,
      () => run.output(),
      START_LIMIT_MS,
    )
    const address = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(run.output())?.[1]
    if (address === undefined) {
      expect.fail(`the script stopped with no address:\n${run.output()}`)
    }
    const link = await openLink(await webSocketChannel(new WebSocket(address)), [
      { id: 'bad-model-reader', kind: 'input' },
    ])
    links.push(link)
    return link.ports['bad-model-reader']
  }

  const loaded = (port: Port) => (port.read()['product-load'] as { loaded: boolean } | undefined)?.loaded
  const rows = (port: Port) => (port.read().problems as { model?: Row[] }).model

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-bad-model-'))
    model = join(folder, 'model')
    product = join(folder, 'product')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(problemsModel, product, { recursive: true })
  })

  afterEach(async () => {
    links.splice(0).forEach((link) => {
      link.close()
    })
    for (const run of runs.splice(0)) {
      if (run.child.exitCode === null && run.child.signalCode === null) {
        try {
          process.kill(-(run.child.pid ?? 0), 'SIGKILL')
        } catch {
          // the group ended
        }
        await run.exit
      }
    }
    rmSync(folder, { recursive: true, force: true })
  })

  const breakState = () => {
    const file = join(product, 'state.json')
    const text = readFileSync(file, 'utf8')
    writeFileSync(file, text.replace('    },\n', '    }\n'))
    return text
  }

  it(
    'does the steps 1 to 4: the start continues, the wish is refused, and a repair loads the product',
    { timeout: TEST_TIMEOUT },
    async () => {
      const correct = breakState()
      const before = folderHashes(product)
      const run = start()
      const port = await started(run)

      // Step 1: the lines come in the order of the design.
      const output = run.output()
      expect(output).toMatch(
        new RegExp(
          `wishem: problem in .*/product/state\\.json:18:5: [^\\n]*\\n(?:.*\\n)*${NOT_CORRECT}\\n${STARTS}\\n(?:.*\\n)*wishem: workbench at `,
        ),
      )
      expect(output.split(STARTS)).toHaveLength(2)

      // Step 2: the part and the rows, and Run is refused.
      expect(loaded(port)).toBe(false)
      await until(
        () => rows(port)?.some((row) => row.file === 'state.json' && row.line === 18 && row.column === 5) === true,
        () => JSON.stringify(rows(port)),
        LOAD_LIMIT_MS,
      )
      const refused = await port.submit(constructInputs.start('play'))
      expect(refused).toMatchObject({ ok: false })
      expect(JSON.stringify(refused)).toContain(RUN_HELD_MESSAGE)

      // Step 3: no file changes, after the first read of the loader.
      expect(folderHashes(product)).toEqual(before)

      // Step 4: the repair loads the product, and Run works.
      writeFileSync(join(product, 'state.json'), correct)
      await until(
        () => loaded(port) === true && rows(port) === undefined,
        () => JSON.stringify([port.read()['product-load'], rows(port)]),
        LOAD_LIMIT_MS,
      )
      // The line comes over the pipe of the process, apart from the link.
      const LOADED_LINE = 'wishem: product: the model is correct: 2 component types, 2 entities'
      await until(() => run.output().includes(LOADED_LINE), run.output, LOAD_LIMIT_MS)
      expect(await port.submit(constructInputs.start('play'))).toMatchObject({ ok: true })
      await until(
        () => (port.read().constructs as ConstructList).constructs.play.status === 'running',
        () => JSON.stringify(port.read().constructs),
        RUN_LIMIT_MS,
      )
    },
  )

  it(
    'prints the line of the problem one time when the product scripts are not correct too',
    { timeout: TEST_TIMEOUT },
    async () => {
      const scripts = join(folder, 'scripts')
      cpSync(sampleScripts, scripts, { recursive: true })
      writeFileSync(join(scripts, 'Count.ts'), 'export default {')
      breakState()
      const run = start(['--product', product, '--product-scripts', './scripts'])
      await started(run)
      expect(run.output()).toContain('wishem: the product scripts are not correct: ')
      expect(run.output().split(STARTS)).toHaveLength(2)
      expect(run.output()).toMatch(new RegExp(`${NOT_CORRECT}\\n(?:.*\\n)*wishem: workbench at `))
    },
  )

  it(
    'does the step 5: a definition file that is not correct gives the same lines',
    { timeout: TEST_TIMEOUT },
    async () => {
      writeFileSync(
        join(product, 'definitions', 'coin.json'),
        JSON.stringify({
          id: 'ct_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
          label: 'Coin',
          fields: [{ id: 'fld_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', label: 'Value', type: 'nope' }],
        }),
      )
      const before = folderHashes(product)
      const run = start()
      const port = await started(run)
      expect(run.output()).toMatch(
        new RegExp(
          `wishem: problem in .*/product/definitions/coin\\.json[^\\n]*\\n(?:.*\\n)*${NOT_CORRECT}\\n${STARTS}\\n(?:.*\\n)*wishem: workbench at `,
        ),
      )
      expect(loaded(port)).toBe(false)
      await until(
        () => rows(port)?.some((row) => row.file === 'definitions/coin.json') === true,
        () => JSON.stringify(rows(port)),
        LOAD_LIMIT_MS,
      )
      expect(folderHashes(product)).toEqual(before)
    },
  )

  it('does the step 6: a workbench model that is not correct stops the start', { timeout: TEST_TIMEOUT }, async () => {
    writeFileSync(join(model, 'state.json'), '{')
    const run = start()
    expect(await Promise.race([run.exit, new Promise((resolve) => setTimeout(resolve, EXIT_LIMIT_MS, 'limit'))])).toBe(
      1,
    )
    expect(run.output()).toContain('wishem: the model is not correct, so the workbench did not start')
    expect(run.output()).not.toContain('wishem: workbench at')
  })

  it('does the step 7: a product folder that does not exist stops the start', { timeout: TEST_TIMEOUT }, async () => {
    const run = start(['--product', join(folder, 'missing')])
    expect(await Promise.race([run.exit, new Promise((resolve) => setTimeout(resolve, EXIT_LIMIT_MS, 'limit'))])).toBe(
      1,
    )
    expect(run.output()).not.toContain('wishem: workbench at')
  })
})
