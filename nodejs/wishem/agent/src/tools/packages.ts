import { readFile, realpath } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { manifestEntries, packageNameProblem, packagesInputs, rangeProblem, sideProblem } from '@thrashplay/wishem-core'
import type { CodePart, PackageSide, PackagesPart } from '@thrashplay/wishem-core'
import type { Port, RecordedInput } from '@thrashplay/wishem-hub'
import { packageImports } from '@thrashplay/wishem-scripts'
import { CodeCheckError } from '../check/checker.js'
import { AGENT_ID } from '../wishes/ids.js'
import { agentInputs } from '../wishes/wish-list.js'
import type { AgentPart, PackageRequest, RequestStatus, WishRequest } from '../wishes/wish-list.js'
import { NOT_RUNNING, SESSION_CLOSED, problemLine, submit } from './change.js'
import type { AddPackageArgs, RemovePackageArgs } from './schemas.js'
import type { OpenRequest, Tool, ToolContext, ToolResult } from './types.js'

/**
 * The limit of one call of `addPackage`, in ms.
 */
export const CALL_LIMIT_MS = 240_000
/**
 * The limit of one install, in ms from `packages/add`.
 */
export const INSTALL_LIMIT_MS = 360_000
/**
 * The most characters of `typesText` before the cut line.
 */
export const TYPES_TEXT_LIMIT = 16_384

const NO_PACKAGES = 'This workbench has no packages. Start it with wishem workbench in a project.'
const PENDING_TEXT = {
  waiting: 'The person has not answered yet. Call addPackage again with the same input to keep waiting.',
  installing: 'The install has not ended yet. Call addPackage again with the same input to keep waiting.',
} as const
const INSTALL_LIMIT_TEXT = (side: PackageSide): string =>
  `The install did not end in 360 seconds. The package stays in ${side}/package.json.`

interface Call {
  readonly name: string
  readonly range: string
  readonly side: PackageSide
  /**
   * The time (ms since the epoch) at which this call ends.
   */
  readonly deadline: number
}

type Ended<T> =
  { readonly kind: 'done'; readonly value: T } | { readonly kind: 'closed' } | { readonly kind: 'deadline' }

/**
 * Checks `check` once, and then after each `applied` event of the port. Ends with its first value that is not
 * `undefined`, at the close of the session, or at the deadline. The subscription ends with the wait.
 */
const waitUntil = <T>(
  port: Pick<Port, 'subscribe'>,
  closed: Promise<void>,
  deadline: number,
  check: () => T | undefined,
): Promise<Ended<T>> =>
  new Promise((resolve) => {
    let unsubscribe: () => void = () => undefined
    let isDone = false
    const timer = setTimeout(
      () => {
        finish({ kind: 'deadline' })
      },
      Math.max(0, deadline - Date.now()),
    )
    const finish = (ended: Ended<T>): void => {
      if (isDone) {
        return
      }
      isDone = true
      unsubscribe()
      clearTimeout(timer)
      resolve(ended)
    }
    const test = (): void => {
      const value = check()
      if (value !== undefined) {
        finish({ kind: 'done', value })
      }
    }
    void closed.then(() => {
      finish({ kind: 'closed' })
    })
    unsubscribe = port.subscribe((event) => {
      if (event.type === 'applied') {
        test()
      }
    })
    test()
  })

const requestOf = (context: ToolContext, seq: number): WishRequest | undefined =>
  (context.port.read()[AGENT_ID] as AgentPart | undefined)?.wishes
    .find((entry) => entry.wish === context.wish)
    ?.requests?.find((request) => request.seq === seq)

const packageRequestOf = (context: ToolContext, seq: number): PackageRequest | undefined => {
  const request = requestOf(context, seq)
  return request?.kind === 'run' ? undefined : request
}

/**
 * Waits until the request leaves `waiting`. A request that the part does not hold counts as `stopped`.
 */
export const waitForAnswer = (
  context: ToolContext,
  seq: number,
  deadline: number,
): Promise<Ended<Exclude<RequestStatus, 'waiting'>>> =>
  waitUntil(context.port, context.whenClosed, deadline, () => {
    const status = requestOf(context, seq)?.status ?? 'stopped'
    return status === 'waiting' ? undefined : status
  })

type InstallEnd =
  | { readonly kind: 'installed' }
  | { readonly kind: 'failed'; readonly message: string; readonly lines: readonly string[] }
  | { readonly kind: 'needed' }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The end of the install that follows the input `after`: the first report that holds `installed` or `failed`, or
 * `needed` after a change of the package files. The add itself has `seq` equal to `after`, so it does not count.
 */
