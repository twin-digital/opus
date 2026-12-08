import * as fs from 'node:fs'
import { isBuiltin } from 'node:module'
import { basename, dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageNameOf, type ScriptPackages } from '@thrashplay/wishem-scripts/node'
import ts from 'typescript'
import type { CodeKind } from './problems.js'
import { isAbsoluteSpecifier, isRelativeSpecifier, resolveRelative, type Answer } from './resolve.js'

/**
 * The file system that the check reads for the lib folder and the packages.
 */
export interface HostFs {
  readFile(path: string): string | undefined
  fileExists(path: string): boolean
  directoryExists(path: string): boolean
  realpath(path: string): string
  getDirectories(path: string): string[]
}

export const nodeFs: HostFs = {
  readFile: (path) => {
    try {
      return fs.readFileSync(path, 'utf8')
    } catch {
      return undefined
    }
  },
  fileExists: (path) => {
    try {
      return fs.statSync(path).isFile()
    } catch {
      return false
    }
  },
  directoryExists: (path) => {
    try {
      return fs.statSync(path).isDirectory()
    } catch {
      return false
    }
  },
  realpath: (path) => {
    try {
      return fs.realpathSync(path)
    } catch {
      return path
    }
  },
  getDirectories: (path) => {
    try {
      return fs
        .readdirSync(path, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    } catch {
      return []
    }
  },
}

/**
 * The permitted packages of each kind.
 */
export const PERMITTED_PACKAGES: Record<CodeKind, readonly string[]> = {
  script: ['@thrashplay/wishem-scripts'],
  view: ['react', 'react/jsx-runtime', 'react-dom', '@thrashplay/wishem-renderer-react'],
}

/**
 * The libs of the APIs that Node.js 24 and 26 have. A script runs on both.
 */
const SCRIPT_LIBS = ['es2025', 'esnext.array', 'esnext.disposable', 'esnext.error', 'esnext.sharedmemory'].map(
  (name) => `lib.${name}.d.ts`,
)

const VIEW_LIBS = ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts']

const LIB_FILE = /^lib(?:\..+)?\.d\.ts$/

const loadedLibs = new Map<string, ReadonlySet<string>>()

/**
 * The names of the lib files that `SCRIPT_LIBS` loads, with each lib that they reference.
 */
const scriptLibsIn = (libFolder: string): ReadonlySet<string> => {
  const known = loadedLibs.get(libFolder)
  if (known) {
    return known
  }
  const found = new Set(SCRIPT_LIBS)
  // The loop also visits the names that it adds.
  for (const name of found) {
    for (const reference of ts.preProcessFile(nodeFs.readFile(join(libFolder, name)) ?? '').libReferenceDirectives) {
      found.add(`lib.${reference.fileName}.d.ts`)
    }
  }
  loadedLibs.set(libFolder, found)
  return found
}

export const compilerOptions = (kind: CodeKind): ts.CompilerOptions => ({
  target: ts.ScriptTarget.ESNext,
  lib: kind === 'script' ? SCRIPT_LIBS : VIEW_LIBS,
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
  verbatimModuleSyntax: true,
  isolatedModules: true,
  moduleDetection: ts.ModuleDetectionKind.Force,
  allowImportingTsExtensions: true,
  resolveJsonModule: true,
  allowJs: true,
  ...(kind === 'script' ?
    { erasableSyntaxOnly: true, exactOptionalPropertyTypes: true }
  : { jsx: ts.JsxEmit.ReactJSX }),
})

interface SourceEntry {
  text: string
  file: ts.SourceFile
}

/**
 * The state that checks of one process share: the reads of the packages and the lib folder, and their source files.
 * Nothing in it holds a file of the designer.
 */
export interface HostSession {
  readonly fs: HostFs
  readonly packageFolders: Set<string>
  readonly sourceFiles: Map<string, SourceEntry>
  readonly resolutions: Map<string, ts.ResolvedModuleFull | undefined>
}

const cachedFs = (base: HostFs): HostFs => {
  const text = new Map<string, string | undefined>()
  const files = new Map<string, boolean>()
  const directories = new Map<string, boolean>()
  const real = new Map<string, string>()
  const lists = new Map<string, string[]>()
  const cached = <T>(map: Map<string, T>, key: string, get: () => T): T => {
    if (!map.has(key)) {
      map.set(key, get())
    }
    return map.get(key) as T
  }
  return {
    readFile: (path) => cached(text, path, () => base.readFile(path)),
    fileExists: (path) => cached(files, path, () => base.fileExists(path)),
    directoryExists: (path) => cached(directories, path, () => base.directoryExists(path)),
    realpath: (path) => cached(real, path, () => base.realpath(path)),
    getDirectories: (path) => cached(lists, path, () => base.getDirectories(path)),
  }
}

export const createHostSession = (base: HostFs = nodeFs): HostSession => ({
  fs: cachedFs(base),
  packageFolders: new Set(),
  sourceFiles: new Map(),
  resolutions: new Map(),
})

export interface HostInput {
  kind: CodeKind
  root: string
  folder: string
  /**
   * The files in memory, by absolute path: the code, the generated file, the probe, the ambient files.
   */
  memory: ReadonlyMap<string, string>
  /**
   * The answers of the parent, by the path below `root` with `/`.
   */
  answers: ReadonlyMap<string, string | true | null>
  session: HostSession
  /**
   * The packages of the side of a script in a project.
   */
  packages?: ScriptPackages
  /**
   * Package name → real package folder that a view imports.
   */
  viewPackages?: Readonly<Record<string, string>>
}

const AGENT_ROOT = fileURLToPath(new URL('../../', import.meta.url))

const isUnder = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + sep)

