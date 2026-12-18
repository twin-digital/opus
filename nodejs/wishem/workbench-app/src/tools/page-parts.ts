import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { BUILD_ID, buildInputs, type BuildPart } from '@thrashplay/wishem-product-build/part'
import { EXPORT_ID, exportInputs, type ExportPart } from '@thrashplay/wishem-windows-export/part'
import { createContext, use, useCallback, useSyncExternalStore } from 'react'

/**
 * The port of the page, for the views that read a part. No value before the first link.
 */
export const PagePartsContext = createContext<PortReader | undefined>(undefined)

const NO_PORT: PortReader = {
  read: () => ({}),
  subscribe: () => () => undefined,
}

const usePagePart = (id: string): unknown => {
  const port = use(PagePartsContext) ?? NO_PORT
  const subscribe = useCallback((listener: () => void) => port.subscribe(listener), [port])
  const getPart = useCallback(() => (port.read() as Record<string, unknown>)[id], [port, id])
  return useSyncExternalStore(subscribe, getPart, getPart)
}

/**
 * The part `build` of the port of the page. Draws again when it changes. No value when the page has no port or the
 * port has no part `build`.
 */
export const useBuildPart = (): BuildPart | undefined => usePagePart(BUILD_ID) as BuildPart | undefined

/**
 * The part `export` of the port of the page, as `useBuildPart`.
 */
export const useExportPart = (): ExportPart | undefined => usePagePart(EXPORT_ID) as ExportPart | undefined

/**
 * The input that starts a build. A view imports it from here, as a view imports no package of the product.
 */
export const startBuild = buildInputs.start

/**
 * The input that starts an export, as `startBuild`.
 */
export const startExport = exportInputs.start

/**
 * The address of the file of the done export. `scripts/export-routes.ts` serves it.
 */
export const EXPORT_DOWNLOAD_PATH = '/@wishem/export/download'

/**
 * The address of the guide of the project. `scripts/guide-routes.ts` serves it.
 */
export const GUIDE_PATH = '/@wishem/guide'
