// Serves the React page and passes its link to the sample construct.
// Usage: node react-page.ts [--port <number>] [--hub-port <number>]
import { resolve } from 'node:path'
import { runLinkPage, startLinkPage, StartError } from '@thrashplay/wishem-browser-server/link-page'
import type { LinkPageOptions, LinkPageStart } from '@thrashplay/wishem-browser-server/link-page'

export { StartError }

/**
 * The default port of the page is 5175. The default port of the sample construct is 4750.
 */
export type ReactPageOptions = LinkPageOptions
export type ReactPageStart = LinkPageStart

const settings = { root: resolve(import.meta.dirname, '..'), label: 'React', defaultPort: 5175 }

export const startReactPage = (options: ReactPageOptions = {}): Promise<ReactPageStart> =>
  startLinkPage(settings, options)

if (import.meta.filename === process.argv[1]) {
  void runLinkPage(settings)
}
