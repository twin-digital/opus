// @vitest-environment node
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storeInputs } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { StartError } from '../scripts/start.js'
import { runInProcess, type InProcessRun } from './test/start-in-process.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const baseScripts = join(import.meta.dirname, '..', '..', 'workbench', 'scripts')
const sampleProduct = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const sampleScripts = join(sampleProduct, '..', 'scripts')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const RENAMES = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
const WAIT_MS = 20_000
const TEST_MS = 40_000

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Opens a link at the address with one input subsystem and one output subsystem.
 */
const openTestLink = async (address: string) => {
  const socket = new WebSocket(address)
  const channel = await webSocketChannel(socket)
  const link = await openLink(channel, [
    { id: 'tester', kind: 'input' },
    { id: 'reader', kind: 'output' },
  ])
  return { link, socket, tester: link.ports.tester, reader: link.ports.reader }
}

/**
 * The process IDs whose command line or working folder is under the folder.
 */
const processesUnder = (folder: string): number[] =>
  readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .filter((name) => {
      try {
        const cwd = readlinkSync(`/proc/${name}/cwd`)
        return cwd.startsWith(folder) || readFileSync(`/proc/${name}/cmdline`, 'utf8').includes(folder)
      } catch {
        return false
      }
    })
    .map(Number)

