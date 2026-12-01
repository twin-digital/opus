import type { RemotePort } from '@thrashplay/wishem-hub'
import type { PortReader } from '@thrashplay/wishem-renderer-react'

/**
 * The port that the page gives to its tools: the reader of the parts, and the address of the bytes of a hash.
 */
export type PagePort = PortReader & Pick<RemotePort, 'bytesUrl'>
