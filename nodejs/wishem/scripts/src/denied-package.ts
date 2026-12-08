const SLOT_PATH = /[\\/]node_modules[\\/]\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/]/

const nameInResource = (error: unknown): string | undefined => {
  const { code, resource } = (error ?? {}) as { code?: unknown; resource?: unknown }
  if (code !== 'ERR_ACCESS_DENIED' || typeof resource !== 'string' || !SLOT_PATH.test(resource)) {
    return undefined
  }
  const segments = resource.split(/[\\/]/)
  const at = segments.lastIndexOf('node_modules')
  const parts = segments.slice(at + 1, at + (segments[at + 1]?.startsWith('@') ? 3 : 2))
  const complete = parts[0]?.startsWith('@') ? parts.length === 2 : parts.length === 1
  return complete && parts.every((part) => part !== '') ? parts.join('/') : undefined
}

/**
 * The package name of an `ERR_ACCESS_DENIED` error on a file below `node_modules/.pnpm/<slot>/node_modules/`.
 * Reads the error and its `cause`. Never throws.
 */
export const deniedPackage = (error: unknown): string | undefined => {
  try {
    return nameInResource(error) ?? nameInResource((error as { cause?: unknown } | null | undefined)?.cause)
  } catch {
    return undefined
  }
}
