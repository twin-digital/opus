// @vitest-environment node
// A helper file written through the tool server, or saved by hand, reaches a running play construct and the page server.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { pageClient, reloaded, updated, within } from './hmr-test-support.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
// Limits are 3 times the expected time or more; the timeout of each test exceeds the sum of its waits.
const START_MS = 40_000
const PLAY_MS = 20_000
const WAIT_MS = 20_000
const CALL_MS = 15_000
const TEST_MS = 120_000
const SAVE_WAIT_MS = 6_000
const SAVE_ATTEMPTS = 3

const COUNT_SCRIPT = [
  "import type { Handlers } from './Count.script.gen.js'",
  "import { STEP } from './rules.ts'",
  '',
  'export default {',
  "  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + STEP } : undefined),",
  '} satisfies Handlers',
  '',
].join('\n')
const rules = (step: number) => `export const STEP = ${String(step)}\n`
// Line 4 is not correct TypeScript.
const BROKEN_RULES = '// the step of the count\n\nexport const STEP = 1\nexport const = 5\n'
const PICTURE = (label: string) => `export const LABEL = '${label}'\n`
const COUNT_VIEW = [
  "import type { ViewTools } from '@thrashplay/wishem-renderer-react'",
  "import { LABEL } from './picture.tsx'",
  '',
  'interface Props {',
  '  count: number | undefined',
  '  wishem: ViewTools',
  '}',
  '',
  'const Count = ({ count }: Props) => (count === undefined ? null : <p>{LABEL} {count}</p>)',
  '',
  'export default Count',
  '',
].join('\n')

