// @vitest-environment node
// The proof of the wish of the change 2334-stage-types, with the real processes of the workbench.
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { agentInputs, newWishId, type AgentAdapter, type AgentPart } from '@thrashplay/wishem-agent'
import { createScriptedAdapter, type AgentScript } from '@thrashplay/wishem-agent/adapters/scripted'
import type { Model } from '@thrashplay/wishem-core'
import { png, type PngImage } from '@thrashplay/wishem-scripts/png'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { resolveArguments, type Results } from './test/call-references.js'
import { untilNoProcess } from './test/code-guide.js'

const START_MS = 30_000
const IMPORT_MS = 10_000
const WISH_MS = 60_000
const CALL_MS = 20_000
const SETTLED_MS = 30_000
const FILE_MS = 15_000
const CLOSE_MS = 20_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 240_000
const HOOK_MS = 75_000

const packageRoot = join(import.meta.dirname, '..')
const LAUNCHER = join(packageRoot, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')
const STAGES = join(packageRoot, '..', 'image-pipeline', 'stages')
const FIXTURES = join(packageRoot, 'tests', 'fixtures', 'stage-type')

interface ProjectPaths {
  root: string
  workbenchModel: string
  workbenchViews: string
  productModel: string
  productViews: string
  productTests: string
}

interface View {
  settled: boolean
  active?: string
  problems: string[]
  stages: { typeLabel: string; output: { image: string }[] }[]
}

interface Sidecar {
  componentType: string
  stage: Record<string, unknown>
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

const read = (file: string) => readFileSync(file, 'utf8')

const json = (file: string) => JSON.parse(read(file)) as unknown

const hashOf = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`

/**
 * The rows of pixels of a picture, each pixel as `r,g,b,a`.
 */
const rowsOf = ({ width, height, data }: PngImage) =>
  Array.from({ length: height }, (_row, y) =>
    Array.from({ length: width }, (_column, x) => data.slice((y * width + x) * 4, (y * width + x + 1) * 4).join(',')),
  )

/**
 * The text of each file under a folder, by its path.
 */
const filesOf = (folder: string) =>
  Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((file) => [file, read(file)]),
  )

/**
 * Expected times (local): the proof 2 s and the derived type 1 s, each with the start, the wish, and the close.
 */
describe('a stage type of a wish', () => {
  let root = ''
  const workbenches: Workbench[] = []
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-stage-type-'))
  })

  afterEach(async () => {
    try {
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
      expect(await untilNoProcess(root, NO_PROCESS_MS)).toEqual([])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }, HOOK_MS)

  /**
   * A workbench of a new project whose agent does `calls` with the scripted adapter. A text of `texts` in an argument
   * gives its value. A reference `$n.componentType` or `$n.asset` names what call `n` added.
   */
  const open = async (calls: AgentScript['calls'], texts: () => Record<string, string>) => {
    // The launcher is not a dependency of this package, so the path is a value that TypeScript does not follow.
    const { newProject } = (await import(LAUNCHER)) as { newProject: (folder: string) => Promise<ProjectPaths> }
    const project = await newProject(join(root, 'game'))
    const lines: string[] = []

    const model = (id: 'store' | 'product') => workbench.hub.read()[id] as Model
    const addedBy: Record<string, (() => Record<string, unknown>) | undefined> = {
      addStageType: () => ({
        componentType: model('store').definitions.find(({ label }) => label === 'Flip')?.id,
      }),
      addImageAsset: () => ({ asset: model('product').assets[0]?.id }),
    }
    const agent: AgentAdapter = {
      name: 'scripted',
      // One scripted adapter for each call, because an argument can name what an earlier call added.
      run: async (request, context) => {
        const results: Results = new Map()
        for (const [index, call] of calls.entries()) {
          const given = Object.fromEntries(
            Object.entries(call.arguments).map(([key, value]) => [key, texts()[value as string] ?? value]),
          )
          const args = resolveArguments(given, index + 1, results)
          const end = await createScriptedAdapter({ calls: [{ tool: call.tool, arguments: args }], reply: '' }).run(
            request,
            context,
          )
          if (!end.ok) {
            return end
          }
          const added = addedBy[call.tool]?.()
          if (added !== undefined) {
            results.set(index + 1, added)
          }
        }
        return { ok: true, reply: 'Done.' }
      },
    }

    const workbench: Workbench = await within(
      startWorkbench({
        model: project.workbenchModel,
        scripts: join(project.root, 'workbench', 'scripts'),
        views: project.workbenchViews,
        product: project.productModel,
        productScripts: join(project.root, 'product', 'scripts'),
        productViews: project.productViews,
        productTests: project.productTests,
        port: 0,
        hubPort: 0,
        viewTypes: false,
        agent,
        log: (line) => lines.push(line),
      }),
      START_MS,
      'the start of the workbench',
    )
    workbenches.push(workbench)
    return { project, workbench, lines }
  }

  /**
   * Sends one wish and waits for its end.
   */
  const wishFor = async ({ workbench, lines }: { workbench: Workbench; lines: string[] }, text: string) => {
    const wish = newWishId()
    const input = workbench.hub.attach({ id: 'stage-type-test', kind: 'input' })
    expect(await input.submit(agentInputs.wish({ wish, text }))).toMatchObject({ ok: true })
    await vi.waitFor(
      () => {
        const entry = (workbench.hub.read().agent as AgentPart).wishes.find((candidate) => candidate.wish === wish)
        expect(entry?.status, lines.join('\n')).toBe('done')
      },
      { timeout: WISH_MS, interval: 100 },
    )
  }

  it(
    'the proof of the wish: each row of the picture of the asset is the reversed row of arrow.png',
    { timeout: TEST_MS },
    async () => {
      const code = read(join(FIXTURES, 'Flip.ts'))
      const arrow = readFileSync(join(FIXTURES, 'arrow.png'))
      const mirrored = rowsOf(png.decode(arrow)).map((row) => row.toReversed())
      expect(mirrored).not.toEqual(rowsOf(png.decode(arrow)))
      const texts: Record<string, string> = { '<Flip.ts>': code }
      const started = await open(json(join(FIXTURES, 'calls.json')) as AgentScript['calls'], () => texts)
      const { project, workbench, lines } = started

      // The import of the file into the workbench byte storage, as the page does it.
      const imported = await fetch(new URL('import?store=workbench&name=arrow.png', workbench.pageUrl), {
        method: 'POST',
        headers: { Origin: new URL(workbench.pageUrl).origin, 'Content-Type': 'image/png' },
        body: new Uint8Array(arrow),
        signal: AbortSignal.timeout(IMPORT_MS),
      })
      expect(imported.status).toBe(200)
      texts['<arrow.png>'] = ((await imported.json()) as { hash: string }).hash

      await wishFor(started, 'Make a stage that flips the picture left to right')

      const session = workbench.tools.openSession(newWishId())
      const client = new Client({ name: 'stage-type', version: '1.0.0' })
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
      const { definitions, assets } = workbench.hub.read().product as Model
      const asset = assets[0]?.id
      // The asset `arrow`: the value of its component `Name`.
      const nameType = definitions.find(({ label }) => label === 'Name')?.id
      expect(Object.values(assets[0]?.components.find(({ type }) => type === nameType)?.fields ?? {})).toEqual([
        'arrow',
      ])

      await vi.waitFor(
        async () => {
          const result = await within(
            client.callTool({ name: 'readPipeline', arguments: { asset } }),
            CALL_MS,
            'the call of readPipeline',
          )
          const view = result.structuredContent as View
          const why = `${JSON.stringify(result)}\n${lines.join('\n')}`
          expect(view.settled, why).toBe(true)
          expect(view.problems, why).toEqual([])
          expect(
            view.stages.map((stage) => stage.typeLabel),
            why,
          ).toEqual(['File', 'Flip'])
          expect(view.active, why).not.toBe(texts['<arrow.png>'])
          expect(view.stages[1]?.output, why).toHaveLength(1)
        },
        { timeout: SETTLED_MS, interval: 200 },
      )

      await vi.waitFor(
        () => {
          const { files } = json(join(project.productModel, 'asset-files.json')) as {
            files: { path: string; asset: string }[]
          }
          const path = files.find((file) => file.asset === asset)?.path ?? ''
          expect(rowsOf(png.decode(readFileSync(join(project.productModel, path))))).toEqual(mirrored)
        },
        { timeout: FILE_MS, interval: 100 },
      )
      expect(hashOf(readFileSync(join(FIXTURES, 'arrow.png')))).toBe(texts['<arrow.png>'])

      const scripts = join(project.root, 'workbench', 'scripts')
      await vi.waitFor(
        () => {
          expect(read(join(scripts, 'Flip.ts'))).toBe(code)
          expect((json(join(scripts, 'Flip.script.json')) as Sidecar).stage).toEqual({ each: true })
        },
        { timeout: FILE_MS, interval: 100 },
      )
    },
  )

  it(
    'derived: the project gets a copy of File, and the stages of Wishem do not change',
    { timeout: TEST_MS },
    async () => {
      const before = filesOf(STAGES)
      const started = await open(
        [{ tool: 'deriveStageType', arguments: { from: 'File', label: 'My file' } }],
        () => ({}),
      )
      const { project } = started

      await wishFor(started, 'Make my own file stage')

      const scripts = join(project.root, 'workbench', 'scripts')
      await vi.waitFor(
        () => {
          expect(read(join(scripts, 'MyFile.ts'))).toBe(read(join(STAGES, 'File.ts')))
          expect((json(join(scripts, 'MyFile.script.json')) as Sidecar).stage).toEqual({ from: 'File' })
          expect(read(join(project.workbenchViews, 'MyFile.tsx'))).toBe(read(join(STAGES, 'views', 'File.tsx')))
        },
        { timeout: FILE_MS, interval: 100 },
      )
      expect(filesOf(STAGES)).toEqual(before)
    },
  )
})
