/**
 * The package name of a bare specifier: the first segment, or two for `@scope/name`.
 */
export const packageNameOf = (specifier: string): string => {
  const segments = specifier.split('/')
  return specifier.startsWith('@') ? segments.slice(0, 2).join('/') : (segments[0] ?? specifier)
}
