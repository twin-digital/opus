// @vitest-environment node
import { request as httpRequest } from 'node:http'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { HubEvent } from '@thrashplay/wishem-hub'
import { StartError } from '../scripts/start.js'
import { openTestLink, processesUnder, runInProcess, type InProcessRun } from './test/start-in-process.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sampleProduct = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const sampleViews = join(import.meta.dirname, '..', '..', 'sample-product', 'views', 'react')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const WAIT_MS = 20_000

/**
 * The JSON text of the part `store` that the hub gives at the address.
 */
const readStore = async (address: string) => {
  const { link, reader } = await openTestLink(address)
  const text = JSON.stringify(reader.read().store)
  link.close()
  return text
}

const until = async (check: () => boolean, describeState: () => string, ms = WAIT_MS) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

describe('the start script of the workbench in the test process', () => {
  let folder = ''
  let model = ''
  let views = ''
  const runs: InProcessRun[] = []

  const start = (args: string[]) => {
    const run = runInProcess(['--model', model, '--views', views, ...args])
    runs.push(run)
    return run
  }

  /**
   * Starts with system-selected ports. Resolves with the run and the two addresses.
   */
  const startReady = async () => {
    const run = start(['--port', '0', '--hub-port', '0'])
    const workbench = await run.started
    return { run, workbench, page: workbench.pageUrl, link: workbench.linkUrl }
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-views-in-process-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    views = join(folder, 'views')
    mkdirSync(views)
    cpSync(appBarSidecar, join(views, 'AppBar.view.json'))
  })

  afterEach(async () => {
    await Promise.all(runs.splice(0).map((run) => run.close()))
    await vi.waitFor(
      () => {
        expect(processesUnder(folder)).toEqual([])
      },
      { timeout: WAIT_MS, interval: 25 },
    )
    rmSync(folder, { recursive: true, force: true })
  }, 60_000)

  describe('the generated files of the views', () => {
    const generated = () => join(views, 'AppBar.view.gen.ts')
    const readGenerated = () => (existsSync(generated()) ? readFileSync(generated(), 'utf8') : '')
    const definition = () => join(model, 'definitions', `${APP_BAR}.json`)
    const setLabel = (label: string) => {
      writeFileSync(
        definition(),
        readFileSync(definition(), 'utf8').replace(/"label": "(?:title|heading)"/, `"label": "${label}"`),
      )
    }
    const sidecarText = () => readFileSync(join(views, 'AppBar.view.json'), 'utf8')
    const generatedLines = (run: InProcessRun) =>
      run
        .output()
        .split('\n')
        .filter((line) => line.includes('.view.gen.ts'))
    const waitFor = (check: () => boolean, run: InProcessRun) => until(check, () => run.output())

    it('writes the generated file when the script starts', { timeout: 30000 }, async () => {
      const { run } = await startReady()

      await waitFor(() => readGenerated().includes('readonly title: string | undefined'), run)

      await waitFor(() => run.output().includes('wishem: wrote AppBar.view.gen.ts: added title'), run)
    })

    it(
      'writes the new comment, and prints one line with no prop name, after a label changes',
      { timeout: 30000 },
      async () => {
        const { run } = await startReady()
        await waitFor(() => readGenerated().includes('readonly title'), run)
        const sidecarBefore = sidecarText()

        setLabel('heading')
        await waitFor(() => readGenerated().includes('The field "heading"'), run)

        expect(readGenerated()).toContain('readonly title: string | undefined')
        expect(readGenerated()).not.toContain('readonly heading')
        await waitFor(() => run.output().includes('wishem: changed AppBar.view.gen.ts\n'), run)
        expect(generatedLines(run).filter((line) => line.includes('changed'))).toEqual([
          'wishem: changed AppBar.view.gen.ts',
        ])
        expect(run.output()).not.toContain('added heading')
        expect(sidecarText()).toBe(sidecarBefore)
      },
    )

    it('changes no generated file and prints no line after a change to state.json', { timeout: 30000 }, async () => {
      const { run, link } = await startReady()
      await waitFor(() => readGenerated().includes('readonly title'), run)
      const stale = `${readGenerated()}// stale\n`
      writeFileSync(generated(), stale)

      const file = join(model, 'state.json')
      writeFileSync(file, readFileSync(file, 'utf8').replace('"Wishem"', '"Changed"'))
      await waitFor(() => run.output().includes('wishem: link at'), run)
      await vi.waitFor(async () => {
        expect(await readStore(link)).toContain('"Changed"')
      })
      // A later change to a label proves that the earlier change ran no generator.
      setLabel('heading')
      await waitFor(() => readGenerated().includes('The field "heading"'), run)
      await waitFor(() => run.output().includes('wishem: changed AppBar.view.gen.ts\n'), run)

      expect(generatedLines(run).filter((line) => line.includes('changed'))).toEqual([
        'wishem: changed AppBar.view.gen.ts',
      ])
    })

    it(
      'writes the prop map and the generated file of a new sidecar, with one line for the sidecar',
      { timeout: 30000 },
      async () => {
        const { run } = await startReady()
        await waitFor(() => existsSync(generated()), run)

        writeFileSync(join(views, 'Header.view.json'), JSON.stringify({ kind: 'react', componentType: APP_BAR }))

        await waitFor(() => existsSync(join(views, 'Header.view.gen.ts')), run)
        await waitFor(() => run.output().includes('wishem: wrote Header.view.gen.ts: added title, renames'), run)
        await waitFor(() => run.output().includes('wishem: changed Header.view.json: added title, renames'), run)
        expect(JSON.parse(readFileSync(join(views, 'Header.view.json'), 'utf8'))).toEqual({
          kind: 'react',
          componentType: APP_BAR,
          props: { title: TITLE, renames: 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45' },
        })
        // The write of the sidecar starts one more run. A second line would come in a short time.
        // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
        await new Promise((resolve) => setTimeout(resolve, 1000))
        expect(
          run
            .output()
            .split('\n')
            .filter((line) => line.includes('Header.view.json')),
        ).toEqual(['wishem: changed Header.view.json: added title, renames'])
      },
    )

    it(
      'prints the error and continues to serve the page when two labels give one name',
      { timeout: 30000 },
      async () => {
        const { run, page, link } = await startReady()
        await waitFor(() => readGenerated().includes('readonly title'), run)

        const text = JSON.parse(readFileSync(definition(), 'utf8')) as { fields: object[] }
        text.fields.push({ id: 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03', label: 'Title', type: 'string' })
        writeFileSync(definition(), JSON.stringify(text))
        // The generator reads the labels that the hub holds, so wait for the hub before the new sidecar.
        await vi.waitFor(
          async () => {
            expect(await readStore(link)).toContain('"Title"')
          },
          { timeout: 20000 },
        )
        writeFileSync(join(views, 'Header.view.json'), JSON.stringify({ kind: 'react', componentType: APP_BAR }))

        await waitFor(() => run.output().includes('wishem: error: Header.view.json:'), run)
        expect(run.output()).toContain('give the same name "title"')
        expect(readGenerated()).toContain('readonly title')
        expect((await fetch(page)).status).toBe(200)
      },
    )
  })

  describe('the product links and the product views', () => {
    const SAMPLE_SCRIPTS = join(sampleProduct, '..', 'scripts')
    let product = ''
    let productViews = ''

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
      productViews = join(folder, 'product-views')
      cpSync(sampleViews, productViews, { recursive: true })
    })

    const startProduct = async (extra: string[] = ['--product-views', productViews]) => {
      const run = start([
        '--port',
        '0',
        '--hub-port',
        '0',
        '--product',
        product,
        '--product-scripts',
        SAMPLE_SCRIPTS,
        ...extra,
      ])
      const workbench = await run.started
      const page = workbench.pageUrl
      return { run, page, socketBase: page.replace('http:', 'ws:') }
    }

    /**
     * Starts the construct `play` through the link of the workbench.
     */
    const startPlay = async (run: InProcessRun, socketBase: string) => {
      const workbench = await openTestLink(`${socketBase}link`)
      await workbench.tester.submit(constructInputs.start('play'))
      await until(
        () => run.output().includes('construct play runs, link at'),
        () => run.output(),
      )
      return workbench
    }

    const upgradeStatus = (page: string, path: string, extra: Record<string, string> = {}) =>
      new Promise<number>((resolve, reject) => {
        const url = new URL(path, page)
        const request = httpRequest(url, {
          headers: {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
            ...extra,
          },
        })
        request.on('response', (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        })
        request.on('upgrade', (response, socket) => {
          socket.destroy()
          resolve(response.statusCode ?? 0)
        })
        request.on('error', reject)
        request.end()
      })

    it(
      'gives a link at /constructs/play/link the welcome of play with the parts time and store',
      { timeout: 30000 },
      async () => {
        const { run, socketBase } = await startProduct()
        const workbench = await startPlay(run, socketBase)
        const play = await openTestLink(`${socketBase}constructs/play/link`)
        try {
          expect(Object.keys(play.reader.read()).sort()).toEqual(['bytes', 'store', 'tasks', 'time', 'update'])
          expect(JSON.stringify(play.reader.read().time)).toContain('"stepMs":50')
        } finally {
          play.link.close()
          workbench.link.close()
        }
      },
    )

    it('answers 404 for a construct that does not run', { timeout: 30000 }, async () => {
      const { page, run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      try {
        expect(await upgradeStatus(page, '/constructs/other/link')).toBe(404)
      } finally {
        workbench.link.close()
      }
    })

    it('refuses a foreign Origin at /constructs/play/link with 403', { timeout: 30000 }, async () => {
      const { page, run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      try {
        const path = '/constructs/play/link'
        expect(await upgradeStatus(page, path, { Origin: 'http://evil.example' })).toBe(403)
        expect(await upgradeStatus(page, path, { Origin: new URL(page).origin })).toBe(101)
      } finally {
        workbench.link.close()
      }
    })

    it('sends stopping and closes the connection when play stops', { timeout: 30000 }, async () => {
      const { run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      const play = await openTestLink(`${socketBase}constructs/play/link`)
      const events: string[] = []
      play.reader.subscribe((event: HubEvent) => events.push(event.type))
      const closed = new Promise<void>((resolve) => {
        play.socket.addEventListener('close', () => {
          resolve()
        })
      })
      try {
        await workbench.tester.submit(constructInputs.stop('play'))
        await closed

        expect(events).toContain('stopping')
      } finally {
        workbench.link.close()
      }
    })

    it('still passes /link to the workbench while play runs', { timeout: 30000 }, async () => {
      const { run, socketBase } = await startProduct()
      const workbench = await startPlay(run, socketBase)
      try {
        expect(Object.keys(workbench.reader.read()).sort()).toEqual([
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
          'product-code',
          'product-load',
          'store',
        ])
      } finally {
        workbench.link.close()
      }
    })

    it('prints the line of the product views after the line of the product scripts', { timeout: 30000 }, async () => {
      const { run } = await startProduct()

      expect(run.output()).toContain(
        `wishem: product scripts ${SAMPLE_SCRIPTS}\nwishem: product views ${productViews}\n`,
      )
    })

    it('lists the pairs of the sample product and no test file', { timeout: 30000 }, async () => {
      const { page } = await startProduct()
      const body = (await (await fetch(new URL('/@wishem/product-views.json', page))).json()) as unknown

      expect(body).toEqual({
        views: ['ClearColor', 'Count', 'Sprite'].map((name) => ({
          sidecar: `/@fs${productViews}/${name}.view.json`,
          view: `/@fs${productViews}/${name}.tsx`,
        })),
      })
      expect(JSON.stringify(body)).not.toContain('.test.tsx')
    })

    const checkQuickRestore = async (viewsFolder: string, file: string) => {
      const { page } = await startProduct(['--product-views', viewsFolder])
      const get = (path: string, step: string) =>
        fetch(new URL(path, page), { signal: AbortSignal.timeout(5000) }).catch((error: unknown) => {
          throw new Error(`fetch stuck at ${step}`, { cause: error })
        })
      // A page load reads the list, then the file.
      const module = async (step: string) => {
        await get('/@wishem/product-views.json', `${step}: list`)
        return (await get(`/@fs${file}`, `${step}: file`)).text()
      }
      const waitFor = async (text: string) => {
        await vi.waitFor(
          async () => {
            if (!(await module(`wait for ${text}`)).includes(text)) {
              throw new Error(`timeout: the module has no ${text}`)
            }
          },
          { timeout: 10000, interval: 10 },
        )
      }
      await waitFor('start')

      for (let cycle = 0; cycle < 8; cycle++) {
        writeFileSync(file, `export default 'edited-${String(cycle)}'\n`)
        await waitFor(`edited-${String(cycle)}`)
        writeFileSync(file, `export default 'restored-${String(cycle)}'\n`)

        expect(await module(`read restored-${String(cycle)}`)).toContain(`restored-${String(cycle)}`)
      }
    }

    it('serves the restored view file after an edit and a quick restore', { timeout: 60000 }, async () => {
      const quick = join(folder, 'quick-views')
      mkdirSync(quick)
      writeFileSync(join(quick, 'Probe.view.json'), '{}')
      const file = join(quick, 'Probe.tsx')
      writeFileSync(file, "export default 'start'\n")

      await checkQuickRestore(quick, file)
    })

    it('serves the restored view file when the views folder is a symbolic link', { timeout: 60000 }, async () => {
      // The real folder is inside the workspace, so Vite serves its files by the real path.
      const real = mkdtempSync(join(import.meta.dirname, '..', 'node_modules', '.linked-views-'))
      try {
        writeFileSync(join(real, 'Probe.view.json'), '{}')
        writeFileSync(join(real, 'Probe.tsx'), "export default 'start'\n")
        const link = join(folder, 'linked-views')
        symlinkSync(real, link)

        await checkQuickRestore(link, join(real, 'Probe.tsx'))
      } finally {
        rmSync(real, { recursive: true, force: true })
      }
    })

    it('lists no view with no option', { timeout: 30000 }, async () => {
      const { page } = await startProduct([])
      const response = await fetch(new URL('/@wishem/product-views.json', page))

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ views: [] })
    })

    it('stops with a message when the folder does not exist', { timeout: 30000 }, async () => {
      const missing = join(folder, 'missing')
      const run = start(['--port', '0', '--hub-port', '0', '--product', product, '--product-views', missing])

      await expect(run.started).rejects.toBeInstanceOf(StartError)

      expect(run.output()).toContain(`wishem: the product views folder ${missing} does not exist`)
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('stops with a message when --product-views has no --product', { timeout: 30000 }, async () => {
      const run = start(['--port', '0', '--hub-port', '0', '--product-views', productViews])

      await expect(run.started).rejects.toBeInstanceOf(StartError)

      expect(run.output()).toContain('wishem: --product-views needs --product')
      expect(run.output()).not.toContain('wishem: workbench at')
    })

    it('sends a full reload to the HMR socket when a sidecar is added', { timeout: 30000 }, async () => {
      const { socketBase } = await startProduct()
      const socket = new WebSocket(socketBase, 'vite-hmr')
      const messages: string[] = []
      socket.addEventListener('message', (event) => messages.push(String(event.data)))
      await until(
        () => messages.some((text) => text.includes('"connected"')),
        () => messages.join('\n'),
      )
      writeFileSync(join(productViews, 'Extra.view.json'), JSON.stringify({ kind: 'react', componentType: 'ct_x' }))
      try {
        await until(
          () => messages.some((text) => text.includes('full-reload')),
          () => messages.join('\n'),
        )
      } finally {
        socket.close()
      }
    })
  })

  describe('the prop maps of the product views', () => {
    const SAMPLE_SCRIPTS = join(sampleProduct, '..', 'scripts')
    const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
    const COUNT = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
    const GHOST = 'ct_00000000-0000-4000-8000-000000000000'
    let product = ''
    let productViews = ''

    beforeEach(() => {
      product = join(folder, 'product')
      cpSync(sampleProduct, product, { recursive: true })
      productViews = join(folder, 'product-views')
      cpSync(sampleViews, productViews, { recursive: true })
    })

    const productArgs = (extra: string[] = []) => [
      '--port',
      '0',
      '--hub-port',
      '0',
      '--product',
      product,
      '--product-scripts',
      SAMPLE_SCRIPTS,
      '--product-views',
      productViews,
      ...extra,
    ]
    const startProduct = async (extra: string[] = []) => {
      const run = start(productArgs(extra))
      const workbench = await run.started
      return { run, page: workbench.pageUrl }
    }
    const waitFor = (check: () => boolean, run: InProcessRun) => until(check, () => run.output())
    const sidecar = (name: string) => join(productViews, name)
    const readJson = (name: string) => JSON.parse(readFileSync(sidecar(name), 'utf8')) as unknown
    const productLines = (run: InProcessRun, name: string) =>
      run
        .output()
        .split('\n')
        .filter((line) => line.includes(name))
    const snapshot = (dir: string) =>
      readdirSync(dir)
        .sort()
        .map((name) => [name, readFileSync(join(dir, name), 'utf8')])

    it('writes the prop map of a new product sidecar, and writes no generated file', { timeout: 60000 }, async () => {
      const { run } = await startProduct()

      writeFileSync(sidecar('Hero.view.json'), JSON.stringify({ kind: 'react', componentType: COUNTER }))

      await waitFor(() => run.output().includes('wishem: product: changed Hero.view.json: added count\n'), run)
      expect(readJson('Hero.view.json')).toEqual({ kind: 'react', componentType: COUNTER, props: { count: COUNT } })
      expect(readFileSync(sidecar('Hero.view.json'), 'utf8')).toContain('\n  "props"')
      expect(readdirSync(productViews).filter((name) => name.endsWith('.view.gen.ts'))).toEqual([])
      expect(readdirSync(views).filter((name) => name.endsWith('.view.gen.ts'))).toEqual(['AppBar.view.gen.ts'])
    })

    it('writes the prop map of a sidecar when its definition arrives later', { timeout: 60000 }, async () => {
      const { run } = await startProduct()
      const bare = JSON.stringify({ kind: 'react', componentType: GHOST })

      writeFileSync(sidecar('Ghost.view.json'), bare)

      await waitFor(
        () =>
          run
            .output()
            .includes(
              `wishem: product: warning: Ghost.view.json: the component type ${GHOST} has no definition, so the prop map is not written\n`,
            ),
        run,
      )
      expect(readFileSync(sidecar('Ghost.view.json'), 'utf8')).toBe(bare)

      const counter = JSON.parse(readFileSync(join(product, 'definitions', `${COUNTER}.json`), 'utf8')) as {
        fields: { id: string }[]
      }
      writeFileSync(
        join(product, 'definitions', `${GHOST}.json`),
        JSON.stringify({
          ...counter,
          id: GHOST,
          fields: [{ ...counter.fields[0], id: 'fld_00000000-0000-4000-8000-000000000001' }],
        }),
      )

      await waitFor(() => run.output().includes('wishem: product: changed Ghost.view.json: added count\n'), run)
      expect(readJson('Ghost.view.json')).toEqual({
        kind: 'react',
        componentType: GHOST,
        props: { count: 'fld_00000000-0000-4000-8000-000000000001' },
      })
    })

    it('changes no file and names no sidecar at the start with the sample sidecars', { timeout: 60000 }, async () => {
      const before = snapshot(productViews)
      const { run, page } = await startProduct()
      // The first run ends with no line to wait for. A quiet window gives a wrong write time to happen.
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 1000))

      expect((await fetch(page)).status).toBe(200)
      expect(snapshot(productViews)).toEqual(before)
      expect(productLines(run, '.view.json')).toEqual([])
    })

    it('prints no line for a sidecar at a second start over the written maps', { timeout: 90000 }, async () => {
      const first = await startProduct()
      writeFileSync(sidecar('Hero.view.json'), JSON.stringify({ kind: 'react', componentType: COUNTER }))
      await waitFor(() => first.run.output().includes('wishem: product: changed Hero.view.json'), first.run)
      await first.run.close()
      const before = snapshot(productViews)

      const second = await startProduct()
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 1000))

      expect(productLines(second.run, '.view.json')).toEqual([])
      expect(snapshot(productViews)).toEqual(before)
    })

    it(
      'prints an error line with the prefix and serves the page for an invalid sidecar',
      { timeout: 60000 },
      async () => {
        const { run, page } = await startProduct()

        writeFileSync(sidecar('Broken.view.json'), '{ not json')

        await waitFor(() => run.output().includes('wishem: product: error: '), run)
        expect(readFileSync(sidecar('Broken.view.json'), 'utf8')).toBe('{ not json')
        expect((await fetch(page)).status).toBe(200)
      },
    )

    it('keeps the product prop maps with --no-view-types', { timeout: 60000 }, async () => {
      const { run } = await startProduct(['--no-view-types'])

      writeFileSync(sidecar('Hero.view.json'), JSON.stringify({ kind: 'react', componentType: COUNTER }))

      await waitFor(() => run.output().includes('wishem: product: changed Hero.view.json: added count\n'), run)
      expect(readdirSync(views).filter((name) => name.endsWith('.view.gen.ts'))).toEqual([])
      expect(readdirSync(productViews).filter((name) => name.endsWith('.view.gen.ts'))).toEqual([])
    })
  })
})
