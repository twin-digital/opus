import type { CodeKind } from '../check/problems.js'
import { importsOf, isCodePath, isRelativeSpecifier, resolveRelative } from '../check/resolve.js'

/**
 * The files of a folder whose relative import resolves to `file`, in code-point order. `texts` holds the texts of the
 * folder by their path in the folder. It reads no file of the disk, and it does not follow imports further.
 */
export const codeImportersOf = (texts: Readonly<Record<string, string>>, file: string, kind: CodeKind): string[] => {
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
