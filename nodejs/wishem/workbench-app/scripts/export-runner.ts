import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import type { BuildProductOptions, ProductBuild } from '@thrashplay/wishem-product-build'
import type { exportWindows } from '@thrashplay/wishem-windows-export'
import { EXPORT_ID, EXPORT_RUNNER_ID, exportInputs, type ExportPart } from '@thrashplay/wishem-windows-export/part'
import { relativeLines } from './build-runner.ts'

export interface ExportRunnerOptions {
  hub: Hub
  root: string
  project: string
  product: string
  productScripts?: string | undefined
  productViews?: string | undefined
  /**
   * For tests. Default: `buildProductInChild` of `@thrashplay/wishem-product-build`.
   */
  build?: (options: BuildProductOptions) => Promise<ProductBuild>
  /**
   * For tests. Default: `exportWindows` of `@thrashplay/wishem-windows-export`.
   */
  exportWindows?: typeof exportWindows
}

export interface ExportRunner {
  /**
   * Waits for an export that runs, with no limit, and then closes the ports.
   */
  close: () => Promise<void>
}

const READER_ID = `${EXPORT_RUNNER_ID}-reader`
const STEP_MS = 50
const STOPPED_LINE = 'wishem: the workbench stopped during the export. Export again.'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Attaches `export-runner` and `export-runner-reader` to the hub. When the part `export` runs, the runner builds the
 * product into a temporary folder, exports that build to `build/<project>-windows.zip` of the root, and reports `done`
 * or `failed`. Throws when an ID is in use.
 */
export const attachExportRunner = (options: ExportRunnerOptions): ExportRunner => {
  const { hub, root, project } = options
  const input = hub.attach({ id: EXPORT_RUNNER_ID, kind: 'input' })
  let reader: Port
  try {
    reader = hub.attach({ id: READER_ID, kind: 'output' })
  } catch (error) {
    input.close()
    throw error
  }

  const partOf = () => reader.read()[EXPORT_ID] as ExportPart
  let handled: number | undefined
  let chain: Promise<void> = Promise.resolve()
  let closed = false
  let closing: Promise<void> | undefined

  const run = async (startSeq: number): Promise<void> => {
    let temp: string | undefined
    const failed = async (lines: readonly string[]) => {
      const fromRoot = relativeLines(lines, root)
      await input.submit(
        exportInputs.report({
          startSeq,
          status: 'failed',
          lines: temp === undefined ? fromRoot : relativeLines(fromRoot, temp),
        }),
      )
    }
    try {
      const productBuild = await import('@thrashplay/wishem-product-build')
      const windows = await import('@thrashplay/wishem-windows-export')
      try {
        temp = await mkdtemp(join(tmpdir(), 'wishem-export-'))
        const folder = join(temp, project)
        await (options.build ?? productBuild.buildProductInChild)({
          product: options.product,
          productScripts: options.productScripts,
          productViews: options.productViews,
          name: project,
          stepMs: STEP_MS,
          out: folder,
          replace: false,
        })
        await (options.exportWindows ?? windows.exportWindows)({
          build: folder,
          out: join(root, 'build', `${project}-windows.zip`),
          name: project,
          replace: true,
          release: windows.releaseFromEnv(),
          onStep: (step) => {
            void input.submit(exportInputs.step({ startSeq, step })).catch(() => undefined)
          },
        })
      } catch (error) {
        const known = error instanceof productBuild.BuildError || error instanceof windows.ExportError
        await failed(known ? error.lines : [`wishem: ${messageOf(error)}`])
        return
      }
      await input.submit(exportInputs.report({ startSeq, status: 'done', file: `build/${project}-windows.zip` }))
    } catch (error) {
      await failed([`wishem: ${messageOf(error)}`]).catch(() => undefined)
    } finally {
      if (temp !== undefined) {
        await rm(temp, { recursive: true, force: true }).catch(() => undefined)
      }
    }
  }

  const check = (): void => {
    const { state } = partOf()
    if (closed || state.status !== 'running' || state.startSeq === handled) {
      return
    }
    const { startSeq } = state
    handled = startSeq
    chain = chain.then(() => run(startSeq))
  }

  // A part that runs at the attach has no export in this process.
  const first = partOf().state
  if (first.status === 'running') {
    handled = first.startSeq
    chain = input
      .submit(exportInputs.report({ startSeq: first.startSeq, status: 'failed', lines: [STOPPED_LINE] }))
      .then(() => undefined)
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type === 'applied') {
      check()
    }
  })
  check()

  return {
    close: () => {
      closing ??= (async () => {
        closed = true
        unsubscribe()
        await chain
        input.close()
        reader.close()
      })()
      return closing
    },
  }
}
