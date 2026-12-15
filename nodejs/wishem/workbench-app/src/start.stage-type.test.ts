// @vitest-environment node
// The proof of the wish of the change 2334-stage-types, with the real processes of the workbench.
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { agentInputs, newWishId, type AgentAdapter, type AgentPart } from '@thrashplay/wishem-agent'
import type { AgentScript } from '@thrashplay/wishem-agent/adapters/scripted'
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

interface Outcome {
  tool: string
  error?: string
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

/**
 * A client of the tool server of one wish session.
 */
const connectTools = async ({ url, token }: { url: string; token: string }) => {
  const client = new Client({ name: 'stage-type', version: '1.0.0' })
  await within(
    client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      }),
    ),
    CALL_MS,
    'the connect of the client',
  )
  return client
}

const callTool = (client: Client, name: string, args: Record<string, unknown>) =>
  within(client.callTool({ name, arguments: args }), CALL_MS, `the call of ${name}`)

/**
 * Waits until the script of `Flip` is loaded and its automatic run of the stage ended. Gives the pipeline.
 */
const untilFlipped = (client: Client, asset: unknown, lines: readonly string[]) =>
  vi.waitFor(
    async () => {
      const result = await callTool(client, 'readPipeline', { asset })
      const view = result.structuredContent as View
      const why = `${JSON.stringify(result)}\n${lines.join('\n')}`
      expect(view.settled, why).toBe(true)
      expect(view.problems, why).toEqual([])
      expect(
        view.stages.map((stage) => stage.typeLabel),
        why,
      ).toEqual(['File', 'Flip'])
      expect(view.stages[1]?.output, why).toHaveLength(1)
      return view
    },
    { timeout: SETTLED_MS, interval: 200 },
  )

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
   * A workbench of a new project whose agent does `calls`. A text of `texts` in an argument gives its value. A reference
   * `$n.componentType` or `$n.asset` names a value of the result of call `n`. `outcomes` holds the result of each call,
   * and the agent stops after an error result.
   */
  const open = async (calls: AgentScript['calls'], texts: () => Record<string, string>) => {
    // The launcher is not a dependency of this package, so the path is a value that TypeScript does not follow.
    const { newProject } = (await import(LAUNCHER)) as { newProject: (folder: string) => Promise<ProjectPaths> }
    const project = await newProject(join(root, 'game'))
    const lines: string[] = []
    const outcomes: Outcome[] = []

    // The scripted adapter of the agent package gives no result of a call, so this adapter calls the tools itself.
    const agent: AgentAdapter = {
      name: 'scripted',
      run: async (request) => {
        const client = await connectTools(request.tools)
        try {
          const results: Results = new Map()
          for (const [index, call] of calls.entries()) {
            const given = Object.fromEntries(
              Object.entries(call.arguments).map(([key, value]) => [key, texts()[value as string] ?? value]),
            )
            const args = resolveArguments(given, index + 1, results)
            // A run can start only after the load of the script, and not while the automatic run works.
            if (call.tool === 'runStage') {
              await untilFlipped(client, args.asset, lines)
            }
            const result = await callTool(client, call.tool, args)
            const error = result.isError === true ? JSON.stringify(result.content) : undefined
            outcomes.push({ tool: call.tool, ...(error === undefined ? {} : { error }) })
            if (error !== undefined) {
              break
            }
            results.set(index + 1, result.structuredContent)
          }
          return { ok: true, reply: 'Done.' }
        } finally {
          await client.close().catch(() => undefined)
        }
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
    return { project, workbench, lines, outcomes }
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
        expect(entry?.status, `${JSON.stringify(entry)}\n${lines.join('\n')}`).toBe('done')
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
      const calls = json(join(FIXTURES, 'calls.json')) as AgentScript['calls']
      const started = await open(calls, () => texts)
      const { project, workbench, lines, outcomes } = started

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
      expect(outcomes, lines.join('\n')).toEqual(calls.map(({ tool }) => ({ tool })))

      const client = await connectTools(workbench.tools.openSession(newWishId()))
      clients.push(client)
      const { definitions, assets } = workbench.hub.read().product as Model
      const asset = assets[0]?.id
      // The asset `arrow`: the value of its component `Name`.
      const nameType = definitions.find(({ label }) => label === 'Name')?.id
      expect(Object.values(assets[0]?.components.find(({ type }) => type === nameType)?.fields ?? {})).toEqual([
        'arrow',
      ])

      const view = await untilFlipped(client, asset, lines)
      expect(view.active).not.toBe(texts['<arrow.png>'])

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
      const { project, lines, outcomes } = started

      await wishFor(started, 'Make my own file stage')
      expect(outcomes, lines.join('\n')).toEqual([{ tool: 'deriveStageType' }])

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

  it(
    'derived from Generate: the script and the view pass the check, with the helper files of both',
    { timeout: TEST_MS },
    async () => {
      const before = filesOf(STAGES)
      const started = await open(
        [{ tool: 'deriveStageType', arguments: { from: 'Generate', label: 'My generate' } }],
        () => ({}),
      )
      const { project, lines, outcomes } = started

      await wishFor(started, 'Make my own generate stage')
      expect(outcomes, lines.join('\n')).toEqual([{ tool: 'deriveStageType' }])

      const scripts = join(project.root, 'workbench', 'scripts')
      await vi.waitFor(
        () => {
          expect(read(join(scripts, 'MyGenerate.ts'))).toBe(read(join(STAGES, 'Generate.ts')))
          expect(read(join(scripts, 'generate-requests.ts'))).toBe(read(join(STAGES, 'generate-requests.ts')))
          expect((json(join(scripts, 'MyGenerate.script.json')) as Sidecar).stage).toEqual({
            action: 'Generate',
            references: ['references'],
            from: 'Generate',
          })
          expect(read(join(project.workbenchViews, 'MyGenerate.tsx'))).toBe(read(join(STAGES, 'views', 'Generate.tsx')))
          expect(read(join(project.workbenchViews, 'generate-price.ts'))).toBe(
            read(join(STAGES, 'views', 'generate-price.ts')),
          )
        },
        { timeout: FILE_MS, interval: 100 },
      )
      expect(filesOf(STAGES)).toEqual(before)
    },
  )
})