const EXTENSIONS: readonly (readonly [string, ts.Extension])[] = [
  ['.d.ts', ts.Extension.Dts],
  ['.tsx', ts.Extension.Tsx],
  ['.mts', ts.Extension.Mts],
  ['.mjs', ts.Extension.Mjs],
  ['.json', ts.Extension.Json],
  ['.jsx', ts.Extension.Jsx],
  ['.js', ts.Extension.Js],
]

const extensionOf = (path: string): ts.Extension =>
  EXTENSIONS.find(([ending]) => path.endsWith(ending))?.[1] ?? ts.Extension.Ts

const NO_CHECK = /^\/\/\/?\s*@ts-nocheck\s*$/

/**
 * The range of the `@ts-nocheck` line comment in the header of a text, matched as TypeScript matches it.
 */
export const findNoCheck = (text: string): { pos: number; end: number } | undefined =>
  (ts.getLeadingCommentRanges(text, 0) ?? []).find((range) => NO_CHECK.test(text.slice(range.pos, range.end)))

const blank = (text: string, from: number, to: number): string =>
  text.slice(0, from) + text.slice(from, to).replaceAll(/[^\r\n]/g, ' ') + text.slice(to)

/**
 * Replaces each reference directive and `@ts-nocheck` of a text with spaces, so that the program reads no path
 * because of them. The positions do not change.
 */
export const blankDirectives = (fileName: string, text: string): string => {
  const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.ESNext, false)
  let result = text
  const lineOf = (position: number) => {
    const start = result.lastIndexOf('\n', position - 1) + 1
    const end = result.indexOf('\n', position)
    return [start, end < 0 ? result.length : end] as const
  }
  for (const directive of [...file.referencedFiles, ...file.typeReferenceDirectives, ...file.libReferenceDirectives]) {
    const [from, to] = lineOf(directive.pos)
    result = blank(result, from, to)
  }
  const noCheck = findNoCheck(text)
  if (noCheck) {
    result = blank(result, noCheck.pos, noCheck.end)
  }
  return result
}

/**
 * The compiler host of a check, with the resolution of one specifier.
 */
export interface CheckHost extends ts.CompilerHost {
  /**
   * Resolves a specifier from a file with the rules of the check.
   */
  readonly resolveOne: (name: string, containingFile: string) => ts.ResolvedModuleFull | undefined
}

/**
 * The host of one check: the files in memory, the answers, the lib folder, and the folders of reached packages.
 */
