import { isModelLoaded, PRODUCT_LOAD_ID } from '@thrashplay/wishem-core'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { usePart } from './use-part.js'

/**
 * `false` while the part `product-load` is `{ loaded: false }`. With no part, `true`.
 */
export const useProductLoaded = (port: PortReader): boolean => isModelLoaded(usePart(port, PRODUCT_LOAD_ID))
