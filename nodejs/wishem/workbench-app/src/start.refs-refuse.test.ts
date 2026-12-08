// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storeInputs } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { startWorkbench } from '../scripts/start.js'
import type { Workbench } from '../scripts/start.js'

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})

const wishem = join(import.meta.dirname, '..', '..')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'refs-write')

const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const C_SPRITE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const H1 = 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae'
const C_ASSET_SPRITE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'

/**
 * The limit of the start of `startWorkbench`.
 */
const START_LIMIT_MS = 10_000
/**
 * The limit of each wait after the start.
 */
const WAIT_LIMIT_MS = 10_000
const NONE_LIMIT_MS = 5000
/**
 * The time for the port of the reader to show an applied input.
 */
const SETTLE_MS = 200

const REFUSED_NO_FIELD = `The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: the component ${C_GENERATOR} of the type "Generator" has no field "image" of the type "bytes" that accepts "image/*".`
const REFUSED = `The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: no component has the ID ${C_SPRITE}.`

interface Entities {
  entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
}

const componentOf = (state: unknown, id: string) =>
  (state as Entities).entities.flatMap((entity) => entity.components).find((component) => component.id === id)

/**
 * Rejects when the promise does not settle in `limitMs`.
 */
const within = <T>(promise: Promise<T>, limitMs: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} did not end in ${String(limitMs)} ms`))
    }, limitMs)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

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

/**
 * Writes a file in one step: a temporary file and a rename.
 */
const writeOnce = (file: string, text: string) => {
  writeFileSync(`${file}.tmp`, text)
  renameSync(`${file}.tmp`, file)
}

describe('a write through a reference that is not valid refuses the input of the workbench', () => {
  let folder = ''
  let workbench: Workbench | undefined
  const lines: string[] = []
  const watchers: { text: string; resolve: () => void }[] = []

  /**
   * Gives a promise that ends at the next line that holds `text`. Make it before the change that causes the line.
   */
  const nextLine = (text: string) =>
    new Promise<void>((resolve) => {
      watchers.push({ text, resolve })
    })

  beforeEach(() => {
    lines.length = 0
    watchers.length = 0
    vite.createServer.mockReset()
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
    })
    folder = mkdtempSync(join(tmpdir(), 'refs-refuse-'))
    cpSync(join(wishem, 'workbench', 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(fixture, 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(wishem, 'sample-product', 'model'), join(folder, 'product'), { recursive: true })
    cpSync(join(fixture, 'product'), join(folder, 'product'), { recursive: true })
    cpSync(join(fixture, 'scripts'), join(folder, 'scripts'), { recursive: true })
  })

  afterEach(async () => {
    await workbench?.close()
    workbench = undefined
    expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
    rmSync(folder, { recursive: true, force: true })
  }, 10_000)

  it('refuses a hand edit and a reload, and keeps the last correct state', { timeout: 115_000 }, async () => {
    workbench = await within(
      startWorkbench({
        model: join(folder, 'model'),
        scripts: join(folder, 'scripts'),
        product: join(folder, 'product'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (line) => {
          lines.push(line)
          watchers
            .splice(0)
            .filter((watcher) => {
              if (line.includes(watcher.text)) {
                watcher.resolve()
                return false
              }
              return true
            })
            .forEach((watcher) => watchers.push(watcher))
        },
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    const link = await openLink(await webSocketChannel(new WebSocket(workbench.linkUrl)), [
      { id: 'page-input', kind: 'input' },
      { id: 'reader', kind: 'output' },
    ])
    try {
      const reader = link.ports.reader
      const promptInPart = () => componentOf(reader.read().store, C_GENERATOR)?.fields[PROMPT]
      const first = await within(
        link.ports['page-input'].submit(storeInputs().setField({ component: C_GENERATOR, field: PROMPT, value: 'a' })),
        WAIT_LIMIT_MS,
        'the input of a',
      )
      expect(first.ok).toBe(true)
      expect(promptInPart()).toBe('a')
      const removed = await within(
        link.ports['page-input'].submit(storeInputs('product').removeComponent({ component: C_SPRITE })),
        WAIT_LIMIT_MS,
        'the removal of the target',
      )
      expect(removed.ok).toBe(true)

      // A hand edit: the prompt changes, so the handler writes through the target that is gone.
      const stateFile = join(folder, 'model', 'state.json')
      await vi.waitFor(
        () => {
          expect(readFileSync(stateFile, 'utf8'), 'the write of the file with prompt a').toContain('"a"')
        },
        { timeout: WAIT_LIMIT_MS, interval: 50 },
      )
      const stateBefore = readFileSync(stateFile, 'utf8')
      const storeBefore = structuredClone(reader.read().store)

      /**
       * Saves `state.json` with the prompt and the target, and checks the refusal at the line of the refused write.
       */
      const handEdit = async (prompt: string, target: string | undefined, refusal: string, what: string) => {
        const data = JSON.parse(stateBefore) as Entities
        const part = componentOf(data, C_GENERATOR)
        if (part === undefined) {
          expect.fail('the fixture has no Generator')
        }
        part.fields[PROMPT] = prompt
        if (target !== undefined) {
          part.fields[TARGET] = target
        }
        const refused = nextLine(`${refusal} The input store/replace-model is refused.`)
        const kept = nextLine('wishem: the last correct model stays')
        writeOnce(stateFile, JSON.stringify(data))
        await within(refused, WAIT_LIMIT_MS, `the line of the refused write of ${what}`)
        // The port of the reader shows an applied input after a short time.
        // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
        await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
        expect(reader.read().store).toEqual(storeBefore)
        expect(promptInPart()).toBe('a')
        await within(kept, WAIT_LIMIT_MS, `the line of ${what}`)
        expect(lines).toContain(`wishem: ${refusal} The input store/replace-model is refused.`)
        expect(readFileSync(stateFile, 'utf8')).not.toBe(stateBefore)
        expect(reader.read().store).toEqual(storeBefore)
        expect(promptInPart()).toBe('a')
      }

      // A hand edit: the prompt changes, so the handler writes through the target that is gone.
      await handEdit('c', undefined, REFUSED, 'the hand edit')

      // A hand edit that only the reference gate refuses: the target exists and has no field `image`.
      await handEdit('d', C_GENERATOR, REFUSED_NO_FIELD, 'the second hand edit')

      // A reload: a handler of `reload` writes through the target that is gone.
      const productBefore = structuredClone(reader.read().product)
      const updateBefore = structuredClone(reader.read().update) as { version: unknown; digest: unknown }
      const script = join(folder, 'scripts', 'Generator.ts')
      const reloaded = nextLine('The input update/reload is refused.')
      writeOnce(
        script,
        readFileSync(script, 'utf8').replace(
          'export default {',
          `export default {\n  reload: () => ({ through: { target: { image: '${H1}' } } }),`,
        ),
      )
      await within(reloaded, WAIT_LIMIT_MS, 'the line of the reload')
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
      expect(lines).toContain(`wishem: ${REFUSED} The input update/reload is refused.`)
      expect(reader.read().update).toMatchObject({ version: updateBefore.version, digest: updateBefore.digest })
      expect(reader.read().product).toEqual(productBefore)
      expect(promptInPart()).toBe('a')

      // The next input runs the earlier code: the reload handler made no write.
      const next = await within(
        link.ports['page-input'].submit(
          storeInputs().setField({ component: C_GENERATOR, field: TARGET, value: C_ASSET_SPRITE }),
        ),
        WAIT_LIMIT_MS,
        'the repair of the target',
      )
      expect(next).toMatchObject({ ok: true })
      expect(reader.read().product).toEqual(productBefore)
      expect(promptInPart()).toBe('a')
    } finally {
      link.close()
    }
  })
})