export const createCheckHost = (input: HostInput): CheckHost => {
  const { kind, root, folder, memory, answers, session, packages, viewPackages } = input
  const options = compilerOptions(kind)
  const libFolder = dirname(ts.getDefaultLibFilePath(options))
  const permitted = PERMITTED_PACKAGES[kind]
  const agentFile = join(AGENT_ROOT, 'src', 'check', '__resolve__.ts')
  const sideFile = packages ? join(packages.folder, '__resolve__.ts') : undefined
  const isOwnPackage = (name: string): boolean => {
    const packageName = packageNameOf(name)
    return (
      packages !== undefined &&
      !isBuiltin(name) &&
      !isBuiltin(packageName) &&
      (packages.dependencies.includes(packageName) || packages.devDependencies.includes(packageName))
    )
  }
  const real = session.fs
  const resolveHost: ts.ModuleResolutionHost = {
    fileExists: (path) => real.fileExists(path),
    readFile: (path) => real.readFile(path),
    directoryExists: (path) => real.directoryExists(path),
    realpath: (path) => real.realpath(path),
    getDirectories: (path) => real.getDirectories(path),
    useCaseSensitiveFileNames: true,
    getCurrentDirectory: () => AGENT_ROOT,
  }

  const below = (path: string): string | undefined => {
    if (!isUnder(path, root)) {
      return undefined
    }
    return relative(root, path).split(sep).join('/')
  }
  const answerOf = (path: string): Answer => {
    const rel = below(path)
    return rel === undefined ? undefined : answers.get(rel)
  }
  const isAllowed = (path: string): boolean =>
    isUnder(path, libFolder) || [...session.packageFolders].some((packageFolder) => isUnder(path, packageFolder))
  const scriptLibs = kind === 'script' ? scriptLibsIn(libFolder) : undefined
  const isRefusedLib = (path: string): boolean =>
    scriptLibs !== undefined &&
    dirname(path) === libFolder &&
    LIB_FILE.test(basename(path)) &&
    !scriptLibs.has(basename(path))
  const textOf = (path: string): string | undefined => {
    const inMemory = memory.get(path)
    if (inMemory !== undefined) {
      return inMemory
    }
    // A package can reference any lib. A script gets an empty file for a lib outside `SCRIPT_LIBS`.
    if (isRefusedLib(path)) {
      return ''
    }
    const answer = answerOf(path)
    if (answer !== undefined) {
      return typeof answer === 'string' ? answer : undefined
    }
    if (isUnder(path, root) && packageOf(path) === undefined) {
      return undefined
    }
    return isAllowed(path) ? real.readFile(path) : undefined
  }
  const isOwn = (path: string): boolean => memory.has(path) || (isUnder(path, root) && packageOf(path) === undefined)

  const registerPackage = (resolvedFileName: string): void => {
    let current = dirname(resolvedFileName)
    for (;;) {
      if (isUnder(current, root) && !relative(root, current).split(sep).includes('node_modules')) {
        return
      }
      if (real.fileExists(join(current, 'package.json'))) {
        session.packageFolders.add(current)
        return
      }
      const parent = dirname(current)
      if (parent === current) {
        return
      }
      current = parent
    }
  }
  const packageOf = (path: string): string | undefined =>
    [...session.packageFolders].find((packageFolder) => isUnder(path, packageFolder))

  /**
   * The real folders of the own package `name`: its folder and its `@types` folder in `<side>/node_modules`.
   */
  const ownFolders = (name: string): string[] => {
    if (packages === undefined) {
      return []
    }
    const modules = join(dirname(packages.folder), 'node_modules')
    const typesName = `@types/${packageNameOf(name).replace(/^@([^/]+)\//, '$1__')}`
    return [join(modules, packageNameOf(name)), join(modules, typesName)].map((path) => real.realpath(path))
  }

  const resolvePackage = (
    name: string,
    containingFile: string,
    within?: readonly string[],
  ): ts.ResolvedModuleFull | undefined => {
    const key = `${containingFile}|${name}|${kind}`
    if (!session.resolutions.has(key)) {
      const { resolvedModule } = ts.resolveModuleName(name, containingFile, options, resolveHost)
      const isInside =
        resolvedModule !== undefined &&
        (within === undefined ||
          within.some((folder) => isUnder(real.realpath(resolvedModule.resolvedFileName), folder)))
      session.resolutions.set(key, isInside ? resolvedModule : undefined)
    }
    const resolved = session.resolutions.get(key)
    if (resolved) {
      registerPackage(resolved.resolvedFileName)
    }
    return resolved
  }

  /**
   * The path of a resolution before TypeScript follows a link (`originalPath` is not in the public types).
   */
  const linkedPath = (resolved: ts.ResolvedModuleFull): string =>
    (resolved as { originalPath?: string }).originalPath ?? resolved.resolvedFileName

  /**
   * A package in the virtual store imports only packages that its own slot links, below the project.
   */
  const withinSlot = (containingFile: string, resolved: ts.ResolvedModuleFull): boolean => {
    if (packages === undefined) {
      return true
    }
    const store = real.realpath(join(packages.root, 'node_modules', '.pnpm'))
    const from = real.realpath(containingFile)
    if (!isUnder(from, store)) {
      return true
    }
    const slot = relative(store, from).split(sep)[0] ?? ''
    return (
      isUnder(store, real.realpath(packages.root)) &&
      isUnder(linkedPath(resolved), join(store, slot, 'node_modules')) &&
      isUnder(real.realpath(resolved.resolvedFileName), store)
    )
  }

  const resolveOne = (name: string, containingFile: string): ts.ResolvedModuleFull | undefined => {
    if (isOwn(containingFile)) {
      if (isAbsoluteSpecifier(name)) {
        return undefined
      }
      if (isRelativeSpecifier(name)) {
        const from = below(containingFile)
        if (from === undefined) {
          return undefined
        }
        const result = resolveRelative(name, from, kind, (path) => {
          const absolute = join(root, path)
          return memory.get(absolute) ?? answers.get(path)
        })
        if (result.kind !== 'found') {
          return undefined
        }
        const resolvedFileName = join(root, result.path)
        return {
          resolvedFileName,
          extension: extensionOf(resolvedFileName),
          isExternalLibraryImport: false,
          resolvedUsingTsExtension: /\.(?:ts|tsx|mts)$/.test(name) && !name.endsWith('.d.ts'),
        }
      }
      if (permitted.includes(name)) {
        return resolvePackage(name, agentFile)
      }
      const mapped = kind === 'view' && viewPackages !== undefined && Object.hasOwn(viewPackages, name)
      if (mapped) {
        const packageFolder = real.realpath(viewPackages[name] ?? '')
        return resolvePackage(name, join(packageFolder, '__resolve__.ts'), [packageFolder])
      }
      if (sideFile !== undefined && isOwnPackage(name)) {
        return resolvePackage(name, sideFile, ownFolders(name))
      }
      if (isUnder(containingFile, folder) || memory.has(containingFile)) {
        return undefined
      }
    }
    if (isAbsoluteSpecifier(name)) {
      return undefined
    }
    const { resolvedModule } = ts.resolveModuleName(name, containingFile, options, resolveHost)
    if (!resolvedModule) {
      return undefined
    }
    if (isRelativeSpecifier(name)) {
      const own = packageOf(containingFile)
      if (own === undefined || !isUnder(resolvedModule.resolvedFileName, own)) {
        return undefined
      }
      return resolvedModule
    }
    if (!withinSlot(containingFile, resolvedModule)) {
      return undefined
    }
    registerPackage(resolvedModule.resolvedFileName)
    return resolvedModule
  }

  const sourceFile = (fileName: string, languageVersionOrOptions: ts.ScriptTarget | ts.CreateSourceFileOptions) => {
    const text = textOf(fileName)
    if (text === undefined) {
      return undefined
    }
    const shown = isOwn(fileName) && isCodeLike(fileName) ? blankDirectives(fileName, text) : text
    const cached = session.sourceFiles.get(fileName)
    if (cached?.text === shown) {
      return cached.file
    }
    const file = ts.createSourceFile(fileName, shown, languageVersionOrOptions, false)
    session.sourceFiles.set(fileName, { text: shown, file })
    return file
  }

  return {
    resolveOne,
    getSourceFile: sourceFile,
    getDefaultLibFileName: (compilerOptions) => join(libFolder, ts.getDefaultLibFileName(compilerOptions)),
    getDefaultLibLocation: () => libFolder,
    writeFile: () => undefined,
    getCurrentDirectory: () => folder,
    getCanonicalFileName: (fileName) => fileName,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: (fileName) => {
      if (memory.has(fileName)) {
        return true
      }
      const answer = answerOf(fileName)
      if (answer !== undefined) {
        return typeof answer === 'string'
      }
      return (
        (!isUnder(fileName, root) || packageOf(fileName) !== undefined) &&
        isAllowed(fileName) &&
        real.fileExists(fileName)
      )
    },
    readFile: textOf,
    directoryExists: () => false,
    getDirectories: () => [],
    resolveModuleNameLiterals: (literals, containingFile) =>
      literals.map((literal) => ({ resolvedModule: resolveOne(literal.text, containingFile) })),
    resolveTypeReferenceDirectiveReferences: (references, containingFile) =>
      references.map((reference) => {
        const name = typeof reference === 'string' ? reference : reference.fileName
        if (isOwn(containingFile)) {
          return { resolvedTypeReferenceDirective: undefined }
        }
        const { resolvedTypeReferenceDirective } = ts.resolveTypeReferenceDirective(
          name,
          containingFile,
          options,
          resolveHost,
        )
        if (resolvedTypeReferenceDirective?.resolvedFileName) {
          registerPackage(resolvedTypeReferenceDirective.resolvedFileName)
        }
        return { resolvedTypeReferenceDirective }
      }),
  }
}

