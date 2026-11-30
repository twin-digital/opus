import { isBytesHash } from '@thrashplay/wishem-core'
import type { PortReader } from './Renderer.js'
import type { ViewTools } from './view-tools.js'

/**
 * Makes the function `bytesUrl` of the prop `wishem` for one read port.
 * The function checks the hash and calls `port.bytesUrl`.
 * It gives no value for a wrong hash, a missing function, a throw, or a result that is not a string.
 * It never throws and sends no request.
 */
export const bytesUrlOf =
  (port: PortReader): ViewTools['bytesUrl'] =>
  (hash) => {
    if (!isBytesHash(hash) || typeof port.bytesUrl !== 'function') {
      return undefined
    }
    try {
      const url: unknown = port.bytesUrl(hash)
      return typeof url === 'string' ? url : undefined
    } catch {
      return undefined
    }
  }
