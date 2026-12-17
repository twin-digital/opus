import { CodeCheckError } from '@thrashplay/wishem-agent'
import type { CodeCheck, CodeChecker, CodeKind } from '@thrashplay/wishem-agent'
import { isModelLoaded, PACKAGES_ID, PRODUCT_LOAD_ID } from '@thrashplay/wishem-core'
import type {
  CodePart,
  ComponentTypeDefinition,
  Id,
  Model,
  PackagesPart,
  ProblemList,
  ProblemThing,
  ProductProblem,
} from '@thrashplay/wishem-core'
import { PRODUCT_CODE_ID, PRODUCT_ID } from '@thrashplay/wishem-host-nodejs'
import type { Hub, HubEvent } from '@thrashplay/wishem-hub'
import { shortId } from '../src/components/entity-name.ts'
import { relativeText, scriptThing } from './script-problems.ts'

/**
 * The key of the problem list for the rows of the code check.
 */
export const CHECK_PROBLEMS_KEY = 'check'

/**
 * The text of the row that shows while the first pass of the code check runs.
 */
export const CHECK_RUNS_TEXT = 'The code check of the scripts and the views runs.'

export interface CodeCheckRowsContext {
  kind: CodeKind
  /**
   * The name of the checked file, for example `Count`.
   */
  name: string
  /**
   * The absolute folder of the source.
   */
  folder: string
  /**
   * The names of the files of the folder in the code part.
   */
  names: readonly string[]
  componentType: Id | undefined
  labelOf: (componentType: Id) => string | undefined
}

const SUFFIXES = {
  script: { code: '.ts', sidecar: '.script.json' },
  view: { code: '.tsx', sidecar: '.view.json' },
} as const

const DRIVE = /^[A-Za-z]:/

const isFileName = (name: string, names: readonly string[]): boolean =>
  name !== '' && !/[\\/\s:]/.test(name) && names.includes(name)

const isOutside = (file: string): boolean =>
  file.startsWith('/') || file.startsWith('\\') || DRIVE.test(file) || file.split(/[\\/]/).includes('..')

