import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, InputProblem, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { utf8Length } from './code.js'
import { deepFreeze, isEqual } from './equality.js'
import { ModelError } from './errors.js'

export const PACKAGES_ID = 'packages'
export const PACKAGES_FILES_ID = 'packages-files'

export type PackageSide = 'workbench' | 'product'
export type PackageFile = 'workbench/package.json' | 'product/package.json' | 'pnpm-lock.yaml'
export type PackageFiles = Readonly<Record<PackageFile, string | null>>
export type InstalledVersions = Readonly<Record<PackageSide, Readonly<Record<string, string>>>>

export interface PackageRef {
  readonly side: PackageSide
  readonly name: string
}

export type InstallState =
  | { readonly status: 'pending' | 'running'; readonly force?: true }
  | { readonly status: 'installed'; readonly restart?: readonly PackageRef[] }
  | { readonly status: 'needed' }
  | { readonly status: 'failed'; readonly message: string; readonly lines: readonly string[] }

export interface PackagesPart {
  readonly files: PackageFiles
  readonly install: InstallState
  readonly installed: InstalledVersions
}

export const PACKAGE_LIMITS = { manifestBytes: 262144, lockfileBytes: 4194304 } as const

const SIDES: readonly string[] = ['workbench', 'product']
const NAME = /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/
const RESERVED_NAMES: readonly string[] = ['node_modules', 'favicon.ico', 'workbench', 'product']
const MAX_NAME = 214
const MAX_RANGE = 64
const RANGE_CHARACTERS = /^[0-9A-Za-z.+\-^~<>=|* ]+$/

const XR = '(?:[xX*]|[0-9]+)'
const ID = '[0-9A-Za-z-]+'
const PRE = `(?:-${ID}(?:\\.${ID})*)`
const BUILD = `(?:\\+${ID}(?:\\.${ID})*)`
const PARTIAL = `v?${XR}(?:\\.${XR}(?:\\.${XR}${PRE}?${BUILD}?)?)?`
const PARTIAL_PATTERN = new RegExp(`^${PARTIAL}$`)
const SIMPLE_PATTERN = new RegExp(`^(?:<=|>=|[<>=^~])?${PARTIAL}$`)

const isRangeSet = (set: string): boolean => {
  const bounds = set.split(' - ')
  if (bounds.length > 1) {
    return bounds.length === 2 && bounds.every((bound) => PARTIAL_PATTERN.test(bound))
  }
  return set.split(/ +/).every((simple) => SIMPLE_PATTERN.test(simple))
}

const isRange = (range: string): boolean => {
  const sets = range.split('||')
  return sets.every((piece, index) => {
    let set = piece
    if (index > 0) {
      set = set.replace(/^ +/, '')
    }
    if (index < sets.length - 1) {
      set = set.replace(/ +$/, '')
    }
    return isRangeSet(set)
  })
}

/**
 * Gives the problem of a package name, or `undefined` for an npm package name.
 */
export const packageNameProblem = (name: unknown): string | undefined => {
  if (typeof name !== 'string') {
    return 'The name is not a text.'
  }
  if (name.length > MAX_NAME || !NAME.test(name) || RESERVED_NAMES.includes(name)) {
    return `The name "${name}" is not the name of an npm package.`
  }
  return undefined
}

/**
 * Gives the problem of a range, or `undefined` for `latest` or a version range of the registry.
 */
export const rangeProblem = (range: unknown): string | undefined => {
  if (typeof range !== 'string') {
    return 'The range is not a text.'
  }
  if (range === 'latest') {
    return undefined
  }
  if (range.length <= MAX_RANGE && RANGE_CHARACTERS.test(range) && isRange(range)) {
    return undefined
  }
  return `The range "${range}" is not a version range of the registry. Use a version, a range such as ^4.0.0, or latest.`
}

/**
 * Gives the problem of a side, or `undefined` for `workbench` or `product`.
 */
export const sideProblem = (side: unknown): string | undefined => {
  if (typeof side !== 'string') {
    return 'The side is not a text.'
  }
  return SIDES.includes(side) ? undefined : `The side "${side}" is not "workbench" or "product".`
}

export interface ManifestEntry {
  name: string
  range: string
  field: 'dependencies' | 'devDependencies' | 'optionalDependencies' | 'peerDependencies'
}

