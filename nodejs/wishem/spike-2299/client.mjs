// Spike #2299: the link client of the driver. esbuild bundles it, so the Windows runner needs no install.
import { openLink, webSocketChannel } from '../hub/dist/index.js'

export const connect = async (url) =>
  openLink(await webSocketChannel(new WebSocket(url)), [
    { id: 'viewer', kind: 'output' },
    { id: 'input', kind: 'input' },
  ])