const installEnd = (context: ToolContext, after: number): InstallEnd | undefined => {
  const later: RecordedInput[] = []
  const record = context.record()
  for (let index = record.length - 1; index >= 0 && record[index].seq > after; index -= 1) {
    later.unshift(record[index])
  }
  const part = context.port.read()[context.packagesPart] as PackagesPart | undefined
  for (const input of later) {
    if (input.type === 'packages/report' && isRecord(input.payload) && isRecord(input.payload.install)) {
      const { install } = input.payload
      if (install.status === 'installed') {
        return { kind: 'installed' }
      }
      if (install.status === 'failed') {
        return {
          kind: 'failed',
          message: typeof install.message === 'string' ? install.message : '',
          lines: Array.isArray(install.lines) ? install.lines.filter((line) => typeof line === 'string') : [],
        }
      }
    } else if (input.type === 'packages/set-files' && part?.install.status === 'needed') {
      return { kind: 'needed' }
    }
  }
  return undefined
}

const waitForInstall = (context: ToolContext, after: number, deadline: number): Promise<Ended<InstallEnd>> =>
  waitUntil(context.port, context.whenClosed, deadline, () => installEnd(context, after))

const packagesOf = (context: ToolContext): PackagesPart | undefined =>
  context.port.read()[context.packagesPart] as PackagesPart | undefined

interface Checked {
  readonly part: PackagesPart
  readonly side: PackageSide
}

/**
 * The checks that come before any process or input. Gives the error result, or the part and the side.
 */
const checkArguments = (
  context: ToolContext,
  input: { name: string; range?: string; side: string },
  needsView: boolean,
): ToolResult | Checked => {
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  const part = packagesOf(context)
  if (part === undefined || (needsView && context.packages === undefined)) {
    return { ok: false, text: NO_PACKAGES }
  }
  const problem =
    packageNameProblem(input.name) ??
    (input.range === undefined ? undefined : rangeProblem(input.range)) ??
    sideProblem(input.side)
  if (problem !== undefined) {
    return { ok: false, text: problem }
  }
  return { part, side: input.side as PackageSide }
}

const isChecked = (value: ToolResult | Checked): value is Checked => 'part' in value

const dependencyRange = (part: PackagesPart, side: PackageSide, name: string): string | undefined =>
  manifestEntries(part.files[`${side}/package.json`])?.find(
    (entry) => entry.name === name && entry.field === 'dependencies',
  )?.range

const hasPackage = (part: PackagesPart, side: PackageSide, name: string): boolean =>
  manifestEntries(part.files[`${side}/package.json`])?.some(
    (entry) => entry.name === name && (entry.field === 'dependencies' || entry.field === 'devDependencies'),
  ) ?? false

const isUnder = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + sep)

const readJson = async (file: string): Promise<unknown> => {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as unknown
  } catch {
    return undefined
  }
}

/**
 * The import specifiers of the entry points of a package: each subpath of `exports`, or `.`.
 */
const specifiersOf = (name: string, manifest: unknown): string[] => {
  const exportsField = isRecord(manifest) ? manifest.exports : undefined
  if (isRecord(exportsField)) {
    const keys = Object.keys(exportsField)
    if (keys.length > 0 && keys.every((key) => key.startsWith('.'))) {
      return keys.map((key) => (key === '.' ? name : `${name}/${key.replace(/^\.\//, '')}`))
    }
  }
  return [name]
}

interface TypesInfo {
  readonly entryPoints: { specifier: string; types: string | null }[]
  readonly types: 'package' | 'types-package' | 'none'
  readonly typesText?: string
}

const NO_TYPES: TypesInfo = { entryPoints: [], types: 'none' }

const cutText = (text: string): string =>
  text.length > TYPES_TEXT_LIMIT ?
    `${text.slice(0, TYPES_TEXT_LIMIT)}\n// The file has ${String(text.length - TYPES_TEXT_LIMIT)} more characters.`
  : text

/**
 * The entry points of an installed package, the types file of each that the checker resolves, and the text of the
 * first types file. The tool reads files only under the real path of the project root.
 */
