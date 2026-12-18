import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { posix } from 'node:path'
import {
  checkProductScripts,
  type CheckProductScriptsOptions,
  type ProductScriptsCheck,
} from '@thrashplay/wishem-construct-manager/node'
import type { Id, ProblemList, ProblemThing, ProductProblem } from '@thrashplay/wishem-core'
import { watchScripts, type PackageLink, type ScriptsWatch } from '@thrashplay/wishem-scripts/node'
import { shortId } from '../src/components/entity-name.ts'

/**
 * The key of the problem list for the faults of the load of the product scripts.
 */
export const SCRIPTS_PROBLEMS_KEY = 'scripts'

const SIDECAR_SUFFIX = '.script.json'
const CODE_SUFFIX = '.ts'
const STOPPED = 'The check was stopped.'
const END = `[^\\s'"),;]`
const QUERY = /\?load=[^\s'"),;:]*/g
const FILE_URL = new RegExp(`file://${END}+`, 'g')
const ABSOLUTE_PATH = new RegExp(`(^|[\\s'"(])((?:[A-Za-z]:[\\\\/]|/)${END}+?)(?=:?(?:[\\s'"),;]|$))`, 'g')

const fileUrlPath = (url: string): string => {
  let path = url.slice('file://'.length)
  try {
    path = decodeURIComponent(path)
  } catch {
    // Keep the text as it is.
  }
  return /^\/[A-Za-z]:/.test(path) ? path.slice(1) : path
}

const slashed = (path: string): string => path.replace(/\\/g, '/')

const realFolder = (folder: string): string => {
  try {
    return realpathSync(folder)
  } catch {
    return folder
  }
}

/**
 * Changes the absolute paths of a text to paths relative to `folder`, and removes the `?load=` queries.
 * A path in the parent folder gets `../`. Each other absolute path gives its last name.
 */
export const relativeText = (text: string, folder: string): string => {
  const folders = [...new Set([slashed(folder), slashed(realFolder(folder))].map((item) => item.replace(/\/+$/, '')))]
  const relative = (raw: string): string => {
    const path = posix.normalize(slashed(raw))
    for (const base of folders) {
      if (path === base) {
        return '.'
      }
      if (path.startsWith(`${base}/`)) {
        return path.slice(base.length + 1)
      }
    }
    for (const base of folders) {
      const parent = posix.dirname(base)
      if (path === parent) {
        return '..'
      }
      if (parent !== '/' && parent !== '.' && path.startsWith(`${parent}/`)) {
        return `../${path.slice(parent.length + 1)}`
      }
    }
    return path.slice(path.lastIndexOf('/') + 1) || path
  }
  return text
    .replace(QUERY, '')
    .replace(FILE_URL, fileUrlPath)
    .replace(ABSOLUTE_PATH, (_all, before: string, path: string) => `${before}${relative(path)}`)
}

export interface ScriptProblemsContext {
  folder: string
  /**
   * The names of the files of the folder at the check.
   */
  names: readonly string[]
  componentTypeOf: (script: string) => Id | undefined
  labelOf: (componentType: Id) => string | undefined
}

const scriptOfFile = (file: string, names: readonly string[]): string | undefined => {
  const script =
    file.endsWith(SIDECAR_SUFFIX) ? file.slice(0, -SIDECAR_SUFFIX.length)
    : file.endsWith(CODE_SUFFIX) ? file.slice(0, -CODE_SUFFIX.length)
    : undefined
  return script !== undefined && script !== '' && names.includes(`${script}${SIDECAR_SUFFIX}`) ? script : undefined
}

const isFileName = (name: string, names: readonly string[]): boolean =>
  name !== '' && !/[\\/\s:]/.test(name) && names.includes(name)

/**
 * The thing of a script: its name, its component type, and the label `Script <name> · <label of the type>`. A type with
 * no label gives its first 10 characters.
 */
export const scriptThing = (
  script: string,
  componentType: Id | undefined,
  labelOf: (componentType: Id) => string | undefined,
): Extract<ProblemThing, { kind: 'script' }> => {
  const label = componentType === undefined ? undefined : (labelOf(componentType) ?? shortId(componentType))
  return {
    kind: 'script',
    script,
    ...(componentType === undefined ? {} : { componentType }),
    label: label === undefined ? `Script ${script}` : `Script ${script} · ${label}`,
  }
}

/**
 * The rows of the problem list for the result of one check. A check that passes gives no row.
 */
export const scriptProblemRows = (check: ProductScriptsCheck, context: ScriptProblemsContext): ProductProblem[] => {
  if (check.ok) {
    return []
  }
  const separator = check.message.indexOf(': ')
  const name = separator < 0 ? '' : check.message.slice(0, separator)
  if (!isFileName(name, context.names)) {
    return [{ severity: 'error', message: relativeText(check.message, context.folder), source: 'script' }]
  }
  const row: ProductProblem = {
    severity: 'error',
    message: relativeText(check.message.slice(separator + 2), context.folder),
    source: 'script',
    file: name,
  }
  const script = scriptOfFile(name, context.names)
  if (script !== undefined) {
    row.thing = scriptThing(script, context.componentTypeOf(script), context.labelOf)
  }
  return [row]
}

export interface ScriptProblemsOptions {
  folder: string
  links?: readonly PackageLink[]
  /**
   * Gets each line of a check child, with no prefix.
   */
  onLine?: (line: string) => void
  /**
   * Gets the message of a watch that fails.
   */
  onWatchError?: (message: string) => void
  /**
   * Default `checkProductScripts`.
   */
  check?: (folder: string, options: CheckProductScriptsOptions) => Promise<ProductScriptsCheck>
  /**
   * The quiet time of the watch. Default 50.
   */
  quietMs?: number
}

export interface ScriptProblems {
  /**
   * The result of the first check, which starts at the call.
   */
  readonly first: Promise<ProductScriptsCheck>
  /**
   * Sets the rows of the last result that ended, and of each later result, under `scripts`.
   */
  attach(list: ProblemList, labelOf: (componentType: Id) => string | undefined): void
  /**
   * Ends the watch and the check that runs. No `set` after it.
   */
  close(): Promise<void>
}

interface Outcome {
  check: ProductScriptsCheck
  names: readonly string[]
  componentTypes: ReadonlyMap<string, Id>
}

const readNames = (folder: string): string[] => {
  try {
    return readdirSync(folder)
  } catch {
    return []
  }
}

const readComponentTypes = (folder: string, names: readonly string[]): Map<string, Id> => {
  const types = new Map<string, Id>()
  for (const name of names.filter((item) => item.endsWith(SIDECAR_SUFFIX))) {
    try {
      const value = (JSON.parse(readFileSync(`${folder}/${name}`, 'utf8')) as { componentType?: unknown }).componentType
      if (typeof value === 'string') {
        types.set(name.slice(0, -SIDECAR_SUFFIX.length), value)
      }
    } catch {
      // A sidecar that cannot be read gives no component type.
    }
  }
  return types
}

/**
 * Checks the product scripts in a child process at the call and after each burst of changes of a code file, one check
 * at a time. A change during a check starts one more check after it.
 */
export const startScriptProblems = (options: ScriptProblemsOptions): ScriptProblems => {
  const { folder, links, onLine, onWatchError, quietMs } = options
  const check = options.check ?? checkProductScripts
  const controller = new AbortController()
  const state = { closed: false, again: false }
  const isClosed = (): boolean => state.closed
  const isAgain = (): boolean => state.again
  let loop: Promise<void> | undefined
  let outcome: Outcome | undefined
  let attached: { list: ProblemList; labelOf: (componentType: Id) => string | undefined } | undefined
  let resolveFirst: (check: ProductScriptsCheck) => void = () => undefined
  const first = new Promise<ProductScriptsCheck>((resolve) => {
    resolveFirst = resolve
  })

  const publish = (): void => {
    if (state.closed || attached === undefined || outcome === undefined) {
      return
    }
    const { list, labelOf } = attached
    const { names, componentTypes } = outcome
    const rows = scriptProblemRows(outcome.check, {
      folder,
      names,
      componentTypeOf: (script) => componentTypes.get(script),
      labelOf,
    })
    list.set(SCRIPTS_PROBLEMS_KEY, rows).catch(() => undefined)
  }

  const run = async (): Promise<void> => {
    do {
      state.again = false
      let result: ProductScriptsCheck
      try {
        result = await check(folder, {
          ...(links === undefined ? {} : { links }),
          ...(onLine === undefined ? {} : { onLine }),
          signal: controller.signal,
        })
      } catch (error) {
        result = { ok: false, reason: 'load', message: error instanceof Error ? error.message : String(error) }
      }
      if (isClosed()) {
        resolveFirst(result)
        return
      }
      const names = readNames(folder)
      outcome = { check: result, names, componentTypes: readComponentTypes(folder, names) }
      resolveFirst(result)
      publish()
    } while (isAgain() && !isClosed())
  }

  const start = (): void => {
    if (state.closed) {
      return
    }
    if (loop !== undefined) {
      state.again = true
      return
    }
    loop = run().finally(() => {
      loop = undefined
    })
  }

  const watch: ScriptsWatch = watchScripts(folder, {
    onChange: start,
    onError: (error) => {
      onWatchError?.(error instanceof Error ? error.message : String(error))
    },
    ...(quietMs === undefined ? {} : { quietMs }),
  })
  start()

  return {
    first,
    attach: (list, labelOf) => {
      attached = { list, labelOf }
      publish()
    },
    close: async () => {
      state.closed = true
      watch.close()
      controller.abort()
      resolveFirst({ ok: false, reason: 'load', message: STOPPED })
      await loop
    },
  }
}