const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const parseObject = (text: string | null): Record<string, unknown> | undefined => {
  if (text === null) {
    return undefined
  }
  try {
    const value: unknown = JSON.parse(text)
    return isRecord(value) ? value : undefined
  } catch {
    return undefined
  }
}

/**
 * Lists the entries of the four dependency fields. Gives `undefined` for a text that is not a JSON object, or that has a
 * dependency field that is not an object of texts.
 */
export const manifestEntries = (text: string | null): ManifestEntry[] | undefined => {
  const object = parseObject(text)
  if (object === undefined) {
    return undefined
  }
  const entries: ManifestEntry[] = []
  for (const field of FIELDS) {
    if (!Object.hasOwn(object, field)) {
      continue
    }
    const value = object[field]
    if (!isRecord(value)) {
      return undefined
    }
    for (const [name, range] of Object.entries(value)) {
      if (typeof range !== 'string') {
        return undefined
      }
      entries.push({ name, range, field })
    }
  }
  return entries
}

/**
 * Applies the name rule and the range rule to each entry of the four dependency fields.
 */
export const manifestProblems = (text: string | null, side: PackageSide): string[] => {
  const entries = manifestEntries(text)
  if (entries === undefined) {
    return [`${side}/package.json is not a JSON object. Correct the file.`]
  }
  const problems: string[] = []
  for (const { name, range, field } of entries) {
    for (const problem of [packageNameProblem(name), rangeProblem(range)]) {
      if (problem !== undefined) {
        problems.push(`${side}/package.json ${field}: ${problem}`)
      }
    }
  }
  return problems
}

const FILES: readonly PackageFile[] = ['workbench/package.json', 'product/package.json', 'pnpm-lock.yaml']
const STATUSES: readonly string[] = ['pending', 'running', 'installed', 'needed', 'failed']
const MAX_LINES = 20

export interface PackagesInputs {
  add(payload: { name: string; range: string; side: PackageSide }): Input
  remove(payload: { name: string; side: PackageSide }): Input
  install(payload?: { force?: true }): Input
  setFiles(files: Partial<Record<PackageFile, string | null>>): Input
  lock(payload: { lockfile: string | null; basis: Record<PackageSide, string | null> }): Input
  report(payload: { install: InstallState; installed: InstalledVersions }): Input
}

const typeOf = (name: string): string => `${PACKAGES_ID}/${name}`

const TYPES = {
  add: typeOf('add'),
  remove: typeOf('remove'),
  install: typeOf('install'),
  setFiles: typeOf('set-files'),
  lock: typeOf('lock'),
  report: typeOf('report'),
} as const

/**
 * The functions that make the inputs of the part packages.
 */
export const packagesInputs: PackagesInputs = {
  add: (payload) => ({ type: TYPES.add, payload }),
  remove: (payload) => ({ type: TYPES.remove, payload }),
  install: (payload = {}) => ({ type: TYPES.install, payload }),
  setFiles: (files) => ({ type: TYPES.setFiles, payload: { files } }),
  lock: (payload) => ({ type: TYPES.lock, payload }),
  report: (payload) => ({ type: TYPES.report, payload }),
}

type Path = readonly (string | number)[]

const sideOf = (value: string): PackageSide => value as PackageSide

const fileLimit = (file: PackageFile): number =>
  file === 'pnpm-lock.yaml' ? PACKAGE_LIMITS.lockfileBytes : PACKAGE_LIMITS.manifestBytes

/**
 * The problem of a file text: it is not a text or null, or it is over the limit.
 */
const textProblem = (file: PackageFile, value: unknown): string | undefined => {
  if (value !== null && typeof value !== 'string') {
    return `The value of ${file} is not a text or null.`
  }
  if (value === null) {
    return undefined
  }
  const bytes = utf8Length(value)
  const limit = fileLimit(file)
  return bytes > limit ?
      `The text of ${file} has ${String(bytes)} bytes, and the limit is ${String(limit)}.`
    : undefined
}

interface Checked<T> {
  readonly value?: T
  readonly problems: InputProblem[]
}

const problem = (message: string, path: Path): InputProblem => ({ message, path })