const typesOf = async (context: ToolContext, side: PackageSide, name: string): Promise<TypesInfo | ToolResult> => {
  const root = context.packages?.root
  if (root === undefined) {
    return NO_TYPES
  }
  let realRoot: string
  let folder: string
  try {
    realRoot = await realpath(root)
    folder = await realpath(join(root, side, 'node_modules', name))
  } catch {
    return NO_TYPES
  }
  if (!isUnder(folder, realRoot)) {
    return NO_TYPES
  }
  const specifiers = specifiersOf(name, await readJson(join(folder, 'package.json')))
  const scripts = context.folders[side]?.scripts
  let resolved: (string | null)[] = specifiers.map(() => null)
  if (scripts !== undefined) {
    try {
      resolved = await context.checker.resolvePackage({ folder: scripts }, specifiers)
    } catch (error) {
      if (error instanceof CodeCheckError) {
        return { ok: false, text: error.reason === 'closed' ? SESSION_CLOSED : error.message }
      }
      throw error
    }
  }
  const paths = resolved.map((path) => {
    if (path === null) {
      return null
    }
    const below = relative(root, path)
    return below.startsWith('..') || isAbsolute(below) ? null : below.split(sep).join('/')
  })
  const entryPoints = specifiers.map((specifier, index) => ({ specifier, types: paths[index] ?? null }))
  const first = paths.find((path) => path !== null)
  if (first === undefined) {
    return { entryPoints, types: 'none' }
  }
  const types = first.includes('/node_modules/@types/') ? 'types-package' : 'package'
  const firstTypes = entryPoints[0].types
  if (firstTypes === null) {
    return { entryPoints, types }
  }
  try {
    const file = await realpath(join(root, firstTypes))
    if (isUnder(file, realRoot)) {
      return { entryPoints, types, typesText: cutText(await readFile(file, 'utf8')) }
    }
  } catch {
    // The file is gone, so the result has no text.
  }
  return { entryPoints, types }
}

const isTypesInfo = (value: TypesInfo | ToolResult): value is TypesInfo => 'entryPoints' in value

const versionOf = async (
  context: ToolContext,
  part: PackagesPart,
  side: PackageSide,
  name: string,
  fallback?: string,
): Promise<string | undefined> => {
  const installed = part.installed[side][name] as string | undefined
  if (installed !== undefined) {
    return installed
  }
  const root = context.packages?.root
  if (root !== undefined) {
    const manifest = await readJson(join(root, side, 'node_modules', name, 'package.json'))
    if (isRecord(manifest) && typeof manifest.version === 'string') {
      return manifest.version
    }
  }
  return fallback
}

const noTypesText = (name: string): string =>
  `The package has no types. Add @types/${name} with addPackage. When no types package exists, a script cannot import the package: say this in your reply, and suggest a package that has types.`

const successResult = async (
  context: ToolContext,
  call: Call,
  extra: { seq?: number; unchanged?: true; installScript?: boolean; fallbackVersion?: string },
): Promise<ToolResult> => {
  const { name, side } = call
  const part = packagesOf(context)
  const info = await typesOf(context, side, name)
  if (!isTypesInfo(info)) {
    return info
  }
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  const version =
    part === undefined ? extra.fallbackVersion : await versionOf(context, part, side, name, extra.fallbackVersion)
  const value: Record<string, unknown> = {
    ok: true,
    ...(extra.seq === undefined ? {} : { seq: extra.seq }),
    ...(extra.unchanged === true ? { unchanged: true } : {}),
    name,
    side,
    ...(version === undefined ? {} : { version }),
    ...(extra.unchanged === true ? {} : { install: 'installed' }),
    entryPoints: info.entryPoints,
    types: info.types,
    ...(info.typesText === undefined ? {} : { typesText: info.typesText }),
    ...(extra.installScript === true ?
      { warnings: [`The install script of ${name} did not run. The package can fail.`] }
    : {}),
  }
  return info.types === 'none' ?
      { ok: true, value, text: `${JSON.stringify(value)}\n${noTypesText(name)}` }
    : { ok: true, value }
}

const pendingResult = (call: Call, stage: 'waiting' | 'installing', seq: number): ToolResult => ({
  ok: true,
  value: { ok: false, pending: true, stage, seq, name: call.name, side: call.side },
  text: PENDING_TEXT[stage],
})

const failedResult = (end: Extract<InstallEnd, { kind: 'failed' }>): ToolResult => ({
  ok: false,
  text: [end.message, ...end.lines].join('\n'),
  value: { ok: false, install: 'failed', message: end.message, lines: end.lines },
})

const answerResult = (name: string, answer: 'denied' | 'expired' | 'stopped'): ToolResult => ({
  ok: false,
  text:
    answer === 'denied' ?
      `The designer denied ${name}. It was not added. Do not ask again in this wish. Say in your reply what needs it.`
    : answer === 'expired' ?
      `The designer did not answer in 10 minutes, so ${name} was not added. Say in your reply what needs it.`
    : SESSION_CLOSED,
  value: { ok: false, answer },
})

const forget = (context: ToolContext, open: OpenRequest): void => {
  if (context.session.openRequest === open) {
    context.session.openRequest = undefined
  }
}

