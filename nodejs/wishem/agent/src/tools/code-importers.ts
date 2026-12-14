import type { CodeKind } from '../check/problems.js'

/**
 * The files of a folder whose relative import resolves to `file`, in code-point order. `texts` holds the texts of the
 * folder by their path in the folder. It reads no file of the disk, and it does not follow imports further.
 * It loads TypeScript at the first call.
 */
export const codeImportersOf = async (
  texts: Readonly<Record<string, string>>,
  file: string,
  kind: CodeKind,
): Promise<string[]> => {
  // Loaded on first use: the import of this module loads no TypeScript.
  const { importsOf, isCodePath, isRelativeSpecifier, resolveRelative } = await import('../check/resolve.js')
  const lookup = (path: string): string | null => (Object.hasOwn(texts, path) ? texts[path] : null)
  return (
    Object.entries(texts)
      .filter(
        ([from, text]) =>
          from !== file &&
          isCodePath(from) &&
          importsOf(from, text).some((specifier) => {
            if (!isRelativeSpecifier(specifier)) {
              return false
            }
            const resolution = resolveRelative(specifier, from, kind, lookup)
            return resolution.kind === 'found' && resolution.path === file
          }),
      )
      .map(([from]) => from)
      // The order of the UTF-8 bytes is the code-point order.
      .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  )
}
