// The IPC child of `buildProductInChild`. It runs one `buildProduct` and sends the result to its parent.
import { BuildError } from './build-error.js'
import type { BuildErrorReason } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions, ProductBuild } from './build-product.js'

export type BuildChildAnswer =
  | { ok: true; build: ProductBuild }
  | { ok: false; reason: BuildErrorReason; lines: readonly string[] }
  | { ok: false; message: string }

const answer = (message: BuildChildAnswer) =>
  new Promise<void>((resolve) => {
    const sent = process.send?.(message, () => {
      resolve()
    })
    if (sent === undefined) {
      resolve()
    }
  })

process.once('message', (options: BuildProductOptions) => {
  void (async () => {
    try {
      await answer({ ok: true, build: await buildProduct(options) })
    } catch (error) {
      await answer(
        error instanceof BuildError ?
          { ok: false, reason: error.reason, lines: error.lines }
        : { ok: false, message: error instanceof Error ? error.message : String(error) },
      )
    }
    process.disconnect?.()
  })()
})
