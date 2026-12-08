// Serves the PixiJS page and passes its link to the sample construct.
// Usage: node start.ts [--port <number>] [--hub-port <number>]
import { resolve } from 'node:path'
import { runLinkPage, startLinkPage, StartError } from '@thrashplay/wishem-browser-server/link-page'
import type { LinkPageOptions, LinkPageStart } from '@thrashplay/wishem-browser-server/link-page'

export { StartError }

/**
 * The default port of the page is 5174. The default port of the sample construct is 4750.
 */
export type PixiStartOptions = LinkPageOptions
export type PixiStart = LinkPageStart

const settings = { root: resolve(import.meta.dirname, '..'), label: 'PixiJS', defaultPort: 5174 }

export const startPixi = (options: PixiStartOptions = {}): Promise<PixiStart> => startLinkPage(settings, options)

if (import.meta.filename === process.argv[1]) {
  void runLinkPage(settings)
}