const checkInstalled = (value: unknown, base: Path): Checked<InstalledVersions> => {
  if (!isRecord(value)) {
    return { problems: [problem('The installed versions are not an object.', base)] }
  }
  const problems: InputProblem[] = []
  const result: Record<string, Record<string, string>> = {}
  for (const side of SIDES) {
    const versions = Object.hasOwn(value, side) ? value[side] : undefined
    if (!isRecord(versions)) {
      problems.push(problem(`The installed versions of the ${side} are not an object.`, [...base, side]))
      continue
    }
    const copy: Record<string, string> = {}
    for (const [name, version] of Object.entries(versions)) {
      if (typeof version !== 'string') {
        problems.push(problem(`The installed version of ${name} is not a text.`, [...base, side, name]))
      } else {
        copy[name] = version
      }
    }
    result[side] = copy
  }
  return problems.length > 0 ? { problems } : { value: result as InstalledVersions, problems }
}

const checkRestart = (value: unknown, path: Path): Checked<PackageRef[]> => {
  const fail = { problems: [problem('The restart list is not a list of packages.', path)] }
  if (!Array.isArray(value)) {
    return fail
  }
  const refs: PackageRef[] = []
  for (const item of value as unknown[]) {
    if (
      !isRecord(item) ||
      typeof item.side !== 'string' ||
      sideProblem(item.side) !== undefined ||
      packageNameProblem(item.name) !== undefined
    ) {
      return fail
    }
    refs.push({ side: sideOf(item.side), name: item.name as string })
  }
  return { value: refs, problems: [] }
}

const checkInstall = (value: unknown, base: Path): Checked<InstallState> => {
  if (!isRecord(value)) {
    return { problems: [problem('The install state is not an object.', base)] }
  }
  const { status } = value
  if (typeof status !== 'string' || !STATUSES.includes(status)) {
    return {
      problems: [
        problem('The install status is not one of pending, running, installed, needed, or failed.', [
          ...base,
          'status',
        ]),
      ],
    }
  }
  if (status === 'needed' || status === 'installed' || status === 'pending' || status === 'running') {
    if ((status === 'pending' || status === 'running') && Object.hasOwn(value, 'force')) {
      if (value.force !== true) {
        return { problems: [problem('The force of the install state is not true.', [...base, 'force'])] }
      }
      return { value: { status, force: true }, problems: [] }
    }
    if (status === 'installed' && value.restart !== undefined) {
      const restart = checkRestart(value.restart, [...base, 'restart'])
      return restart.value === undefined ?
          { problems: restart.problems }
        : { value: { status, restart: restart.value }, problems: [] }
    }
    return { value: { status }, problems: [] }
  }
  const problems: InputProblem[] = []
  if (typeof value.message !== 'string') {
    problems.push(problem('The message of the failed install is not a text.', [...base, 'message']))
  }
  const { lines } = value
  if (
    !Array.isArray(lines) ||
    lines.length > MAX_LINES ||
    (lines as unknown[]).some((line) => typeof line !== 'string')
  ) {
    problems.push(
      problem(`The lines of the failed install are not a list of at most ${String(MAX_LINES)} texts.`, [
        ...base,
        'lines',
      ]),
    )
  }
  if (problems.length > 0) {
    return { problems }
  }
  return {
    value: { status: 'failed', message: value.message as string, lines: [...(lines as string[])] },
    problems: [],
  }
}

const refuse = (problems: InputProblem[]): never => {
  throw new InputRefusedError(problems)
}

const notObject = (): never => refuse([problem('The payload is not an object.', ['payload'])])

interface Manifest {
  readonly object: Record<string, unknown>
  readonly dependencies: Record<string, string>
  readonly devDependencies: Record<string, string>
}

/**
 * Reads the text of a side. Gives `undefined` when the text is not an object with object-of-texts dependency fields.
 */
const readManifest = (text: string | null): Manifest | undefined => {
  const object = parseObject(text)
  if (object === undefined) {
    return undefined
  }
  const fields: Record<string, Record<string, string>> = {}
  for (const field of ['dependencies', 'devDependencies']) {
    const value = Object.hasOwn(object, field) ? object[field] : {}
    if (!isRecord(value) || Object.values(value).some((entry) => typeof entry !== 'string')) {
      return undefined
    }
    fields[field] = { ...(value as Record<string, string>) }
  }
  return { object, dependencies: fields.dependencies, devDependencies: fields.devDependencies }
}

const sorted = (record: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(record).sort(([a], [b]) =>
      a < b ? -1
      : a > b ? 1
      : 0,
    ),
  )

