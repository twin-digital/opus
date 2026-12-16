import type { ByteEntry } from '@thrashplay/wishem-core'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { useCallback, useSyncExternalStore } from 'react'
import { byteEntryOf } from '../components/assets.js'

/**
 * The valid entry of one hash in the part `partId` of a byte index, else `undefined`.
 * With no hash, it reads no part. A change of a different entry gives the same object, so it draws nothing again.
 */
export const useByteEntry = (port: PortReader, partId: string, hash: string | undefined): ByteEntry | undefined => {
  const subscribe = useCallback((listener: () => void) => port.subscribe(listener), [port])
  const getEntry = useCallback(
    () => (hash === undefined ? undefined : byteEntryOf((port.read() as Record<string, unknown>)[partId], hash)),
    [port, partId, hash],
  )
  return useSyncExternalStore(subscribe, getEntry)
}
