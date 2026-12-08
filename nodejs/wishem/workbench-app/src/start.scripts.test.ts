// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as createNetServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CONSTRUCT_MANAGER_ID } from '@thrashplay/wishem-construct-manager'
import { byteIndexInputs, storeInputs } from '@thrashplay/wishem-core'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { hubInputs, openLink, webSocketChannel, type Hub } from '@thrashplay/wishem-hub'
import { scriptWrites, type UpdatePart } from '@thrashplay/wishem-update'
import { startWorkbench, StartError, type Workbench } from '../scripts/start.js'

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))
const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})
vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sampleProduct = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const baseScripts = join(import.meta.dirname, '..', '..', 'workbench', 'scripts')
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const RENAMES = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const WAIT_LIMIT_MS = 6000
const PROCESS_LIMIT_MS = 8000
const NONE_LIMIT_MS = 2000

const sidecarText = readFileSync(join(baseScripts, 'AppBar.script.json'), 'utf8')

/**
 * The IDs of the processes that hold `text` in their command line.
 */
const processesOf = (text: string): number[] =>
  spawnSync('pgrep', ['-f', text], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

/**
 * Waits at most `limitMs` until no process holds `text` in its command line.
 */
const untilNone = async (text: string, limitMs: number): Promise<number[]> => {
  let found = processesOf(text)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        found = processesOf(text)
        if (found.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: limitMs, interval: 100 },
    )
    .catch(() => undefined)
  return found
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createNetServer()
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === 'object') {
          resolve(address.port)
        } else {
          reject(new Error('no port'))
        }
      })
    })
  })

/**
 * Holds a port of 127.0.0.1 and gives it with the function that frees it.
 */
const occupyPort = () =>
  new Promise<{ port: number; free: () => Promise<void> }>((resolve, reject) => {
    const holder = createNetServer()
    holder.once('error', reject)
    holder.listen(0, '127.0.0.1', () => {
      const address = holder.address() as { port: number }
      resolve({
        port: address.port,
        free: () =>
          new Promise<void>((done) => {
            holder.close(() => {
              done()
            })
          }),
      })
    })
  })

const refuses = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = new WebSocket(`ws://127.0.0.1:${String(port)}/link`)
    socket.addEventListener('open', () => {
      socket.close()
      resolve(false)
    })
    socket.addEventListener('error', () => {
      resolve(true)
    })
  })

interface Gate {
  promise: Promise<void>
  release: () => void
}

