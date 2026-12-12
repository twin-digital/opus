import { isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { isCodeName } from './folders.js'

export type HelperFolder = 'scripts' | 'views'

const CODE_SUFFIX = { scripts: '.ts', views: '.tsx' } as const
const SIDECAR_SUFFIX = { scripts: '.script.json', views: '.view.json' } as const
const KIND = { scripts: 'script', views: 'view' } as const
const SOURCE = /\.(?:ts|tsx|js|mjs|cjs|jsx|mts)$/

const filesOf = (part: CodePart, folder: HelperFolder): string[] =>
  Object.keys(part)
    .filter((path) => path.startsWith(`${folder}/`))
    .map((path) => path.slice(folder.length + 1))
    .sort((a, b) =>
      a < b ? -1
      : a > b ? 1
      : 0,
    )

/**
 * The name of the script or the view that the file is the code file of, or undefined.
 */
const codeFileName = (part: CodePart, folder: HelperFolder, file: string): string | undefined => {
  const name = file.slice(0, -CODE_SUFFIX[folder].length)
  return (
      file.endsWith(CODE_SUFFIX[folder]) &&
        isCodeName(name) &&
        Object.hasOwn(part, `${folder}/${name}${SIDECAR_SUFFIX[folder]}`)
    ) ?
      name
    : undefined
}

/**
 * Tells whether `file` can be a helper file of the folder: a code file name that is no sidecar, no generated file, no
 * test file, and no code file of a script or a view of the part.
 */
export const isHelperFile = (part: CodePart, folder: HelperFolder, file: string): boolean =>
  isCodeFileName(folder, file) &&
  !file.endsWith('.script.json') &&
  !file.endsWith('.view.json') &&
  codeFileName(part, folder, file) === undefined

/**
 * Tells whether a tool can write or remove `file`: `<name>.ts` (scripts) or `<name>.ts` or `<name>.tsx` (views).
 */
export const isWritableHelperName = (folder: HelperFolder, file: string): boolean => {
  const match = /^([^.]*)\.(tsx?)$/.exec(file)
  return match !== null && isCodeName(match[1]) && (folder === 'views' || match[2] === 'ts')
}

/**
 * The helper files of the folder, in code-point order.
 */
export const helperFiles = (part: CodePart, folder: HelperFolder): string[] =>
  filesOf(part, folder).filter((file) => isHelperFile(part, folder, file))

/**
 * Each file of the folder that imports `file` directly, in code-point order.
 */
export const importersOf = async (part: CodePart, folder: HelperFolder, file: string): Promise<string[]> => {
  // Loaded on first use: the import of this module loads no TypeScript.
  const [{ default: ts }, { isRelativeSpecifier, resolveRelative }, { sitesOf }] = await Promise.all([
    import('typescript'),
    import('../check/resolve.js'),
    import('../check/rules.js'),
  ])
  const lookup = (path: string) => {
    const text = (part as Record<string, string | undefined>)[`${folder}/${path}`]
    return text ?? null
  }
  return filesOf(part, folder).filter((other) => {
    if (other === file || !SOURCE.test(other)) {
      return false
    }
    const source = ts.createSourceFile(other, part[`${folder}/${other}`], ts.ScriptTarget.ESNext, false)
    return sitesOf(source).some((site) => {
      if (!isRelativeSpecifier(site.specifier)) {
        return false
      }
      const result = resolveRelative(site.specifier, other, KIND[folder], lookup)
      return result.kind === 'found' && result.path === file
    })
  })
}

/**
 * Each code file of a script or a view that reaches `file` through imports, in code-point order.
 */
export const reachingCodeFiles = async (part: CodePart, folder: HelperFolder, file: string): Promise<string[]> => {
  const seen = new Set([file])
  const queue = [file]
  while (queue.length > 0) {
    for (const importer of await importersOf(part, folder, queue.shift() as string)) {
      if (!seen.has(importer)) {
        seen.add(importer)
        queue.push(importer)
      }
    }
  }
  seen.delete(file)
  return [...seen].filter((other) => codeFileName(part, folder, other) !== undefined).sort()
}
