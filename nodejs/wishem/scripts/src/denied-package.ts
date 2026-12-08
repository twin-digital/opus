const SLOT_PATH = /[\\/]node_modules[\\/]\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/]/

interface Denied {
  folder: string
  name: string
}

const deniedIn = (error: unknown): Denied | undefined => {
  const { code, resource } = (error ?? {}) as { code?: unknown; resource?: unknown }
  if (code !== 'ERR_ACCESS_DENIED' || typeof resource !== 'string' || !SLOT_PATH.test(resource)) {
    return undefined
  }
  // The even items are the segments, and the odd items are the separators.
  const items = resource.split(/([\\/])/)
  const segments = items.filter((_item, index) => index % 2 === 0)
  const at = segments.lastIndexOf('node_modules')
  const length = segments[at + 1]?.startsWith('@') ? 2 : 1
  const parts = segments.slice(at + 1, at + 1 + length)
  if (parts.length !== length || parts.includes('')) {
    return undefined
  }
  return { folder: items.slice(0, 2 * (at + length) + 1).join(''), name: parts.join('/') }
}

const denied = (error: unknown): Denied | undefined => {
  try {
    return deniedIn(error) ?? deniedIn((error as { cause?: unknown } | null | undefined)?.cause)
  } catch {
    return undefined
  }
}

/**
 * The package name of an `ERR_ACCESS_DENIED` error on a file below `node_modules/.pnpm/<slot>/node_modules/`.
 * Reads the error and its `cause`. Never throws.
 */
export const deniedPackage = (error: unknown): string | undefined => denied(error)?.name

/**
 * The package folder of the resource that `deniedPackage` names. Never throws.
 */
export const deniedFolder = (error: unknown): string | undefined => denied(error)?.folder