const isStillOpen = (context: ToolContext, open: OpenRequest): boolean =>
  open.stage === 'waiting' ?
    requestOf(context, open.seq)?.status === 'waiting'
  : open.addSeq === undefined ||
    (installEnd(context, open.addSeq) === undefined && Date.now() < (open.installDeadline ?? 0))

/**
 * Waits for the install of the open request until its limit or the end of the call.
 */
const waitInstall = async (context: ToolContext, call: Call, open: OpenRequest): Promise<ToolResult> => {
  const after = open.addSeq ?? open.seq
  const limit = open.installDeadline ?? Date.now()
  const ended = await waitForInstall(context, after, Math.min(call.deadline, limit))
  if (ended.kind === 'closed') {
    return { ok: false, text: SESSION_CLOSED }
  }
  if (ended.kind === 'deadline') {
    if (limit < call.deadline) {
      forget(context, open)
      return { ok: false, text: INSTALL_LIMIT_TEXT(call.side) }
    }
    return pendingResult(call, 'installing', after)
  }
  forget(context, open)
  const end = ended.value
  if (end.kind === 'failed') {
    return failedResult(end)
  }
  if (end.kind === 'needed') {
    return {
      ok: false,
      text: `A person changed the package files during the install, so the install of ${call.name} did not end for this add. Check the Packages panel.`,
    }
  }
  return successResult(context, call, {
    seq: after,
    installScript: packageRequestOf(context, open.seq)?.installScript,
    fallbackVersion: packageRequestOf(context, open.seq)?.version,
  })
}

/**
 * Waits for the send of `packages/add`, then waits for the install.
 */
const joinAdding = async (
  context: ToolContext,
  call: Call,
  open: OpenRequest,
  adding: Promise<ToolResult | undefined>,
): Promise<ToolResult> => {
  const failed = await adding
  if (failed !== undefined) {
    forget(context, open)
    return failed
  }
  return waitInstall(context, call, open)
}

/**
 * Waits for the answer of the designer, then sends `packages/add` and waits for the install.
 */
const afterAsk = async (context: ToolContext, call: Call, open: OpenRequest): Promise<ToolResult> => {
  const ended = await waitForAnswer(context, open.seq, call.deadline)
  if (ended.kind === 'closed') {
    return { ok: false, text: SESSION_CLOSED }
  }
  if (ended.kind === 'deadline') {
    return pendingResult(call, 'waiting', open.seq)
  }
  const status = ended.value
  if (status !== 'allowed') {
    forget(context, open)
    return answerResult(call.name, status)
  }
  if (open.adding !== undefined) {
    return joinAdding(context, call, open, open.adding)
  }
  const part = packagesOf(context)
  if (part !== undefined && dependencyRange(part, call.side, call.name) === call.range) {
    forget(context, open)
    return successResult(context, call, {
      unchanged: true,
      fallbackVersion: packageRequestOf(context, open.seq)?.version,
    })
  }
  const adding = (async (): Promise<ToolResult | undefined> => {
    const sent = await submit(context, 'addPackage', call.side, () =>
      packagesInputs.add({ name: call.name, range: call.range, side: call.side }),
    )
    if (!sent.ok) {
      return sent
    }
    open.addSeq = sent.value.seq as number
    open.installDeadline = Date.now() + (context.installLimitMs ?? INSTALL_LIMIT_MS)
    return undefined
  })()
  open.stage = 'installing'
  open.adding = adding
  return joinAdding(context, call, open, adding)
}

/**
 * Joins the open request in its stage.
 */
const joinOpen = (context: ToolContext, call: Call, open: OpenRequest): Promise<ToolResult> =>
  open.adding !== undefined ? joinAdding(context, call, open, open.adding)
  : open.stage === 'waiting' ? afterAsk(context, call, open)
  : waitInstall(context, call, open)

/**
 * Reads the view and sends `agent/ask`. Gives the open request, or the error result.
 */