/**
 * Writes the text of a manifest. A field keeps its place, and a new field goes last.
 */
const writeManifest = (
  manifest: Manifest,
  dependencies: Record<string, string>,
  devDependencies: Record<string, string>,
) => {
  const next: Record<string, unknown> = { ...manifest.object }
  next.dependencies = sorted(dependencies)
  if (Object.hasOwn(manifest.object, 'devDependencies')) {
    next.devDependencies = devDependencies
  }
  return JSON.stringify(next, null, 2) + '\n'
}

const checkSide = (payload: Record<string, unknown>, withRange: boolean): InputProblem[] => {
  const problems: InputProblem[] = []
  const checks: [string, string | undefined][] = [['name', packageNameProblem(payload.name)]]
  if (withRange) {
    checks.push(['range', rangeProblem(payload.range)])
  }
  checks.push(['side', sideProblem(payload.side)])
  for (const [field, message] of checks) {
    if (message !== undefined) {
      problems.push(problem(message, ['payload', field]))
    }
  }
  return problems
}

const withInstall = (part: PackagesPart, files: PackageFiles, install: InstallState): PackagesPart =>
  deepFreeze({ files, install, installed: part.installed })

const packageEdit = (part: PackagesPart, payload: unknown, kind: 'add' | 'remove'): PackagesPart => {
  if (!isRecord(payload)) {
    return notObject()
  }
  const problems = checkSide(payload, kind === 'add')
  if (problems.length > 0) {
    return refuse(problems)
  }
  const side = sideOf(payload.side as string)
  const name = payload.name as string
  const file: PackageFile = `${side}/package.json`
  const manifest = readManifest(part.files[file])
  if (manifest === undefined) {
    return refuse([problem(`${file} is not a JSON object. Correct the file.`, ['payload', 'side'])])
  }
  const { dependencies, devDependencies } = manifest
  if (kind === 'add') {
    const range = payload.range as string
    if (Object.hasOwn(dependencies, name) && dependencies[name] === range) {
      return refuse([problem(`The ${side} already has ${name} ${range}.`, ['payload', 'name'])])
    }
    dependencies[name] = range
  } else {
    if (!Object.hasOwn(dependencies, name) && !Object.hasOwn(devDependencies, name)) {
      return refuse([problem(`The ${side} has no package ${name}.`, ['payload', 'name'])])
    }
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete dependencies[name]
  }
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete devDependencies[name]
  const text = writeManifest(manifest, dependencies, devDependencies)
  const limit = textProblem(file, text)
  if (limit !== undefined) {
    return refuse([problem(limit, ['payload'])])
  }
  return withInstall(part, { ...part.files, [file]: text }, { status: 'pending' })
}

const installInput = (part: PackagesPart, payload: unknown): PackagesPart => {
  let force = false
  if (payload !== null && payload !== undefined) {
    if (!isRecord(payload)) {
      return notObject()
    }
    if (Object.hasOwn(payload, 'force')) {
      if (payload.force !== true) {
        return refuse([problem('The force is not true.', ['payload', 'force'])])
      }
      force = true
    }
  }
  const install: InstallState = force ? { status: 'pending', force: true } : { status: 'pending' }
  return isEqual(part.install, install) ? part : withInstall(part, part.files, install)
}

const setFilesInput = (part: PackagesPart, payload: unknown): PackagesPart => {
  if (!isRecord(payload)) {
    return notObject()
  }
  if (!isRecord(payload.files)) {
    return refuse([problem('The payload has no "files" object.', ['payload', 'files'])])
  }
  const problems: InputProblem[] = []
  const next: Record<string, string | null> = { ...part.files }
  let changed = false
  for (const [file, value] of Object.entries(payload.files)) {
    if (!FILES.includes(file as PackageFile)) {
      problems.push(problem(`The file "${file}" is not one of ${FILES.join(', ')}.`, ['payload', 'files', file]))
      continue
    }
    const message = textProblem(file as PackageFile, value)
    if (message !== undefined) {
      problems.push(problem(message, ['payload', 'files', file]))
    } else if (next[file] !== value) {
      next[file] = value as string | null
      changed = true
    }
  }
  if (problems.length > 0) {
    return refuse(problems)
  }
  return changed ? withInstall(part, next as unknown as PackageFiles, { status: 'needed' }) : part
}

