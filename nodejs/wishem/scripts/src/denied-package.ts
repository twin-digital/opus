const SLOT_PATH = /[\\/]node_modules[\\/]\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/]/

interface Denied {
  folder: string
  name: string
  read: boolean
}

const deniedIn = (error: unknown): Denied | undefined => {
  const { code, resource, permission } = (error ?? {}) as { code?: unknown; resource?: unknown; permission?: unknown }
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
  const folder = items.slice(0, 2 * (at + length) + 1).join('')
  return { folder, name: parts.join('/'), read: permission === 'FileSystemRead' }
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
 * The package folder of the resource that `deniedPackage` names, only for a refused read. Never throws.
 * Node.js refuses a read only for a path that is not in the read paths of the process.
 */
export const deniedFolder = (error: unknown): string | undefined => {
  const found = denied(error)
  return found?.read ? found.folder : undefined
}
