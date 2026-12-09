// @vitest-environment node
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const appBarSidecar = join(import.meta.dirname, 'views', 'AppBar.view.json')
const PAGE_LIMIT_MS = 15000
const PLAY_LIMIT_MS = 20000
const PART_LIMIT_MS = 10000
const START_LIMIT_MS = 40000
const STEP_LIMIT_MS = 5000

/**
 * Resolves when `check` holds. The caller names the event that makes it true; the wait ends on that event.
 */
const waitFor = <T>(subscribe: (done: (value: T) => void) => () => void, limit: number, what: string) =>
  new Promise<T>((resolve, reject) => {
    let release: () => void = () => undefined
    const timer = setTimeout(() => {
      release()
      reject(new Error(`timeout: ${what}`))
    }, limit)
    release = subscribe((value) => {
      clearTimeout(timer)
      release()
      resolve(value)
    })
  })

/**
 * A start, a connect, a submit, or a call: it has its own limit below the timeout of the test.
 */
const step = <T>(promise: Promise<T>, what: string, ms = STEP_LIMIT_MS) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

describe('a change through the tool server reaches a running product construct', () => {
  let folder = ''
  let workbench: Workbench | undefined
  const cleanups: (() => Promise<void> | void)[] = []
  const lines: string[] = []
  const lineListeners = new Set<() => void>()

  /**
   * Resolves with the first line that has the text, in the lines so far or in the next lines.
   */
  const line = (text: string, limit: number) =>
    waitFor<string>(
      (done) => {
        const check = () => {
          const found = lines.find((entry) => entry.includes(text))
          if (found !== undefined) {
            done(found)
          }
        }
        lineListeners.add(check)
        check()
        return () => lineListeners.delete(check)
      },
      limit,
      `the line "${text}":\n${lines.join('\n')}`,
    )

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-play-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    mkdirSync(join(folder, 'views'))
    cpSync(appBarSidecar, join(folder, 'views', 'AppBar.view.json'))
    cpSync(join(sample, 'model'), join(folder, 'product'), { recursive: true })
    cpSync(join(sample, 'views', 'react'), join(folder, 'product-views'), { recursive: true })
    cpSync(join(sample, 'scripts'), join(folder, 'product-scripts'), { recursive: true })
  })

  afterEach(async () => {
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

  it('shows the new value and the new entity in the model of the construct play', { timeout: 120000 }, async () => {
    workbench = await step(
      startWorkbench({
        model: join(folder, 'model'),
        views: join(folder, 'views'),
        product: join(folder, 'product'),
        productViews: join(folder, 'product-views'),
        productScripts: join(folder, 'product-scripts'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (text) => {
          lines.push(text)
          lineListeners.forEach((listener) => {
            listener()
          })
        },
      }),
      'the start of the workbench',
      START_LIMIT_MS,
    )
    await line('wishem: workbench at', PAGE_LIMIT_MS)

    const socket = new WebSocket(workbench.linkUrl)
    const channel = await step(webSocketChannel(socket), 'the channel of the workbench link')
    const workbenchLink = await step(
      openLink(channel, [{ id: 'tester', kind: 'input' }]),
      'the open of the workbench link',
    )
    cleanups.push(() => {
      workbenchLink.close()
    })
    await step(workbenchLink.ports.tester.submit(constructInputs.start('play')), 'the start of the play construct')
    const playLine = await line('construct play runs, link at', PLAY_LIMIT_MS)
    const address = /link at (ws:\/\/\S+)/.exec(playLine)?.[1] ?? ''

    const playSocket = new WebSocket(address)
    const play = await step(
      webSocketChannel(playSocket).then((playChannel) => openLink(playChannel, [{ id: 'reader', kind: 'output' }])),
      'the link of the play construct',
    )
    cleanups.push(() => {
      play.close()
    })
    const reader = play.ports.reader

    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'test', version: '1.0.0' })
    await step(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      'the connect of the client',
    )
    cleanups.push(() => client.close())
    cleanups.push(() => session.close())

    const set = await step(
      client.callTool({
        name: 'setField',
        arguments: { target: 'product', component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 1000 },
      }),
      'the call of setField',
    )
    const add = await step(
      client.callTool({
        name: 'addEntity',
        arguments: { target: 'product', components: [{ type: COUNTER_TYPE, fields: { [COUNT_FIELD]: 7 } }] },
      }),
      'the call of addEntity',
    )
    expect(set.isError).not.toBe(true)
    expect(add.isError).not.toBe(true)
    const entity = (add.structuredContent as { entity: string }).entity

    const store = () => reader.read().store as Model
    const ready = () => {
      const counter = store()
        .entities.flatMap((e) => e.components)
        .find((c) => c.id === COUNTER_COMPONENT)
      return store().entities.some((e) => e.id === entity) && (counter?.fields[COUNT_FIELD] as number) >= 1000
    }
    await waitFor<undefined>(
      (done) => {
        if (ready()) {
          done(undefined)
          return () => undefined
        }
        return reader.subscribe(() => {
          if (ready()) {
            done(undefined)
          }
        })
      },
      PART_LIMIT_MS,
      `the new part:\n${JSON.stringify(store())}`,
    )

    expect(ready()).toBe(true)
  })
})