describe('a helper file reaches a running game and the page server', { timeout: TEST_MS }, () => {
  let folder = ''
  let workbench: Workbench | undefined
  const cleanups: (() => Promise<void> | void)[] = []
  const lines: string[] = []
  const page = pageClient(() => workbench?.pageUrl)

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-helper-tools-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    mkdirSync(join(folder, 'views'))
    cpSync(appBarSidecar, join(folder, 'views', 'AppBar.view.json'))
    cpSync(join(sample, 'model'), join(folder, 'product'), { recursive: true })
    cpSync(join(sample, 'views', 'react'), join(folder, 'product-views'), { recursive: true })
    cpSync(join(sample, 'scripts'), join(folder, 'product-scripts'), { recursive: true })
    writeFileSync(join(folder, 'product-scripts', 'Count.ts'), COUNT_SCRIPT)
    writeFileSync(join(folder, 'product-scripts', 'rules.ts'), rules(1))
    writeFileSync(join(folder, 'product-views', 'Count.tsx'), COUNT_VIEW)
    writeFileSync(join(folder, 'product-views', 'picture.tsx'), PICTURE('Count'))
  })

  afterEach(async () => {
    page.closeSockets()
    for (const cleanup of cleanups.splice(0).reverse()) {
      try {
        await cleanup()
      } catch {
        // Each cleanup runs.
      }
    }
    await workbench?.close().catch(() => undefined)
    workbench = undefined
    lines.length = 0
    rmSync(folder, { recursive: true, force: true })
  })

  const start = async () => {
    workbench = await within(
      'the start of the workbench',
      startWorkbench({
        model: join(folder, 'model'),
        views: join(folder, 'views'),
        product: join(folder, 'product'),
        productViews: join(folder, 'product-views'),
        productScripts: join(folder, 'product-scripts'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (text) => lines.push(text),
      }),
      START_MS,
    )
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'test', version: '1.0.0' })
    await within(
      'the connect of the client',
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      CALL_MS,
    )
    cleanups.push(() => client.close())
    cleanups.push(() => session.close())
    return (name: string, args: Record<string, unknown>) =>
      within(`the call of ${name}`, client.callTool({ name, arguments: args }), CALL_MS)
  }

  /**
   * Starts the construct play and gives its reader port. The start is complete when the first count is there.
   */
  const startPlay = async (): Promise<Port> => {
    const started = workbench
    if (started === undefined) {
      throw new Error('the workbench is not started')
    }
    const workbenchLink = await within(
      'the workbench link',
      webSocketChannel(new WebSocket(started.linkUrl)).then((channel) =>
        openLink(channel, [{ id: 'tester', kind: 'input' }]),
      ),
      CALL_MS,
    )
    cleanups.push(() => {
      workbenchLink.close()
    })
    await within(
      'the start of the play construct',
      workbenchLink.ports.tester.submit(constructInputs.start('play')),
      CALL_MS,
    )
    const address = await within('the play line', playAddress(), PLAY_MS)
    const play = await within(
      'the link of the play construct',
      webSocketChannel(new WebSocket(address)).then((channel) => openLink(channel, [{ id: 'reader', kind: 'output' }])),
      CALL_MS,
    )
    cleanups.push(() => {
      play.close()
    })
    return play.ports.reader
  }

  const playAddress = () =>
    new Promise<string>((resolve) => {
      const find = () => /construct play runs, link at (ws:\/\/\S+)/.exec(lines.join('\n'))?.[1]
      const timer = setInterval(() => {
        const found = find()
        if (found !== undefined) {
          clearInterval(timer)
          resolve(found)
        }
      }, 50)
      cleanups.push(() => {
        clearInterval(timer)
      })
    })

  const countOf = (reader: Port): number | undefined =>
    (reader.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD] as number | undefined

  const reloadError = (reader: Port) => (reader.read().update as UpdatePart | undefined)?.reloadError ?? null

  /**
   * Resolves when `check` holds, at the start or at a change of a part of the reader.
   */
  const until = (reader: Port, check: () => boolean, ms: number, what: string) =>
    within(
      what,
      new Promise<void>((resolve) => {
        if (check()) {
          resolve()
          return
        }
        const release = reader.subscribe(() => {
          if (check()) {
            release()
            resolve()
          }
        })
        cleanups.push(release)
      }),
      ms,
    )

  it(
    'adds the new step at each next tick after writeHelper of rules.ts, with no restart',
    { timeout: TEST_MS },
    async () => {
      const call = await start()
      const reader = await startPlay()
      await until(reader, () => countOf(reader) !== undefined, WAIT_MS, 'the first count')
      const seen: number[] = []
      const stop = reader.subscribe(() => {
        const count = countOf(reader)
        if (count !== undefined && count !== seen.at(-1)) {
          seen.push(count)
        }
      })
      cleanups.push(stop)
      const before = countOf(reader) ?? 0

      const result = await call('writeHelper', {
        target: 'product',
        folder: 'scripts',
        file: 'rules.ts',
        code: rules(10),
      })
      expect(result.isError).not.toBe(true)

      const steps = () => seen.slice(1).map((count, index) => count - (seen[index] ?? 0))
      await until(
        reader,
        () => {
          const list = steps()
          const first = list.indexOf(10)
          return first >= 0 && list.length - first >= 3
        },
        WAIT_MS,
        `three ticks with the step 10 (counts: ${seen.join(',')})`,
      )
      const list = steps()
      expect(list.slice(list.indexOf(10)).every((step) => step === 10)).toBe(true)
      expect(Math.min(...seen)).toBeGreaterThanOrEqual(before)
      expect(seen.every((count, index) => index === 0 || count > (seen[index - 1] ?? 0))).toBe(true)
    },
  )

  it(
    'gives reloadError with rules.ts:4 for a hand edit with a syntax error, and clears it for a correct save',
    { timeout: TEST_MS },
    async () => {
      await start()
      const reader = await startPlay()
      await until(reader, () => countOf(reader) !== undefined, WAIT_MS, 'the first count')
      const file = join(folder, 'product-scripts', 'rules.ts')

      writeFileSync(file, BROKEN_RULES)
      await until(reader, () => reloadError(reader) !== null, WAIT_MS, 'reloadError after the broken save')
      expect(reloadError(reader)?.message).toContain('rules.ts:4')

      // The watcher drops a change that follows a change within 50 ms, so the save repeats until the error goes.
      for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt += 1) {
        writeFileSync(file, rules(attempt + 1))
        try {
          await until(
            reader,
            () => reloadError(reader) === null,
            SAVE_WAIT_MS,
            'the end of reloadError after a correct save',
          )
          break
        } catch (error) {
          if (attempt === SAVE_ATTEMPTS) {
            throw error
          }
        }
      }
      expect(reloadError(reader)).toBeNull()
    },
  )

  it(
    'sends an update message for Count.tsx and no full reload after writeHelper of views/picture.tsx',
    { timeout: TEST_MS },
    async () => {
      const call = await start()
      await page.loadNote('/@wishem/product-views.json', '/Count.tsx')
      const socket = await page.openSocket()

      const result = await call('writeHelper', {
        target: 'product',
        folder: 'views',
        file: 'picture.tsx',
        code: PICTURE('Total'),
      })
      expect(result.isError).not.toBe(true)

      await socket.waitFor('update message for Count.tsx', updated('Count.tsx'))
      expect(reloaded(socket.messages)).toBe(false)
    },
  )
})