const ask = async (context: ToolContext, call: Call): Promise<OpenRequest | ToolResult> => {
  const { name, range, side } = call
  const controller = new AbortController()
  void context.whenClosed.then(() => {
    controller.abort()
  })
  const metadata = await context.packages?.view({ name, range, signal: controller.signal })
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  if (!metadata?.ok) {
    return {
      ok: false,
      text:
        metadata?.young === true ?
          `No version of ${name} in ${range} is older than 24 hours, so the install refuses it. Ask for an older range.`
        : `The workbench could not read ${name}@${range} from the registry. ${metadata?.reason ?? ''}`.trimEnd(),
    }
  }
  await context.holdBeforeSubmit?.('addPackage')
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  const asked = await context.port.submit(
    agentInputs.ask({
      wish: context.wish,
      name,
      range,
      side,
      version: metadata.version,
      size: metadata.size,
      dependencies: metadata.dependencies,
      installScript: metadata.installScript,
    }),
  )
  if (!asked.ok) {
    return {
      ok: false,
      text:
        asked.reason === 'not-running' ? NOT_RUNNING
        : asked.reason === 'not-permitted' ? SESSION_CLOSED
        : `The workbench refused the request. ${asked.problems.map(problemLine).join('\n')}`,
    }
  }
  const request: OpenRequest = { seq: asked.seq, name, range, side, stage: 'waiting' }
  context.session.openRequest = request
  return request
}

const isRequest = (value: OpenRequest | ToolResult): value is OpenRequest => 'seq' in value

/**
 * Asks the designer to allow a package, adds it after the answer `allow`, waits for the install, and gives the
 * installed version, the entry points, and the types. A call ends after about 4 minutes with `pending`, and a call
 * with the same input joins the request, the ask in flight, or the install.
 */
export const addPackage: Tool<AddPackageArgs> = async (context, args) => {
  const checked = checkArguments(context, args, true)
  if (!isChecked(checked)) {
    return checked
  }
  const { part, side } = checked
  const { name, range } = args
  const call: Call = { name, range, side, deadline: Date.now() + (context.callLimitMs ?? CALL_LIMIT_MS) }
  const { session } = context
  const isSame = (other: { name: string; range: string; side: PackageSide }): boolean =>
    other.name === name && other.range === range && other.side === side
  const open = session.openRequest
  if (open !== undefined) {
    if (isSame(open)) {
      return joinOpen(context, call, open)
    }
    if (!isStillOpen(context, open)) {
      forget(context, open)
    }
  }
  if (session.asking !== undefined && isSame(session.asking)) {
    const ready = await session.asking.ready
    return isRequest(ready) ? joinOpen(context, call, ready) : ready
  }
  if (dependencyRange(part, side, name) === range) {
    return successResult(context, call, { unchanged: true })
  }
  const ready = ask(context, call)
  const asking = { name, range, side, ready }
  session.asking = asking
  let result: OpenRequest | ToolResult
  try {
    result = await ready
  } finally {
    if (session.asking === asking) {
      session.asking = undefined
    }
  }
  return isRequest(result) ? afterAsk(context, call, result) : result
}

/**
 * The scripts of the code part of a side that import the package, as warning lines in the order of the paths.
 */
const importWarnings = (context: ToolContext, side: PackageSide, name: string): string[] => {
  const code = context.port.read()[context.codeParts[side]] as CodePart | undefined
  return Object.entries(code ?? {})
    .filter(([path]) => path.startsWith('scripts/') && path.endsWith('.ts'))
    .sort(([a], [b]) =>
      a < b ? -1
      : a > b ? 1
      : 0,
    )
    .filter(([, text]) => packageImports(text).includes(name))
    .map(
      ([path]) => `${path} imports ${name}. It fails to load after Stop and Run, or after a restart of the workbench.`,
    )
}

/**
 * Removes a package with no approval, waits for the install, and names each script that imports the package.
 */
export const removePackage: Tool<RemovePackageArgs> = async (context, args) => {
  const checked = checkArguments(context, args, false)
  if (!isChecked(checked)) {
    return checked
  }
  const { part, side } = checked
  const { name } = args
  if (!hasPackage(part, side, name)) {
    return { ok: false, text: `The ${side} has no package ${name}.` }
  }
  const limit = Date.now() + (context.installLimitMs ?? INSTALL_LIMIT_MS)
  const sent = await submit(
    context,
    'removePackage',
    side,
    () => packagesInputs.remove({ name, side }),
    { name, side },
    () => Promise.resolve(importWarnings(context, side, name)),
  )
  if (!sent.ok) {
    return sent
  }
  const seq = sent.value.seq as number
  const ended = await waitForInstall(context, seq, limit)
  if (ended.kind === 'closed') {
    return { ok: false, text: SESSION_CLOSED }
  }
  if (ended.kind === 'deadline') {
    return { ok: false, text: `The install did not end in 360 seconds. ${name} is removed from ${side}/package.json.` }
  }
  const end = ended.value
  if (end.kind === 'failed') {
    return failedResult(end)
  }
  if (end.kind === 'needed') {
    return {
      ok: false,
      text: `A person changed the package files during the install, so the install of ${name} did not end for this removal. Check the Packages panel.`,
    }
  }
  return { ok: true, value: { ...sent.value, install: 'installed' } }
}
