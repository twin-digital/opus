import { join } from 'node:path'
import type { ScriptPackages } from '@thrashplay/wishem-scripts/node'
import ts from 'typescript'
import { createCheckHost } from './host.js'
import type { HostSession } from './host.js'

const TYPES_EXTENSIONS: ReadonlySet<string> = new Set<string>([
  ts.Extension.Dts,
  ts.Extension.Ts,
  ts.Extension.Tsx,
  ts.Extension.Mts,
  ts.Extension.Cts,
  ts.Extension.Dmts,
  ts.Extension.Dcts,
])

/**
 * Resolves each specifier from a file of the scripts folder with the rules of a script check. Gives the path of the
 * types file before TypeScript follows a link, or `null` for a specifier with no types file.
 */
export const resolveSpecifiers = (
  session: HostSession,
  packages: ScriptPackages,
  specifiers: readonly string[],
): (string | null)[] => {
  const containingFile = join(packages.folder, '__wishem_resolve__.ts')
  const host = createCheckHost({
    kind: 'script',
    root: packages.root,
    folder: packages.folder,
    memory: new Map([[containingFile, '']]),
    answers: new Map(),
    session,
    packages,
  })
  return specifiers.map((specifier) => {
    const resolved = host.resolveOne(specifier, containingFile)
    if (resolved === undefined || !TYPES_EXTENSIONS.has(resolved.extension)) {
      return null
    }
    return (resolved as { originalPath?: string }).originalPath ?? resolved.resolvedFileName
  })
}