const isCodeLike = (path: string): boolean => /\.(?:ts|tsx|mts|js|mjs|jsx)$/.test(path)

/**
 * The `Intl.Locale` methods of Node.js 24. `lib.esnext.intl.d.ts` also loads `Temporal`.
 */
const INTL_LOCALE = `declare namespace Intl {
  interface Locale {
    getCalendars(): string[]
    getCollations(): string[]
    getHourCycles(): string[]
    getNumberingSystems(): string[]
    getTextInfo(): TextInfo
    getTimeZones(): string[] | undefined
    getWeekInfo(): WeekInfo
  }
  interface TextInfo {
    direction?: 'ltr' | 'rtl'
  }
  interface WeekInfo {
    firstDay: number
    weekend: number[]
  }
}
`

/**
 * The ambient file of a script: `console` and the web globals of a task. Each declared global and member exists in a
 * task process on Node.js 24 and 26. No other global of Node.js or of a browser is declared. The file also declares the
 * `Intl.Locale` methods.
 */
export const AMBIENT_SCRIPT = `${INTL_LOCALE}declare const console: {
  log(...data: unknown[]): void
  info(...data: unknown[]): void
  warn(...data: unknown[]): void
  error(...data: unknown[]): void
  debug(...data: unknown[]): void
}
interface Headers {
  get(name: string): string | null
  has(name: string): boolean
  set(name: string, value: string): void
  append(name: string, value: string): void
  forEach(callback: (value: string, name: string) => void): void
}
declare var Headers: { prototype: Headers; new (init?: Record<string, string> | [string, string][]): Headers }
interface AbortSignal {
  readonly aborted: boolean
  readonly reason: unknown
  throwIfAborted(): void
}
declare var AbortSignal: {
  prototype: AbortSignal
  timeout(ms: number): AbortSignal
  any(signals: AbortSignal[]): AbortSignal
}
interface AbortController {
  readonly signal: AbortSignal
  abort(reason?: unknown): void
}
declare var AbortController: { prototype: AbortController; new (): AbortController }
interface Response {
  readonly ok: boolean
  readonly status: number
  readonly statusText: string
  readonly headers: Headers
  readonly url: string
  arrayBuffer(): Promise<ArrayBuffer>
  json(): Promise<unknown>
  text(): Promise<string>
}
declare var Response: { prototype: Response }
interface RequestInit {
  method?: string
  headers?: Headers | Record<string, string> | [string, string][]
  body?: string | Uint8Array | URLSearchParams
  signal?: AbortSignal | null
}
declare function fetch(input: string | URL, init?: RequestInit): Promise<Response>
interface URL {
  href: string
  readonly origin: string
  protocol: string
  host: string
  hostname: string
  port: string
  pathname: string
  search: string
  hash: string
  readonly searchParams: URLSearchParams
  toString(): string
}
declare var URL: { prototype: URL; new (url: string | URL, base?: string | URL): URL }
interface URLSearchParams {
  get(name: string): string | null
  getAll(name: string): string[]
  has(name: string): boolean
  set(name: string, value: string): void
  append(name: string, value: string): void
  delete(name: string): void
  toString(): string
}
declare var URLSearchParams: {
  prototype: URLSearchParams
  new (init?: string | Record<string, string> | [string, string][] | URLSearchParams): URLSearchParams
}
interface TextEncoder {
  encode(input?: string): Uint8Array
}
declare var TextEncoder: { prototype: TextEncoder; new (): TextEncoder }
interface TextDecoder {
  decode(input?: Uint8Array | ArrayBuffer): string
}
declare var TextDecoder: { prototype: TextDecoder; new (): TextDecoder }
declare function atob(data: string): string
declare function btoa(data: string): string
`
