import { changedScripts, errorText } from '@thrashplay/wishem-scripts'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { loadScriptSet, readScriptDigests, watchScripts } from '@thrashplay/wishem-scripts/node'
import type { ScriptsWatch } from '@thrashplay/wishem-scripts/node'
import type { ScriptsPort } from '@thrashplay/wishem-update'

const DEFAULT_WARN_EVERY = 500

export interface ScriptsScan {
  /**
   * The new version, when the scan sent `update/reload`.
   */
  version?: number
  changed: readonly string[]
  /**
   * The message, when the scan sent `update/reload-failed`.
   */
  error?: string
  /**
   * The submit of the input of the scan. Not set when the scan sent no input.
   */
  submitted?: Promise<unknown>
  /**
   * The digest of the scripts that the scan read. Not set when the scan could not read it.
   */
  digest?: string
}

export interface WatchProductScriptsOptions {
  /**
   * Gets each line of a reload. Default: `console.log` and `console.error`.
   */
  onLine?: (line: string) => void
  /**
   * For tests: called when the compare of a scan ends, before the submit of the scan is applied
   * (the start of the watch makes the first scan). The known event of the watch.
   */
  onScan?: (scan: ScriptsScan) => void
  /**
   * The quiet time of the watch in milliseconds. Default: 50.
   */
  quietMs?: number
  /**
   * Default: 500. The number of imports after which the watch prints the line about the memory.
   */
  warnEvery?: number
  /**
   * The version of `current`. Default: 1.
   */
  firstVersion?: number
  /**
   * The built-in scripts folder of `current`. Each load holds it. The watch does not watch it.
   */
  builtInScripts?: string | undefined
  /**
   * Sends a scan also when a save gives the digest of the last good load: it calls `unchanged` of the port.
   */
  reportUnchanged?: boolean
}

/**
 * The port of a watch. With `reportUnchanged`, `unchanged` gets each save with no change of the digest.
 */
export type WatchPort = ScriptsPort & { unchanged?: () => Promise<unknown> }

/**
 * Starts the first scan, and sends each reload through `port`. The caller starts it right after `attachScripts`.
 * `current` is the set that the process loaded at its start. `close()` ends the watch.
 */
export const watchProductScripts = (
  folder: string,
  port: WatchPort,
  current: ScriptSet,
  options: WatchProductScriptsOptions = {},
): Promise<ScriptsWatch> => {
  const warnEvery = options.warnEvery ?? DEFAULT_WARN_EVERY
  const { builtInScripts } = options
  const log = (line: string) => {
    if (options.onLine === undefined) {
      console.log(line)
    } else {
      options.onLine(line)
    }
  }
  const logError = (line: string) => {
    if (options.onLine === undefined) {
      console.error(line)
    } else {
      options.onLine(line)
    }
  }

  /**
   * The set of the last load that succeeded: the digest of the next compare.
   */
  let loaded = current
  /**
   * The set of the last version that the library holds.
   */
  let versioned = current
  let version = options.firstVersion ?? 1
  /**
   * The load of the start counts as one import.
   */
  let imports = 1
  let failed = false
  let running = false
  let requests = 0
  const flags = { closed: false }

  const done = async (submitted: Promise<unknown>): Promise<void> => {
    try {
      await submitted
    } catch {
      // The port or the hub ended. The next scan reports it.
    }
  }

  const fail = async (message: string, digest?: string): Promise<void> => {
    failed = true
    const submitted = port.reloadFailed(message)
    options.onScan?.({ changed: [], error: message, submitted, digest })
    logError(`the scripts cannot be loaded again: ${message}`)
    await done(submitted)
  }

  const scan = async (saved: boolean): Promise<void> => {
    let set: ScriptSet
    let digest: string | undefined
    try {
      digest = (await readScriptDigests(folder, { builtInScripts })).digest
      if (digest === loaded.digest && !failed) {
        options.onScan?.({ changed: [], digest })
        if (saved && options.reportUnchanged === true && port.unchanged !== undefined) {
          await done(port.unchanged())
        }
        return
      }
      imports += 1
      if (imports % warnEvery === 0) {
        log(`the scripts are loaded ${String(imports)} times; each load stays in memory; press Stop and Run to free it`)
      }
      set = await loadScriptSet(folder, { builtInScripts })
    } catch (error) {
      await fail(errorText(error), digest)
      return
    }
    const changed = changedScripts(versioned, set)
    const differs = set.digest !== versioned.digest
    const next = differs ? version + 1 : version
    const submitted = port.reload(set)
    options.onScan?.({ version: next, changed, submitted, digest })
    const result = await submitted.then(
      (value) => value,
      (error: unknown) => ({ ok: false as const, message: errorText(error) }),
    )
    if (!result.ok) {
      failed = true
      logError(`the scripts cannot be loaded again: ${'message' in result ? result.message : result.reason}`)
      return
    }
    failed = false
    loaded = set
    version = result.version
    if (differs) {
      versioned = set
    }
    log(
      `the scripts are loaded again (version ${String(version)})${changed.length === 0 ? '' : `: ${changed.join(', ')}`}`,
    )
  }

  /**
   * One scan at a time. A change during a scan sets the dirty flag (a request count), and one more scan follows.
   */
  const run = async (saved = true): Promise<void> => {
    if (running) {
      requests += 1
      return
    }
    running = true
    let seen: number
    try {
      do {
        seen = requests
        await scan(saved)
        saved = true
      } while (requests !== seen && !flags.closed)
    } finally {
      running = false
    }
  }

  const watch = watchScripts(folder, {
    quietMs: options.quietMs ?? 50,
    onChange: () => {
      if (!flags.closed) {
        void run()
      }
    },
    onError: (error) => {
      if (flags.closed) {
        return
      }
      const message = `The watch of the folder ${folder} failed: ${errorText(error)}`
      const submitted = port.reloadFailed(message)
      options.onScan?.({ changed: [], error: message, submitted })
      logError(`the scripts cannot be watched: ${message}`)
      void done(submitted)
    },
  })
  void run(false)
  return Promise.resolve({
    close: () => {
      flags.closed = true
      watch.close()
    },
  })
}