const gate = (): Gate => {
  let release: () => void = () => undefined
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

/**
 * Opens a link at the address with an input port `page-input` and an output port.
 */
const openTestLink = async (address: string) => {
  const channel = await webSocketChannel(new WebSocket(address))
  const link = await openLink(channel, [
    { id: 'page-input', kind: 'input' },
    { id: 'reader', kind: 'output' },
  ])
  return { link, input: link.ports['page-input'], reader: link.ports.reader }
}

const fieldsOf = (store: unknown) =>
  (store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]?.components[0]?.fields ??
  {}

describe('the workbench scripts of the start script', () => {
  let folder = ''
  let model = ''
  let scripts = ''
  let workbench: Workbench | undefined
  let construct: Promise<Construct> | undefined
  const lines: string[] = []

  const fakeServer = () =>
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
    })

  /**
   * Writes a scripts folder with the script `AppBar`.
   */
  const writeScripts = (code: string, sidecar = sidecarText) => {
    const path = join(folder, 'own-scripts')
    rmSync(path, { recursive: true, force: true })
    cpSync(baseScripts, path, { recursive: true })
    writeFileSync(join(path, 'AppBar.ts'), code)
    writeFileSync(join(path, 'AppBar.script.json'), sidecar)
    return path
  }

  const options = (extra: Parameters<typeof startWorkbench>[0] = {}) => ({
    model,
    scripts,
    views: join(folder, 'views'),
    viewTypes: false,
    port: 0,
    hubPort: 0,
    log: (line: string) => lines.push(line),
    ...extra,
  })

  const run = async (extra: Parameters<typeof startWorkbench>[0] = {}) => {
    workbench = await startWorkbench(options(extra))
    construct = hostModule.startConstruct.mock.results.at(-1)?.value as Promise<Construct>
    return workbench
  }

  const hubOf = async () => (await (construct as Promise<Construct>)).hub

  const stateFile = () => join(model, 'state.json')

  /**
   * Writes `state.json` in one step: a temporary file and a rename.
   */
  const writeState = (text: string) => {
    writeFileSync(`${stateFile()}.tmp`, text)
    renameSync(`${stateFile()}.tmp`, stateFile())
  }

  /**
   * A hand edit: writes `state.json` with a new title of the first component.
   */
  const handEdit = (title: string) => {
    const edited = JSON.parse(readFileSync(stateFile(), 'utf8')) as {
      entities: { components: { fields: Record<string, unknown> }[] }[]
    }
    edited.entities[0].components[0].fields[TITLE] = title
    writeState(JSON.stringify(edited))
  }

  beforeEach(() => {
    lines.length = 0
    vite.createServer.mockReset()
    fakeServer()
    hostModule.startConstruct.mockClear()
    folder = mkdtempSync(join(tmpdir(), 'workbench-scripts-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    scripts = writeScripts(readFileSync(join(baseScripts, 'AppBar.ts'), 'utf8'))
  })

  afterEach(async () => {
    await workbench?.close()
    workbench = undefined
    construct = undefined
    expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
    rmSync(folder, { recursive: true, force: true })
  }, 3000)

  it('prints the sidecar without a prop map, and leaves no process', { timeout: 10_000 }, async () => {
    const path = writeScripts(
      'export default {}\n',
      JSON.stringify({ componentType: 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34' }),
    )
    const hubPort = await freePort()

    await expect(startWorkbench(options({ scripts: path, hubPort }))).rejects.toThrow(StartError)

    expect(lines.at(-1)).toBe(
      'wishem: the workbench scripts are not correct: AppBar.script.json: the sidecar has no prop map. Run the generator to write it.',
    )
    expect(hostModule.startConstruct).not.toHaveBeenCalled()
    expect(vite.createServer).not.toHaveBeenCalled()
    expect(await untilNone(path, WAIT_LIMIT_MS)).toEqual([])
    expect(await refuses(hubPort)).toBe(true)
  })

  it('stops a start that does not end in the limit, and leaves no process', { timeout: 22_000 }, async () => {
    const path = writeScripts('while (true) {}\nexport default {}\n')
    const started = Date.now()

    await expect(startWorkbench(options({ scripts: path, startTimeoutMs: 2000 }))).rejects.toThrow(StartError)

    const elapsed = Date.now() - started
    expect(elapsed).toBeGreaterThanOrEqual(2000)
    expect(elapsed).toBeLessThanOrEqual(12000)
    expect(lines.at(-1)).toBe(
      'wishem: the workbench scripts are not correct: the script process did not start in 2 seconds',
    )
    expect(await untilNone(path, PROCESS_LIMIT_MS)).toEqual([])
  })

  describe('with the scripts of a test', () => {
    const CODE = `export default {
  start: () => ({ renames: 0 }),
  changed: ({ renames }, { event }) => (event.props.includes('title') ? { renames: (renames ?? 0) + 1 } : undefined),
}
`

    it('writes the authored state, and does not loop', { timeout: 30_000 }, async () => {
      scripts = writeScripts(CODE)
      const started = await run()
      const hub = await hubOf()
      const { link, input, reader } = await openTestLink(started.linkUrl)
      try {
        // The write of `start` is in the part `store` and then in `state.json`.
        expect(fieldsOf(reader.read().store)[RENAMES]).toBe(0)
        await vi.waitFor(
          () => {
            expect(fieldsOf(JSON.parse(readFileSync(stateFile(), 'utf8')) as unknown)[RENAMES]).toBe(0)
          },
          { timeout: WAIT_LIMIT_MS },
        )

        // A rename: the handler of `changed` adds 1 one time, and sends no `changed` for its own write.
        const inputsBefore = hub.record().length
        expect(
          (await input.submit(storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'A' }))).ok,
        ).toBe(true)
        expect(fieldsOf(reader.read().store)).toMatchObject({ [TITLE]: 'A', [RENAMES]: 1 })
        await vi.waitFor(
          () => {
            expect(fieldsOf(JSON.parse(readFileSync(stateFile(), 'utf8')) as unknown)).toMatchObject({
              [TITLE]: 'A',
              [RENAMES]: 1,
            })
          },
          { timeout: WAIT_LIMIT_MS },
        )

        // A hand edit: the first `store/replace-model` of the record, from the source `files`.
        handEdit('Hand edit')
        await vi.waitFor(
          () => {
            expect(fieldsOf(reader.read().store)).toMatchObject({ [TITLE]: 'Hand edit', [RENAMES]: 2 })
          },
          { timeout: WAIT_LIMIT_MS },
        )

        const record = hub.record().slice(inputsBefore)
        expect(record.map((entry) => `${entry.source}:${entry.type}`)).toEqual([
          'page-input:store/set-field',
          'files:store/replace-model',
        ])
        expect(hub.record().filter((entry) => entry.type === 'store/replace-model')).toHaveLength(1)
      } finally {
        link.close()
      }
    })

    it('gives a handler the entry of a hash of the byte index bytes', { timeout: 10_000 }, async () => {
      const HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
      scripts = writeScripts(`export default {
  changed: (_props, { bytes }) => ({ renames: bytes('${HASH}')?.width ?? -1 }),
}
`)
      const started = await run()
      const { link, input, reader } = await openTestLink(started.linkUrl)
      try {
        const added = await input.submit(
          byteIndexInputs('bytes').add({ hash: HASH, mediaType: 'image/png', size: 75, width: 7, height: 2 }),
        )
        expect(added.ok).toBe(true)

        const renamed = await input.submit(
          storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'A' }),
        )

        expect(renamed.ok).toBe(true)
        expect(fieldsOf(reader.read().store)[RENAMES]).toBe(7)
      } finally {
        link.close()
      }
    })

    it('gives the source of a change by a handler as its script', { timeout: 10_000 }, async () => {
      scripts = writeScripts(CODE)
      const started = await run()
      const hub = await hubOf()
      const { link, input, reader } = await openTestLink(started.linkUrl)
      try {
        await input.submit(storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'A' }))

        const last = hub.record().at(-1)
        expect(last).toMatchObject({ source: 'page-input', type: 'store/set-field' })
        expect(scriptWrites(reader.read().update as UpdatePart)).toEqual([
          { script: 'AppBar', store: 'store', component: APP_BAR_COMPONENT, field: RENAMES, value: 1 },
        ])
      } finally {
        link.close()
      }
    })

    it('undoes the writes of the handlers with their input on a rewind', { timeout: 10_000 }, async () => {
      scripts = writeScripts(CODE)
      const started = await run()
      const { link, input, reader } = await openTestLink(started.linkUrl)
      try {
        const first = await input.submit(
          storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'A' }),
        )
        await input.submit(storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'B' }))
        expect(fieldsOf(reader.read().store)).toMatchObject({ [TITLE]: 'B', [RENAMES]: 2 })
        if (!first.ok) {
          expect.fail('the first rename failed')
        }

        expect((await input.submit(hubInputs.rewind(first.seq))).ok).toBe(true)

        expect(fieldsOf(reader.read().store)).toMatchObject({ [TITLE]: 'A', [RENAMES]: 1 })
        await vi.waitFor(
          () => {
            expect(fieldsOf(JSON.parse(readFileSync(stateFile(), 'utf8')) as unknown)).toMatchObject({
              [TITLE]: 'A',
              [RENAMES]: 1,
            })
          },
          { timeout: WAIT_LIMIT_MS },
        )
      } finally {
        link.close()
      }
    })
  })

  describe('a start that fails after the script host started', () => {
    it('closes the script host when the port of the hub is in use', { timeout: 15_000 }, async () => {
      const held = await occupyPort()
      try {
        await expect(startWorkbench(options({ hubPort: held.port }))).rejects.toThrow(StartError)
      } finally {
        await held.free()
      }

      expect(lines).toContain(`wishem: port ${String(held.port)} is in use`)
      expect(lines.some((line) => line.startsWith('wishem: workbench scripts run in the process'))).toBe(true)
      expect(await untilNone(scripts, PROCESS_LIMIT_MS)).toEqual([])
    })

    it('closes the script host when the tool server cannot start', { timeout: 15_000 }, async () => {
      const held = await occupyPort()
      try {
        await expect(startWorkbench(options({ toolPort: held.port }))).rejects.toThrow(StartError)
      } finally {
        await held.free()
      }

      expect(lines.some((line) => line.startsWith('wishem: the tool server cannot start on 127.0.0.1:'))).toBe(true)
      expect(await untilNone(scripts, PROCESS_LIMIT_MS)).toEqual([])
    })

    it(
      'closes the construct and the script host when the construct manager cannot attach',
      { timeout: 10_000 },
      async () => {
        const actual = await vi.importActual<typeof import('@thrashplay/wishem-host-nodejs')>(
          '@thrashplay/wishem-host-nodejs',
        )
        let hub: Hub | undefined
        hostModule.startConstruct.mockImplementationOnce(
          (constructOptions: Parameters<typeof actual.startConstruct>[0]) =>
            actual.startConstruct({
              ...constructOptions,
              onStart: async (started: Hub) => {
                await constructOptions.onStart?.(started)
                hub = started
                started.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
              },
            }),
        )

        await expect(startWorkbench(options({ product: sampleProduct }))).rejects.toThrow(CONSTRUCT_MANAGER_ID)

        expect(hub?.status).toBe('stopped')
        expect(await untilNone(scripts, PROCESS_LIMIT_MS)).toEqual([])
      },
    )

    it('closes the script host when the page server cannot start', { timeout: 15_000 }, async () => {
      vite.createServer.mockResolvedValue({
        listen: () => Promise.reject(new Error('the page failed')),
        httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
        close: () => Promise.resolve(),
      })

      await expect(startWorkbench(options())).rejects.toThrow('the page failed')

      expect(await untilNone(scripts, PROCESS_LIMIT_MS)).toEqual([])
    })
  })

  describe('the start of the scripts', () => {
    /**
     * Holds `onStart` of the construct at its entry. `entered` resolves with the hub.
     */
    const holdAtStart = async () => {
      const actual = await vi.importActual<typeof import('@thrashplay/wishem-host-nodejs')>(
        '@thrashplay/wishem-host-nodejs',
      )
      const entered = new Promise<Hub>((resolve) => {
        hostModule.startConstruct.mockImplementationOnce(
          (constructOptions: Parameters<typeof actual.startConstruct>[0]) =>
            actual.startConstruct({
              ...constructOptions,
              onStart: async (hub: Hub) => {
                resolve(hub)
                await constructOptions.onStart?.(hub)
              },
            }),
        )
      })
      return { entered }
    }

    it('starts the scripts before a hand edit that a person saves during the start', { timeout: 10_000 }, async () => {
      const hold = gate()
      const hubPort = await freePort()
      const { entered } = await holdAtStart()
      const starting = startWorkbench(options({ hubPort, holdScriptsStart: hold.promise }))
      const hub = await entered
      expect(hub.record()).toEqual([])
      try {
        expect(await refuses(hubPort)).toBe(true)
        handEdit('Hand edit')
      } finally {
        hold.release()
      }
      workbench = await starting
      const reader = hub.attach({ id: 'reader', kind: 'output' })
      await vi.waitFor(
        () => {
          expect(fieldsOf(reader.read().store)).toMatchObject({ [TITLE]: 'Hand edit', [RENAMES]: 1 })
        },
        { timeout: WAIT_LIMIT_MS },
      )

      const types = hub.record().map((entry) => entry.type)
      expect(types.indexOf('update/start')).toBe(0)
      expect(types.indexOf('store/replace-model')).toBeGreaterThan(0)
    })

    it(
      'serves the link only after the start, and puts update/start before an input of a client',
      { timeout: 10_000 },
      async () => {
        const hold = gate()
        const hubPort = await freePort()
        const { entered } = await holdAtStart()
        const starting = startWorkbench(options({ hubPort, holdScriptsStart: hold.promise }))
        const hub = await entered
        expect(hub.record()).toEqual([])
        expect(await refuses(hubPort)).toBe(true)

        hold.release()
        workbench = await starting
        const { link, input } = await openTestLink(workbench.linkUrl)
        try {
          expect(
            (await input.submit(storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'A' }))).ok,
          ).toBe(true)
        } finally {
          link.close()
        }

        expect(
          hub
            .record()
            .map((entry) => `${entry.source}:${entry.type}`)
            .slice(0, 2),
        ).toEqual(['scripts:update/start', 'page-input:store/set-field'])
      },
    )
  })
})
