import { join, sep } from 'node:path'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { BUILD_ID, BUILD_RUNNER_ID, buildInputs, type BuildPart } from '@thrashplay/wishem-product-build/part'
import type { BuildProductOptions, ProductBuild } from '@thrashplay/wishem-product-build'

export interface BuildRunnerOptions {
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
}

export interface BuildRunner {
  /**
   * Waits for a build that runs, with no limit, and then closes the ports.
   */
  close: () => Promise<void>
}

const READER_ID = `${BUILD_RUNNER_ID}-reader`
const STEP_MS = 50
const STOPPED_LINE = 'wishem: the workbench stopped during the build. Build again.'

/**
 * Removes the project root from each line: `<root>/` to nothing and a lone `<root>` to `.`.
 */
export const relativeLines = (lines: readonly string[], root: string): string[] =>
  lines.map((line) => line.replaceAll(root + sep, '').replaceAll(root, '.'))

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Attaches `build-runner` and `build-runner-reader` to the hub. When the part `build` runs, the runner runs one build
 * of the product and reports `done` or `failed`. Throws when an ID is in use.
 */
export const attachBuildRunner = (options: BuildRunnerOptions): BuildRunner => {
  const { hub, root, project } = options
  const input = hub.attach({ id: BUILD_RUNNER_ID, kind: 'input' })
  let reader: Port
  try {
    reader = hub.attach({ id: READER_ID, kind: 'output' })
  } catch (error) {
    input.close()
    throw error
  }

  const partOf = () => reader.read()[BUILD_ID] as BuildPart
  let handled: number | undefined
  let chain: Promise<void> = Promise.resolve()
  let closed = false
  let closing: Promise<void> | undefined

  const run = async (startSeq: number): Promise<void> => {
    try {
      const build = options.build ?? (await import('@thrashplay/wishem-product-build')).buildProductInChild
      const { BuildError } = await import('@thrashplay/wishem-product-build')
      try {
        await build({
          product: options.product,
          productScripts: options.productScripts,
          productViews: options.productViews,
          name: project,
          stepMs: STEP_MS,
          out: join(root, 'build', project),
          replace: true,
        })
      } catch (error) {
        const lines = error instanceof BuildError ? relativeLines(error.lines, root) : [`wishem: ${messageOf(error)}`]
        await input.submit(buildInputs.report({ startSeq, status: 'failed', lines }))
        return
      }
      await input.submit(buildInputs.report({ startSeq, status: 'done', folder: `build/${project}` }))
    } catch (error) {
      await input
        .submit(buildInputs.report({ startSeq, status: 'failed', lines: [`wishem: ${messageOf(error)}`] }))
        .catch(() => undefined)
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

  // A part that runs at the attach has no build in this process.
  const first = partOf().state
  if (first.status === 'running') {
    handled = first.startSeq
    chain = input
      .submit(buildInputs.report({ startSeq: first.startSeq, status: 'failed', lines: [STOPPED_LINE] }))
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
