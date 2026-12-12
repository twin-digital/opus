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
 * The files of the folder that each source file imports directly: file -> resolved relative import paths.
 */
export type ImportGraph = ReadonlyMap<string, readonly string[]>

const specifierCache = new Map<string, { text: string; specifiers: string[] }>()

/**
 * The relative specifiers of a file. A file that TypeScript cannot parse has none. The cache is keyed on the file text.
 */
const specifiersOf = (
  ts: typeof import('typescript').default,
  sitesOf: typeof import('../check/rules.js').sitesOf,
  isRelativeSpecifier: (specifier: string) => boolean,
  key: string,
  file: string,
  text: string,
): string[] => {
  const cached = specifierCache.get(key)
  if (cached?.text === text) {
    return cached.specifiers
  }
  let specifiers: string[] = []
  try {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, false)
    specifiers = [...new Set(sitesOf(source).map((site) => site.specifier))].filter(isRelativeSpecifier)
  } catch {
    specifiers = []
  }
  specifierCache.set(key, { text, specifiers })
  return specifiers
}

/**
 * Parses each source file of the folder one time and gives the imports of each file. A file that cannot be parsed has no
 * import. The parse is cached for the text of the file.
 */
export const importGraph = async (part: CodePart, folder: HelperFolder): Promise<ImportGraph> => {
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
  const graph = new Map<string, string[]>()
  for (const file of filesOf(part, folder).filter((other) => SOURCE.test(other))) {
    const specifiers = specifiersOf(
      ts,
      sitesOf,
      isRelativeSpecifier,
      `${folder}/${file}`,
      file,
      part[`${folder}/${file}`],
    )
    const imports: string[] = []
    for (const specifier of specifiers) {
      const result = resolveRelative(specifier, file, KIND[folder], lookup)
      if (result.kind === 'found') {
        imports.push(result.path)
      }
    }
    graph.set(file, imports)
  }
  return graph
}

/**
 * Each file of the folder that imports `file` directly, in code-point order.
 */
export const importersOf = async (
  part: CodePart,
  folder: HelperFolder,
  file: string,
  graph?: ImportGraph,
): Promise<string[]> => {
  const known = graph ?? (await importGraph(part, folder))
  return [...known].filter(([other, imports]) => other !== file && imports.includes(file)).map(([other]) => other)
}

/**
 * Each code file of a script or a view that reaches `file` through imports, in code-point order.
 */
export const reachingCodeFiles = async (
  part: CodePart,
  folder: HelperFolder,
  file: string,
  graph?: ImportGraph,
): Promise<string[]> => {
  const known = graph ?? (await importGraph(part, folder))
  const seen = new Set([file])
  const queue = [file]
  while (queue.length > 0) {
    const current = queue.shift() as string
    for (const [other, imports] of known) {
      if (!seen.has(other) && imports.includes(current)) {
        seen.add(other)
        queue.push(other)
      }
    }
  }
  seen.delete(file)
  return [...seen].filter((other) => codeFileName(part, folder, other) !== undefined).sort()
}