const lastName = (file: string): string => file.slice(Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')) + 1)

const isCodeCheck = (value: unknown): value is CodeCheck =>
  typeof value === 'object' && value !== null && Array.isArray((value as { problems?: unknown }).problems)

/**
 * The rows of one checked file. `result` is the check, or the error of a check that did not end. A check that is
 * closed gives no row.
 */
export const codeCheckRows = (result: unknown, context: CodeCheckRowsContext): ProductProblem[] => {
  const { kind, name, folder, names } = context
  const suffix = SUFFIXES[kind]
  const codeFile = `${name}${suffix.code}`
  const sidecarFile = `${name}${suffix.sidecar}`
  const clean = (text: string): string => relativeText(text, folder)

  const thingOf = (file: string | undefined): ProblemThing | undefined => {
    if (file !== codeFile && file !== sidecarFile) {
      return undefined
    }
    if (kind === 'script') {
      return scriptThing(name, context.componentType, context.labelOf)
    }
    const { componentType } = context
    const type = componentType === undefined ? undefined : (context.labelOf(componentType) ?? shortId(componentType))
    return {
      kind: 'view',
      view: codeFile,
      ...(componentType === undefined ? {} : { componentType }),
      label: type === undefined ? `View ${name}` : `View ${name} · ${type}`,
    }
  }

  const row = (
    severity: ProductProblem['severity'],
    message: string,
    file?: string,
    position: { line?: number; column?: number } = {},
  ): ProductProblem => {
    const thing = thingOf(file)
    return {
      severity,
      source: kind,
      ...(file === undefined ? {} : { file }),
      ...(position.line === undefined ? {} : { line: position.line }),
      ...(position.line === undefined || position.column === undefined ? {} : { column: position.column }),
      message,
      ...(thing === undefined ? {} : { thing }),
    }
  }

  if (!isCodeCheck(result)) {
    if (result instanceof CodeCheckError && result.reason === 'closed') {
      return []
    }
    return [row('message', clean(result instanceof Error ? result.message : String(result)), codeFile)]
  }

  const rows: ProductProblem[] = result.problems.map((problem) => {
    const text = clean(problem.code === undefined ? problem.message : `${problem.code} ${problem.message}`)
    if (isOutside(problem.file)) {
      return row('error', `${lastName(problem.file)}: ${text}`, undefined, problem)
    }
    return row('error', text, problem.file, problem)
  })
  for (const warning of result.warnings) {
    const separator = warning.indexOf(': ')
    const file = separator < 0 ? '' : warning.slice(0, separator)
    rows.push(
      isFileName(file, names) ?
        row('warning', clean(warning.slice(separator + 2)), file)
      : row('warning', clean(warning)),
    )
  }
  if (result.more > 0) {
    rows.push(row('message', `${String(result.more)} more problems of ${codeFile} are not shown.`, codeFile))
  }
  return rows
}

export interface CodeCheckProblemsOptions {
  hub: Hub
  list: ProblemList
  checker: CodeChecker
  /**
   * The absolute folders of the product. A missing folder gives no file of its kind.
   */
  folders: { scripts?: string; views?: string }
  /**
   * Gets the line of a fault of the source, with no prefix.
   */
  log?: (line: string) => void
  /**
   * Gets `wishem: test: the code check of <name> starts` before each `checkCode`.
   */
  testLog?: (line: string) => void
}

export interface CodeCheckProblems {
  /**
   * Starts the first pass. A second call does nothing.
   */
  start(): void
  /**
   * Resolves when the queue is empty and no check runs. For tests and the bench.
   */
  idle(): Promise<void>
  /**
   * Ends the check that runs, closes the checker, and sets no row after it. Same promise on each call.
   */
  close(): Promise<void>
}

const PORT_ID = 'code-check-problems'
const NAME = /^[A-Za-z][A-Za-z0-9]*$/

type Role = 'scripts' | 'views'

interface Entry {
  key: string
  role: Role
  kind: CodeKind
  name: string
}

const ROLES: readonly { role: Role; kind: CodeKind }[] = [
  { role: 'scripts', kind: 'script' },
  { role: 'views', kind: 'view' },
]

const textOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const rowId = (row: ProductProblem): string => JSON.stringify([row.source, row.file, row.line, row.column, row.message])

const componentTypeOf = (sidecar: string): Id | undefined => {
  try {
    const value = (JSON.parse(sidecar) as { componentType?: unknown } | null)?.componentType
    return typeof value === 'string' ? value : undefined
  } catch {
    return undefined
  }
}

/**
 * The names of the files of a role in a code part, with the text of each. A file in a folder inside the role has the
 * name with its `/`.
 */
const textsOf = (code: CodePart, role: Role): Record<string, string> => {
  const prefix = `${role}/`
  return Object.fromEntries(
    Object.entries(code)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, text]) => [path.slice(prefix.length), text]),
  )
}

/**
 * The checked files of a code part: each script `scripts/<n>.ts` with `scripts/<n>.script.json`, then each view
 * `views/<n>.tsx` with `views/<n>.view.json`, by name.
 */
const checkedFiles = (code: CodePart, folders: CodeCheckProblemsOptions['folders']): Map<string, Entry> => {
  const files = new Map<string, Entry>()
  for (const { role, kind } of ROLES) {
    if (folders[role] === undefined) {
      continue
    }
    const { code: codeSuffix, sidecar } = SUFFIXES[kind]
    const prefix = `${role}/`
    const names = Object.keys(code)
      .filter((path) => path.startsWith(prefix) && path.endsWith(codeSuffix))
      .map((path) => path.slice(prefix.length, -codeSuffix.length))
      .filter((name) => NAME.test(name) && Object.hasOwn(code, `${prefix}${name}${sidecar}`))
      .sort((left, right) =>
        left < right ? -1
        : left > right ? 1
        : 0,
      )
    for (const name of names) {
      const key = `${kind}:${name}`
      files.set(key, { key, role, kind, name })
    }
  }
  return files
}

