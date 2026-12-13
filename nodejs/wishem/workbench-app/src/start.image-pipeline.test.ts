// @vitest-environment node
// Steps 3 to 11 of "The test guide" of the change 2332-image-pipeline-core, with the real processes of the workbench.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { png } from '@thrashplay/wishem-scripts/png'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseCalls, runCalls, type CallResult } from '../scripts/call-tools.js'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { untilNoProcess } from './test/code-guide.js'

const START_MS = 30_000
const CALL_MS = 40_000
const SETTLED_MS = 30_000
const FILE_MS = 15_000
const BUILD_MS = 60_000
const CLOSE_MS = 20_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 1_100_000
const HOOK_MS = 75_000

const packageRoot = join(import.meta.dirname, '..')
const LAUNCHER = join(packageRoot, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')
const WISHEM = join(packageRoot, '..', 'command', 'bin', 'wishem.js')

const IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'

interface ProjectPaths {
  root: string
  workbenchModel: string
  workbenchViews: string
  productModel: string
  productViews: string
  productTests: string
}

interface Picture {
  image: string
}

interface Stage {
  type: string
  typeLabel: string
  outOfDate: boolean
  settings: Record<string, unknown>
  output: Picture[]
}

interface View {
  asset: string
  active?: string
  size: { width?: number; height?: number }
  settled: boolean
  stages: Stage[]
}

interface Listed {
  asset: string
  stages: number
  settled: boolean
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

const hashOf = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`

/**
 * The pixels of the calls of `putImage`: `width` by `height` of one color.
 */
const pixels = (width: number, height: number, color: string) => ({
  palette: { x: color },
  rows: Array.from({ length: height }, () => 'x'.repeat(width)),
})

const picture = (width: number, height: number, rgba: readonly number[]) =>
  png.encode({
    width,
    height,
    data: new Uint8Array(Array.from({ length: width * height }, () => rgba).flat()),
  })

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as unknown

/**
 * The test waits for a settled pipeline before each `runStage`, because the tool refuses a stage whose task works.
 *
 * Expected times (local): start 2 s, each call under 1 s, a settled pipeline 2 s, a build 2 s, close 1 s. Limits:
 * start 30 s (2 starts), call 40 s (10 calls, and 2 connects), settled 30 s (7 waits), file 15 s (3 waits), build
 * 60 s, close 20 s (2 closes in the test). The sum of the waits is 895 s, and the timeout is 1100 s. The hook has 2
 * closes of 20 s and a wait of 10 s for no process, and its timeout is 75 s.
 */
describe('the start of the workbench with the image pipeline', () => {
  let root = ''
  const workbenches: Workbench[] = []
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-image-pipeline-start-'))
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

  it(
    'steps 3 to 11: the pipeline of each image asset, the build, and a picture that a person saves',
    { timeout: TEST_MS },
    async () => {
      // The launcher is not a dependency of this package, so the path is a value that TypeScript does not follow.
      const { newProject } = (await import(LAUNCHER)) as { newProject: (folder: string) => Promise<ProjectPaths> }
      const project = await newProject(join(root, 'game'))
      const productScripts = join(project.root, 'product', 'scripts')
      const workbenchScripts = join(project.root, 'workbench', 'scripts')
      const lines: string[] = []

      const start = async () => {
        const workbench = await within(
          startWorkbench({
            model: project.workbenchModel,
            scripts: workbenchScripts,
            views: project.workbenchViews,
            product: project.productModel,
            productScripts,
            productViews: project.productViews,
            productTests: project.productTests,
            port: 0,
            hubPort: 0,
            viewTypes: false,
            log: (line) => lines.push(line),
          }),
          START_MS,
          'the start of the workbench',
        )
        workbenches.push(workbench)
        const session = workbench.tools.openSession(newWishId())
        const client = new Client({ name: 'image-pipeline-start', version: '1.0.0' })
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
      type Call = Awaited<ReturnType<typeof start>>

      const settled = (call: Call, asset: string, check: (view: View) => boolean = () => true) =>
        vi.waitFor(
          async () => {
            const result = await call('readPipeline', { asset })
            expect(result.isError, result.text).toBe(false)
            const view = result.structured as View
            expect(view.settled, JSON.stringify(view)).toBe(true)
            expect(check(view), JSON.stringify(view)).toBe(true)
            return view
          },
          { timeout: SETTLED_MS, interval: 200 },
        )

      // Step 3: the file of calls.
      const callsFile = join(root, 'calls.json')
      writeFileSync(
        callsFile,
        JSON.stringify([
          { tool: 'putImage', arguments: { target: 'workbench', pixels: pixels(4, 2, '#3060c0') } },
          { tool: 'addImageAsset', arguments: { source: 'file', file: '$1.hash' } },
          { tool: 'runStage', arguments: { asset: '$2.asset', stage: 'Result', wait: true } },
          { tool: 'setAssetSize', arguments: { asset: '$2.asset', width: 2, height: 2 } },
          { tool: 'runStage', arguments: { asset: '$2.asset', stage: 'Result', wait: true } },
          { tool: 'addImageAsset', arguments: { source: 'empty' } },
          { tool: 'runStage', arguments: { asset: '$6.asset', stage: 'Result', wait: true } },
          { tool: 'putImage', arguments: { target: 'product', pixels: pixels(3, 3, '#20a040') } },
          {
            tool: 'addAsset',
            arguments: { target: 'product', components: [{ type: IMAGE, fields: { [BYTES]: '$8.hash' } }] },
          },
          { tool: 'readPipeline', arguments: {} },
        ]),
      )
      const calls = parseCalls(readFileSync(callsFile, 'utf8'), callsFile)

      // Step 4: each call has a line `ok`.
      const call = await start()
      const results: CallResult[] = []
      const resultLines: string[] = []
      let added = ''
      await runCalls(
        calls,
        async (tool, args) => {
          if (tool === 'runStage') {
            await settled(call, args.asset as string)
          } else if (tool === 'readPipeline') {
            await settled(call, added)
          }
          const result = await call(tool, args)
          results.push(result)
          if (tool === 'addAsset') {
            added = (result.structured as { asset?: string } | undefined)?.asset ?? ''
          }
          return result
        },
        (line) => resultLines.push(line),
      )
      expect(
        resultLines.filter((line) => line.includes(' error: ')),
        lines.join('\n'),
      ).toEqual([])
      expect(resultLines).toHaveLength(10)
      resultLines.forEach((line, index) => {
        expect(line).toMatch(new RegExp(`^wishem: call ${String(index + 1)} \\w+: ok `))
      })
      const structured = (number: number) => results[number - 1]?.structured
      const first = (structured(2) as { asset: string }).asset
      const second = (structured(6) as { asset: string }).asset

      const assetsFolder = join(project.productModel, 'assets')
      const assetFile = (asset: string) => {
        const map = json(join(project.productModel, 'asset-files.json')) as {
          files: { path: string; asset: string }[]
        }
        const path = map.files.find((file) => file.asset === asset)?.path
        expect(path, asset).toBeDefined()
        return join(project.productModel, path ?? '')
      }
      /**
       * The decoded asset file of the asset, when its hash is `hash`.
       */
      const assetPicture = (asset: string, hash: string | undefined) =>
        vi.waitFor(
          () => {
            const data = readFileSync(assetFile(asset))
            expect(hashOf(data)).toBe(hash)
            return png.decode(data)
          },
          { timeout: FILE_MS, interval: 100 },
        )

      // Step 5: the second run of the first asset.
      const sized = (structured(5) as { pipeline: View }).pipeline
      expect(sized.settled).toBe(true)
      expect(sized.stages.filter((stage) => stage.outOfDate)).toEqual([])
      expect(sized.size).toEqual({ width: 2, height: 2 })
      expect(await assetPicture(first, sized.active)).toMatchObject({ width: 2, height: 2 })
      expect(assetFile(first).startsWith(`${assetsFolder}/`)).toBe(true)
      expect(assetFile(first).endsWith('.png')).toBe(true)
      await vi.waitFor(
        () => {
          const state = json(join(project.productModel, 'state.json')) as {
            assets: { id: string; components: { fields: Record<string, unknown> }[] }[]
          }
          const fields = state.assets.find(({ id }) => id === first)?.components[0]?.fields ?? {}
          expect(Object.values(fields).filter((value) => value === 2)).toHaveLength(2)
        },
        { timeout: FILE_MS, interval: 100 },
      )

      // Step 6: the empty asset.
      const empty = (structured(7) as { pipeline: View }).pipeline
      expect(empty.stages.map((stage) => stage.typeLabel)).toEqual(['Result'])
      const magenta = await assetPicture(second, empty.active)
      expect(magenta).toMatchObject({ width: 32, height: 32 })
      expect([...magenta.data]).toEqual(Array.from({ length: 32 * 32 }, () => [255, 0, 255, 255]).flat())

      // Step 7: three lines, and the pipeline of the asset of `addAsset`.
      const listed = (structured(10) as { assets: Listed[] }).assets
      expect(results[9]?.text.split('\n')).toHaveLength(3)
      expect(listed).toHaveLength(3)
      const third = added
      expect(listed[2]).toMatchObject({ asset: third, stages: 2 })
      const given = (structured(8) as { hash: string }).hash
      const adopted = await settled(call, third)
      expect(adopted.active).toBe(given)

      // Step 8: the scripts of the project.
      expect(readdirSync(workbenchScripts)).not.toContain('File.ts')
      expect(readdirSync(workbenchScripts)).not.toContain('Result.ts')

      // Step 9: the build holds the three active pictures, and no other picture of a pipeline. A build needs a view.
      writeFileSync(join(project.productViews, 'Blank.tsx'), 'const Blank = () => null\n\nexport default Blank\n')
      writeFileSync(
        join(project.productViews, 'Blank.view.json'),
        JSON.stringify({ kind: 'react', componentType: IMAGE, props: {} }),
      )
      const out = join(root, 'build', 'game')
      const built = spawnSync(
        'node',
        [
          WISHEM,
          'build',
          ...['--product', project.productModel, '--product-scripts', productScripts],
          ...['--product-views', project.productViews, '--name', 'game', '--out', out],
        ],
        { cwd: project.root, encoding: 'utf8', timeout: BUILD_MS, killSignal: 'SIGKILL' },
      )
      expect(built.status, `${built.stdout}${built.stderr}`).toBe(0)
      const PNG = Buffer.from('89504e470d0a1a0a', 'hex')
      const builtPictures = filesUnder(out)
        .map((file) => readFileSync(file))
        .filter((data) => data.subarray(0, 8).equals(PNG))
        .map(hashOf)
      const active = [sized.active, empty.active, adopted.active]
      expect([...builtPictures].sort()).toEqual([...active].sort())
      const hidden = filesUnder(join(project.workbenchModel, 'bytes')).map((file) => hashOf(readFileSync(file)))
      expect(hidden.length).toBeGreaterThan(3)
      const inBuild = new Set(filesUnder(out).map((file) => hashOf(readFileSync(file))))
      expect(hidden.filter((hash) => inBuild.has(hash) && !active.includes(hash))).toEqual([])

      const taken = (hash: string) => (view: View) => view.stages[0]?.settings.file === hash && view.active === hash

      // Step 10: a picture that a person saves while the workbench is stopped.
      await stop()
      const file = assetFile(third)
      const stopped = picture(5, 5, [200, 120, 40, 255])
      writeFileSync(file, stopped)
      const again = await start()
      await settled(again, third, taken(hashOf(stopped)))

      // Step 11: a picture that a person saves while the workbench runs.
      const running = picture(6, 3, [40, 120, 200, 255])
      writeFileSync(`${file}.save`, running)
      renameSync(`${file}.save`, file)
      await settled(again, third, taken(hashOf(running)))
      expect(hashOf(readFileSync(file))).toBe(hashOf(running))
    },
  )
})
