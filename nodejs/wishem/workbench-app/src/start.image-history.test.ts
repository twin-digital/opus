// @vitest-environment node
// Steps 2, 7, and 10 of "The test guide" of the change 2336-image-history, with the real processes of the workbench.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CallResult } from '../scripts/call-tools.js'
import { startWorkbench, type Workbench, type WorkbenchOptions } from '../scripts/start.js'
import { untilNoProcess } from './test/code-guide.js'

/**
 * Expected times (local): a start 2 s, a call under 1 s, a settled pipeline 2 s, a close 1 s. Each limit is at least 3
 * times that time, and each is below the limit of the test.
 */
const START_MS = 30_000
const CALL_MS = 40_000
const SETTLED_MS = 30_000
const STATES_MS = 30_000
const CLOSE_MS = 20_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 300_000
const HOOK_MS = 75_000
const WAIT_S = 30

const packageRoot = join(import.meta.dirname, '..')
const LAUNCHER = join(packageRoot, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')

interface ProjectPaths {
  root: string
  workbenchModel: string
  workbenchViews: string
  productModel: string
  productViews: string
  productTests: string
}

interface Stage {
  component: string
  settings: Record<string, unknown>
}

interface View {
  settled: boolean
  active?: string
  size: { width?: number; height?: number }
  stages: Stage[]
  result: { component: string }
}

interface Listed {
  key: string
  current: boolean
  active?: string
  missing?: true
  size: { width?: number; height?: number }
  stages: { component: string; fields: Record<string, unknown> }[]
}

interface HistoryFile {
  version: number
  assets: Record<string, { key: string }[]>
}

const within = <T>(promise: Promise<T>, ms: number, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

const pixels = (width: number, height: number, color: string) => ({
  palette: { x: color },
  rows: Array.from({ length: height }, () => 'x'.repeat(width)),
})

describe('the earlier states with the real processes of the workbench', () => {
  let root = ''
  const workbenches: Workbench[] = []
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-image-history-start-'))
  })

  const stop = async () => {
    for (const client of clients.splice(0)) {
      await within(
        client.close().catch(() => undefined),
        CLOSE_MS,
        'the close of a client',
      )
    }
    for (const workbench of workbenches.splice(0)) {
      await within(workbench.close(), CLOSE_MS, 'the close of the workbench')
    }
  }

  afterEach(async () => {
    try {
      await stop()
      expect(await untilNoProcess(root, NO_PROCESS_MS)).toEqual([])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }, HOOK_MS)

  const open = async (options: WorkbenchOptions) => {
    const workbench = await within(
      startWorkbench({ ...options, port: 0, hubPort: 0, viewTypes: false, log: () => undefined }),
      START_MS,
      'the start of the workbench',
    )
    workbenches.push(workbench)
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'image-history-start', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      CALL_MS,
      'the connect of the client',
    )
    clients.push(client)
    return async (tool: string, args: Record<string, unknown>): Promise<CallResult> => {
      const result = await within(client.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent,
      }
    }
  }

  it(
    'steps 2, 7, and 10: three states, a restore after a restart, and missing bytes',
    { timeout: TEST_MS },
    async () => {
      const { newProject } = (await import(LAUNCHER)) as { newProject: (folder: string) => Promise<ProjectPaths> }
      const project = await newProject(join(root, 'game'))
      const start = () =>
        open({
          model: project.workbenchModel,
          scripts: join(project.root, 'workbench', 'scripts'),
          views: project.workbenchViews,
          product: project.productModel,
          productScripts: join(project.root, 'product', 'scripts'),
          productViews: project.productViews,
          productTests: project.productTests,
        })
      type Call = Awaited<ReturnType<typeof start>>

      const ok = async (call: Call, tool: string, args: Record<string, unknown>) => {
        const result = await call(tool, args)
        expect(result.isError, `${tool}: ${result.text}`).toBe(false)
        return result.structured
      }
      const picture = async (call: Call, width: number, height: number, color: string) =>
        (
          (await ok(call, 'putImage', { target: 'workbench', pixels: pixels(width, height, color) })) as {
            hash: string
          }
        ).hash
      const settled = (call: Call, asset: string, check: (view: View) => boolean) =>
        vi.waitFor(
          async () => {
            const view = (await ok(call, 'readPipeline', { asset })) as View
            expect(view.settled, JSON.stringify(view)).toBe(true)
            expect(check(view), JSON.stringify(view)).toBe(true)
            return view
          },
          { timeout: SETTLED_MS, interval: 200 },
        )
      const states = async (call: Call, asset: string) =>
        ((await ok(call, 'listPipelineStates', { asset })) as { states: Listed[] }).states
      const stateWhere = (what: string, call: Call, asset: string, check: (state: Listed) => boolean) =>
        vi.waitFor(
          async () => {
            const listed = await states(call, asset)
            const found = listed.find(check)
            expect(
              found,
              what +
                ' ' +
                JSON.stringify(
                  listed.map(({ key, current, active, size, stages, missing }) => ({
                    key,
                    current,
                    active,
                    size,
                    stages: stages.length,
                    missing,
                  })),
                ),
            ).toBeDefined()
            return found as Listed
          },
          { timeout: STATES_MS, interval: 200 },
        )

      const call = await start()
      const unique = await picture(call, 4, 2, '#3060c0')
      const green = await picture(call, 3, 3, '#20a040')
      const red = await picture(call, 5, 2, '#c03020')
      const { asset } = (await ok(call, 'addImageAsset', { source: 'file', file: unique })) as { asset: string }
      const first = await settled(call, asset, (view) => view.active === unique)
      const fileStage = first.stages[0]?.component ?? ''

      // State 1: the file `unique`, no size, one stage. State 2: the file of green, the size 2 by 2.
      await ok(call, 'setStage', { asset, stage: fileStage, settings: { file: green } })
      await settled(call, asset, (view) => view.stages[0]?.settings.file === green)
      await ok(call, 'setResult', { asset, width: 2, height: 2 })
      const second = await settled(call, asset, (view) => view.size.width === 2 && view.active !== green)
      // State 3: the file of red in the file stage, a second file stage with the file of green, the size 6 by 6.
      await ok(call, 'setStage', { asset, stage: fileStage, settings: { file: red } })
      await ok(call, 'addStage', { asset, type: 'File' })
      const added = await settled(call, asset, (view) => view.stages.length === 2)
      await ok(call, 'setStage', { asset, stage: added.stages[1]?.component ?? '', settings: { file: green } })
      await ok(call, 'setResult', { asset, width: 6, height: 6 })
      const third = await settled(
        call,
        asset,
        (view) => view.size.width === 6 && view.stages[1]?.settings.file === green && view.active !== second.active,
      )

      const secondState = await stateWhere(
        'second',
        call,
        asset,
        (state) =>
          state.stages.length === 1 && state.size.width === 2 && state.active === second.active && !state.current,
      )
      await stateWhere('current', call, asset, (state) => state.current && state.active === third.active)
      await stateWhere('first', call, asset, (state) => state.stages.length === 1 && state.active === unique)

      // Step 2: the file of the history has the states of the asset, newest first.
      const historyFile = join(project.workbenchModel, '.wishem', 'pipeline-history.json')
      await vi.waitFor(
        () => {
          const file = JSON.parse(readFileSync(historyFile, 'utf8')) as HistoryFile
          const keys = (file.assets[asset] ?? []).map(({ key }) => key)
          expect(file.version).toBe(1)
          expect(keys.length).toBeGreaterThanOrEqual(3)
          expect(keys).toContain(secondState.key)
          expect(keys[0]).not.toBe(secondState.key)
        },
        { timeout: STATES_MS, interval: 200 },
      )

      // Step 7: a stop, a start, and a restore of the second state. Each value differs from the current value.
      await stop()
      const again = await start()
      await stateWhere('after restart', again, asset, (state) => state.key === secondState.key && !state.current)
      expect(
        (await ok(again, 'restorePipelineState', { asset, state: secondState.key })) as { ok: boolean },
      ).toMatchObject({ ok: true })
      const restored = await settled(
        again,
        asset,
        (view) => view.active === second.active && view.stages.length === 1 && view.size.width === 2,
      )
      expect(restored.stages[0]?.settings.file).toBe(green)
      expect(restored.size).toEqual({ width: 2, height: 2 })
      expect(restored.active).toBe(second.active)
      expect(restored.stages.map(({ component }) => component)).toEqual([fileStage])
      expect(restored.active).not.toBe(third.active)
      await stateWhere('restored current', again, asset, (state) => state.key === secondState.key && state.current)

      // The state of three stages comes back too.
      const thirdState = await stateWhere('third', again, asset, (state) => state.stages.length === 2 && !state.current)
      await ok(again, 'restorePipelineState', { asset, state: thirdState.key })
      const back = await settled(again, asset, (view) => view.stages.length === 2 && view.size.width === 6)
      expect(back.stages[0]?.settings.file).toBe(red)
      expect(back.active).toBe(third.active)

      // Step 10: the file of the hidden store of the first state is gone while the workbench is stopped.
      await stop()
      // The byte file of the model and the file of the hidden store are the two places of the bytes.
      for (const model of [project.workbenchModel, project.productModel]) {
        for (const file of [join(model, '.wishem', 'blobs', unique), join(model, 'bytes', `${unique}.png`)]) {
          rmSync(file, { force: true })
        }
      }
      const last = await start()
      const gone = await stateWhere('gone', last, asset, (state) => state.active === unique && state.missing === true)
      const refused = await last('restorePipelineState', { asset, state: gone.key })
      expect(refused).toMatchObject({ isError: true })
      expect(refused.text).toContain('state: The bytes of this state are missing.')
      expect(((await ok(last, 'readPipeline', { asset })) as View).stages).toHaveLength(2)
    },
  )
})