const lockInput = (part: PackagesPart, payload: unknown): PackagesPart => {
  if (!isRecord(payload)) {
    return notObject()
  }
  const problems: InputProblem[] = []
  const lockMessage = textProblem('pnpm-lock.yaml', payload.lockfile)
  if (lockMessage !== undefined) {
    problems.push(problem(lockMessage, ['payload', 'lockfile']))
  }
  const { basis } = payload
  if (!isRecord(basis)) {
    problems.push(problem('The basis is not an object.', ['payload', 'basis']))
  } else {
    for (const side of SIDES) {
      const value = Object.hasOwn(basis, side) ? basis[side] : undefined
      if (value !== null && typeof value !== 'string') {
        problems.push(problem(`The basis of the ${side} is not a text or null.`, ['payload', 'basis', side]))
      }
    }
  }
  if (problems.length > 0) {
    return refuse(problems)
  }
  const known = basis as Record<string, string | null>
  if (
    known.workbench !== part.files['workbench/package.json'] ||
    known.product !== part.files['product/package.json']
  ) {
    return refuse([problem('The lockfile is for different package.json files.', ['payload', 'basis'])])
  }
  const lockfile = payload.lockfile as string | null
  if (part.files['pnpm-lock.yaml'] === lockfile) {
    return part
  }
  return deepFreeze({
    files: { ...part.files, 'pnpm-lock.yaml': lockfile },
    install: part.install,
    installed: part.installed,
  })
}

const reportInput = (part: PackagesPart, payload: unknown): PackagesPart => {
  if (!isRecord(payload)) {
    return notObject()
  }
  const install = checkInstall(payload.install, ['payload', 'install'])
  const installed = checkInstalled(payload.installed, ['payload', 'installed'])
  const problems = [...install.problems, ...installed.problems]
  if (problems.length > 0 || install.value === undefined || installed.value === undefined) {
    return refuse(problems)
  }
  if (isEqual(part.install, install.value) && isEqual(part.installed, installed.value)) {
    return part
  }
  return deepFreeze({ files: part.files, install: install.value, installed: installed.value })
}

const EMPTY_INSTALLED: InstalledVersions = { workbench: {}, product: {} }

/**
 * Makes the model subsystem `packages`. Throws a `ModelError` when a first text or state is not correct.
 */
export const createPackages = (options: {
  files: PackageFiles
  install?: InstallState
  installed?: InstalledVersions
}): ModelSubsystem<PackagesPart> => {
  const messages: InputProblem[] = []
  const files: Record<string, string | null> = {}
  for (const file of FILES) {
    const value: unknown = options.files[file]
    const message = textProblem(file, value)
    if (message !== undefined) {
      messages.push(problem(message, ['files', file]))
    }
    files[file] = value as string | null
  }
  const install = checkInstall(options.install ?? { status: 'pending' }, ['install'])
  const installed = checkInstalled(options.installed ?? EMPTY_INSTALLED, ['installed'])
  messages.push(...install.problems, ...installed.problems)
  if (messages.length > 0 || install.value === undefined || installed.value === undefined) {
    throw new ModelError(
      messages.map(({ message, path }) => ({ severity: 'error' as const, message, path: [...(path ?? [])] })),
    )
  }
  const initial = deepFreeze<PackagesPart>({
    files: files as unknown as PackageFiles,
    install: install.value,
    installed: installed.value,
  })

  return {
    id: PACKAGES_ID,
    inputs: Object.values(TYPES),
    initial,
    apply: (part: PackagesPart, input: RecordedInput): PackagesPart => {
      const { type, payload } = input
      if (type === TYPES.add) {
        return packageEdit(part, payload, 'add')
      }
      if (type === TYPES.remove) {
        return packageEdit(part, payload, 'remove')
      }
      if (type === TYPES.install) {
        return installInput(part, payload)
      }
      if (type !== TYPES.setFiles && type !== TYPES.lock && type !== TYPES.report) {
        return refuse([problem(`The part packages does not apply the input type "${type}".`, ['type'])])
      }
      if (input.source !== PACKAGES_FILES_ID) {
        return refuse([problem(`Only the package storage sends ${type}.`, ['type'])])
      }
      if (type === TYPES.setFiles) {
        return setFilesInput(part, payload)
      }
      return type === TYPES.lock ? lockInput(part, payload) : reportInput(part, payload)
    },
  }
}