interface Seen {
  code: CodePart | undefined
  definitions: readonly ComponentTypeDefinition[] | undefined
  definitionsText: string | undefined
  installed: Readonly<Record<string, string>> | undefined
  ready: boolean
}

/**
 * Checks each script and each view of the product with the code check, one file at a time, and sets the rows under
 * the key `check`. It reads only the hub: the parts `product-code`, `product`, and `packages`.
 */
export const startCodeCheckProblems = (options: CodeCheckProblemsOptions): CodeCheckProblems => {
  const { hub, list, checker, folders, log, testLog } = options
  const port = hub.attach({ id: PORT_ID, kind: 'output' })
  const queue = new Set<string>()
  const rows = new Map<string, ProductProblem[]>()
  let files = new Map<string, Entry>()
  let seen: Seen = {
    code: undefined,
    definitions: undefined,
    definitionsText: undefined,
    installed: undefined,
    ready: false,
  }
  let firstDone = false
  let firstPass = false
  let started = false
  let closed = false
  let loop: Promise<void> | undefined
  let sets: Promise<void> = Promise.resolve()
  let unsubscribe: (() => void) | undefined
  let closing: Promise<void> | undefined

  const read = () => {
    const joined = port.read()
    const code = joined[PRODUCT_CODE_ID] as CodePart | undefined
    const product = joined[PRODUCT_ID] as Model | undefined
    const installed = (joined[PACKAGES_ID] as PackagesPart | undefined)?.installed.product
    return {
      code,
      definitions: product?.definitions,
      installed,
      ready: product !== undefined && code !== undefined && isModelLoaded(joined[PRODUCT_LOAD_ID]),
    }
  }

  const publish = (): void => {
    if (closed) {
      return
    }
    const shown: ProductProblem[] =
      firstPass ? [{ severity: 'message', source: 'script', message: CHECK_RUNS_TEXT }] : []
    const ids = new Set<string>()
    for (const key of files.keys()) {
      for (const row of rows.get(key) ?? []) {
        const id = rowId(row)
        if (!ids.has(id)) {
          ids.add(id)
          shown.push(row)
        }
      }
    }
    sets = sets.then(() => (closed ? undefined : list.set(CHECK_PROBLEMS_KEY, shown))).catch(() => undefined)
  }

  const checkOne = async (entry: Entry): Promise<void> => {
    const { key, role, kind, name } = entry
    const folder = folders[role]
    const { code, definitions } = read()
    const { code: codeSuffix, sidecar: sidecarSuffix } = SUFFIXES[kind]
    const text = code?.[`${role}/${name}${codeSuffix}`]
    const sidecar = code?.[`${role}/${name}${sidecarSuffix}`]
    if (code === undefined || folder === undefined || text === undefined || sidecar === undefined) {
      return
    }
    const texts = textsOf(code, role)
    testLog?.(`wishem: test: the code check of ${name} starts`)
    let result: unknown
    try {
      result = await checker.checkCode(
        kind,
        name,
        text,
        sidecar,
        definitions ?? [],
        { folder, texts },
        {
          isWanted: () => !closed,
        },
      )
    } catch (error) {
      result = error
    }
    if (closed || queue.has(key) || !files.has(key)) {
      return
    }
    if (result instanceof CodeCheckError ? result.reason === 'closed' : false) {
      return
    }
    if (result instanceof Error && !(result instanceof CodeCheckError)) {
      log?.(`the code check of ${name} failed: ${result.message}`)
    }
    const componentType = componentTypeOf(sidecar)
    rows.set(
      key,
      codeCheckRows(result, {
        kind,
        name,
        folder,
        names: Object.keys(texts),
        componentType,
        labelOf: (type) => definitions?.find((definition) => definition.id === type)?.label,
      }),
    )
    publish()
  }

  const run = async (): Promise<void> => {
    try {
      while (!closed) {
        const key = queue.values().next().value
        if (key === undefined) {
          break
        }
        queue.delete(key)
        const entry = files.get(key)
        if (entry !== undefined) {
          try {
            await checkOne(entry)
          } catch (error) {
            log?.(`the code check of ${entry.name} failed: ${textOf(error)}`)
          }
        }
      }
      if (!closed && firstPass) {
        firstPass = false
        publish()
      }
    } finally {
      loop = undefined
    }
  }

  const pump = (): void => {
    if (loop === undefined && !closed && queue.size > 0) {
      loop = run()
    }
  }

  const changed = (before: CodePart, after: CodePart, previous: Map<string, Entry>): Set<string> => {
    const add = new Set<string>()
    const all = (kind: CodeKind): void => {
      for (const entry of files.values()) {
        if (entry.kind === kind) {
          add.add(entry.key)
        }
      }
    }
    for (const path of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[path] === after[path]) {
        continue
      }
      for (const { role, kind } of ROLES) {
        if (!path.startsWith(`${role}/`)) {
          continue
        }
        const rest = path.slice(role.length + 1)
        const name = rest.endsWith(SUFFIXES[kind].code) ? rest.slice(0, -SUFFIXES[kind].code.length) : undefined
        const key = name === undefined ? undefined : `${kind}:${name}`
        const same =
          key !== undefined &&
          previous.has(key) &&
          files.has(key) &&
          Object.hasOwn(before, path) &&
          Object.hasOwn(after, path)
        if (same) {
          add.add(key)
        } else {
          all(kind)
        }
      }
    }
    return add
  }

  const reconcile = (): void => {
    if (closed || !started) {
      return
    }
    const now = read()
    const previous = files
    files = now.code === undefined ? new Map<string, Entry>() : checkedFiles(now.code, folders)
    let removed = false
    for (const key of [...rows.keys(), ...queue]) {
      if (!files.has(key)) {
        removed = rows.delete(key) || removed
        queue.delete(key)
      }
    }
    let add = new Set<string>()
    let definitionsText = seen.definitionsText
    if (now.ready && now.code !== undefined) {
      if (!seen.ready) {
        add = new Set(files.keys())
        if (!firstDone) {
          firstDone = true
          firstPass = files.size > 0
        }
      } else {
        if (seen.code !== undefined && seen.code !== now.code) {
          add = changed(seen.code, now.code, previous)
        }
        if (seen.definitions !== now.definitions) {
          definitionsText = JSON.stringify(now.definitions)
          if (definitionsText !== seen.definitionsText) {
            add = new Set(files.keys())
          }
        }
        if (seen.installed !== now.installed && JSON.stringify(seen.installed) !== JSON.stringify(now.installed)) {
          add = new Set(files.keys())
        }
      }
    }
    if (seen.definitions !== now.definitions && definitionsText === seen.definitionsText) {
      definitionsText = JSON.stringify(now.definitions)
    }
    seen = {
      code: now.code,
      definitions: now.definitions,
      definitionsText,
      installed: now.installed,
      ready: now.ready,
    }
    for (const key of add) {
      queue.add(key)
    }
    if (removed || firstPass) {
      publish()
    }
    pump()
  }

  const running = (): Promise<void> | undefined => loop

  const idle = async (): Promise<void> => {
    let next = running()
    while (next !== undefined) {
      await next
      next = running()
    }
    await sets
    if (running() !== undefined) {
      await idle()
    }
  }

  const onEvent = (event: HubEvent): void => {
    if (event.type === 'applied' || event.type === 'started') {
      reconcile()
    }
  }

  return {
    start: () => {
      if (started || closed) {
        return
      }
      started = true
      unsubscribe = port.subscribe(onEvent)
      reconcile()
    },
    idle,
    close: () => {
      closing ??= (async () => {
        closed = true
        unsubscribe?.()
        port.close()
        await checker.close()
        await loop
        await sets
      })()
      return closing
    },
  }
}
