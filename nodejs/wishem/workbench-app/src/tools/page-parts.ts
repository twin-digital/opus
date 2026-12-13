import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { BUILD_ID, buildInputs, type BuildPart } from '@thrashplay/wishem-product-build/part'
import { createContext, use, useCallback, useSyncExternalStore } from 'react'

/**
 * The port of the page, for the views that read a part. No value before the first link.
 */
export const PagePartsContext = createContext<PortReader | undefined>(undefined)

const NO_PORT: PortReader = {
  read: () => ({}),
  subscribe: () => () => undefined,
}

/**
 * The part `build` of the port of the page. Draws again when it changes. No value when the page has no port or the
 * port has no part `build`.
 */
export const useBuildPart = (): BuildPart | undefined => {
  const port = use(PagePartsContext) ?? NO_PORT
  const subscribe = useCallback((listener: () => void) => port.subscribe(listener), [port])
  const getPart = useCallback(() => (port.read() as Record<string, unknown>)[BUILD_ID] as BuildPart | undefined, [port])
  return useSyncExternalStore(subscribe, getPart, getPart)
}

/**
 * The input that starts a build. A view imports it from here, as a view imports no package of the product.
 */
export const startBuild = buildInputs.start