describe('the start of the workbench in the test process', () => {
  let folder = ''
  let model = ''
  let views = ''
  let scriptsCopy = ''
  let product = ''
  let initCwd: string | undefined
  const runs: InProcessRun[] = []
  const blockers: Server[] = []

  const track = (run: InProcessRun) => {
    runs.push(run)
    return run
  }
  const start = (args: string[]) => track(runInProcess(['--model', model, '--views', views, ...args]))
  const startRaw = (args: string[]) =>
    track(runInProcess(['--port', '0', '--hub-port', '0', '--no-view-types', ...args]))
  const startReady = async () => {
    const run = start(['--port', '0', '--hub-port', '0'])
    return { run, workbench: await run.started }
  }
  const pageSocket = (pageUrl: string) => new URL('link', pageUrl.replace('http:', 'ws:')).href
  const block = async () => {
    const blocker = createServer()
    blockers.push(blocker)
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    return (blocker.address() as { port: number }).port
  }
  /**
   * The names of the parts that a new client gets.
   */
  const partsOf = async (address: string) => {
    const { link, reader } = await openTestLink(address)
    const parts = Object.keys(reader.read())
    link.close()
    return parts
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-in-process-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    views = join(folder, 'views')
    mkdirSync(views)
    cpSync(appBarSidecar, join(views, 'AppBar.view.json'))
    initCwd = process.env.INIT_CWD
    process.env.INIT_CWD = folder
  })

  afterEach(async () => {
    await Promise.all(runs.splice(0).map((run) => run.close()))
    await Promise.all(blockers.splice(0).map((blocker) => new Promise((resolve) => blocker.close(resolve))))
    if (initCwd === undefined) {
      delete process.env.INIT_CWD
    } else {
      process.env.INIT_CWD = initCwd
    }
    await vi.waitFor(
      () => {
        expect(processesUnder(folder)).toEqual([])
      },
      { timeout: WAIT_MS, interval: 25 },
    )
    rmSync(folder, { recursive: true, force: true })
  }, 60_000)

  it(
    'serves a link through the address of the page, and an input changes state.json',
    { timeout: TEST_MS },
    async () => {
      const { workbench } = await startReady()
      const { link, tester, reader } = await openTestLink(pageSocket(workbench.pageUrl))

      try {
        expect(JSON.stringify(reader.read().store)).toContain('"Wishem"')
        const result = await tester.submit(
          storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'Through the page' }),
        )

        expect(result.ok).toBe(true)
        await vi.waitFor(() => {
          expect(readFileSync(join(model, 'state.json'), 'utf8')).toContain('Through the page')
        })
      } finally {
        link.close()
      }
    },
  )

  it('sends an applied event after a change to state.json', { timeout: TEST_MS }, async () => {
    const { workbench } = await startReady()
    const { link, reader } = await openTestLink(workbench.linkUrl)

    try {
      const first = reader.read().store
      const file = join(model, 'state.json')
      writeFileSync(file, readFileSync(file, 'utf8').replace('"Wishem"', '"Changed"'))
      await vi.waitFor(
        () => {
          expect(JSON.stringify(reader.read().store)).toContain('"Changed"')
        },
        { timeout: WAIT_MS },
      )

      expect(reader.read().store).not.toBe(first)
    } finally {
      link.close()
    }
  })

  it('names the port and fails when the page port is in use', { timeout: TEST_MS }, async () => {
    const pagePort = await block()

    const run = start(['--port', String(pagePort), '--hub-port', '0'])

    await expect(run.started).rejects.toBeInstanceOf(StartError)
    expect(run.output()).toContain(`wishem: port ${String(pagePort)} is in use`)
  })

  it('does not pass a path that only starts with /link to the construct', { timeout: TEST_MS }, async () => {
    const { workbench } = await startReady()

    const response = await fetch(new URL('linkx', workbench.pageUrl))

    expect(response.headers.get('content-type') ?? '').not.toContain('json')
    expect(await response.text()).not.toContain('No such path')
  })

  it('names the port and fails when the hub port is in use', { timeout: TEST_MS }, async () => {
    const hubPort = await block()

    const run = start(['--port', '0', '--hub-port', String(hubPort)])

    await expect(run.started).rejects.toBeInstanceOf(StartError)
    expect(run.output()).toContain(`wishem: port ${String(hubPort)} is in use`)
    expect(run.output()).not.toContain('workbench at')
  })

  it('prints the reason only one time when the model is not correct', { timeout: TEST_MS }, async () => {
    writeFileSync(join(model, 'state.json'), '{ not json')
    const run = start(['--port', '0', '--hub-port', '0'])

    await run.started.catch(() => undefined)

    expect(run.output().match(/wishem: the model is not correct/g)).toHaveLength(1)
  })

  describe('a mounted product', () => {
    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
    })

    it(
      'prints the product folder after the model folder and gives the link the parts store, product, and constructs',
      { timeout: TEST_MS },
      async () => {
        const run = start(['--port', '0', '--hub-port', '0', '--product', product])
        const workbench = await run.started
        const { link, reader } = await openTestLink(pageSocket(workbench.pageUrl))

        try {
          expect(run.output()).toMatch(
            new RegExp(
              `^wishem: model ${escaped(model)}\\nwishem: workbench views \\S+\\nwishem: product ${escaped(product)}\\n`,
            ),
          )
          expect(Object.keys(reader.read()).sort()).toEqual([
            'agent',
            'asset-files',
            'bytes',
            'changes',
            'code',
            'constructs',
            'problems',
            'product',
            'product-asset-files',
            'product-bytes',
            'product-load',
            'store',
          ])
          expect(JSON.stringify(reader.read().product)).toContain('#1d4ed8')
        } finally {
          link.close()
        }
      },
    )

    it('gives the link no part product when no product is mounted', { timeout: TEST_MS }, async () => {
      const { run, workbench } = await startReady()
      const { link, reader } = await openTestLink(pageSocket(workbench.pageUrl))

      try {
        expect('product' in reader.read()).toBe(false)
        expect(run.output()).not.toContain('wishem: product')
      } finally {
        link.close()
      }
    })

    it(
      'names the absolute path and serves the page when the product is not valid JSON',
      { timeout: TEST_MS },
      async () => {
        writeFileSync(join(product, 'state.json'), '{ not json')
        const run = start(['--port', '0', '--hub-port', '0', '--product', product])
        await run.started

        expect(run.output()).toContain(
          `wishem: problem in ${join(product, 'state.json')}:1:3: the text is not valid JSON`,
        )
        expect(run.output()).toContain(
          'wishem: product: the model is not correct, so the product is empty until its files are correct',
        )
        expect(run.output()).toContain('workbench at')
        expect(run.output()).not.toContain('did not start')
      },
    )
  })

  describe('the construct manager with a mounted product', () => {
    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
    })

    it(
      'prints that --product-scripts needs --product with the script, and stops with exit code 1',
      { timeout: TEST_MS },
      async () => {
        const run = start(['--product-scripts', sampleScripts, '--port', '0', '--hub-port', '0'])

        await expect(run.started).rejects.toBeInstanceOf(StartError)
        expect(run.output()).toBe('wishem: --product-scripts needs --product\n')
      },
    )

    it(
      'prints the reason for scripts that are not correct with the script, and starts the workbench',
      { timeout: TEST_MS },
      async () => {
        const target = join(folder, 'bad-scripts')
        mkdirSync(target)
        writeFileSync(join(target, 'Thing.script.json'), JSON.stringify({ componentType: COUNTER_TYPE }))
        writeFileSync(join(target, 'Thing.ts'), "export default { 'time/advance': () => undefined }\n")
        const run = start(['--port', '0', '--hub-port', '0', '--product', product, '--product-scripts', target])

        await run.started

        expect(run.output()).toMatch(/^wishem: the product scripts are not correct: .*Thing\.script\.json/m)
        expect(run.output()).toMatch(
          /Thing\.script\.json.*\nwishem: the workbench starts with this problem; the problems panel shows it\n(.*\n)*wishem: workbench at /,
        )
      },
    )
  })

  describe('the option --scripts', () => {
    beforeEach(() => {
      scriptsCopy = join(folder, 'scripts')
      cpSync(baseScripts, scriptsCopy, { recursive: true })
    })

    it('runs no script with --model and no --scripts', { timeout: TEST_MS }, async () => {
      const run = startRaw(['--model', model])
      const workbench = await run.started

      expect(run.output()).not.toContain('wishem: scripts')
      expect(await partsOf(workbench.linkUrl)).not.toContain('update')
      await run.close()
    })

    it('runs the scripts of a copy', { timeout: TEST_MS }, async () => {
      const run = startRaw(['--model', model, '--scripts', scriptsCopy])
      const workbench = await run.started

      expect(run.output()).toContain(`wishem: scripts ${scriptsCopy}\n`)
      const { link, tester, reader } = await openTestLink(workbench.linkUrl)
      try {
        const result = await tester.submit(
          storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'Renamed' }),
        )
        expect(result.ok).toBe(true)
        expect(JSON.stringify(reader.read().store)).toContain(`"${RENAMES}":1`)
      } finally {
        link.close()
      }
      await run.close()
    })

    it('runs no script with --no-scripts', { timeout: TEST_MS }, async () => {
      const run = startRaw(['--no-scripts'])
      const workbench = await run.started

      expect(run.output()).not.toContain('wishem: scripts')
      expect(run.output()).not.toContain('workbench scripts run')
      expect(await partsOf(workbench.linkUrl)).not.toContain('update')
      await run.close()
    })

    it('refuses --scripts and --no-scripts together', { timeout: TEST_MS }, async () => {
      const run = startRaw(['--model', model, '--scripts', './s', '--no-scripts'])

      await expect(run.started).rejects.toBeInstanceOf(StartError)
      expect(run.output()).toContain('wishem: --scripts and --no-scripts cannot be used together')
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('names a scripts folder that does not exist, and serves no page', { timeout: TEST_MS }, async () => {
      const run = startRaw(['--model', model, '--scripts', './missing'])

      await expect(run.started).rejects.toBeInstanceOf(StartError)
      expect(run.output()).toContain(`wishem: the scripts folder ${join(folder, 'missing')} does not exist`)
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('prints the line that a script writes after wishem: scripts:', { timeout: TEST_MS }, async () => {
      writeFileSync(
        join(scriptsCopy, 'AppBar.ts'),
        "export default { start: () => { console.log('hello'); return undefined } }\n",
      )
      const run = startRaw(['--model', model, '--scripts', scriptsCopy])
      await run.started

      expect(run.output()).toContain('wishem: scripts: hello\n')
      await run.close()
    })
  })
})
