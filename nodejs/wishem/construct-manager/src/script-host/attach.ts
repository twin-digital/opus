import { PACKAGES_ID } from '@thrashplay/wishem-core'
import type { Model, PackagesPart } from '@thrashplay/wishem-core'
import type { Hub, SubmitResult } from '@thrashplay/wishem-hub'
import { attachScripts, attachTaskRunner } from '@thrashplay/wishem-update'
import type { ReloadResult, ScriptsPort, StoreWrite, TaskRunner, UpdatePart } from '@thrashplay/wishem-update'
import { faultLine, waitLine } from '../product-construct.js'
import type { HostScan, HostScanMessage, ScriptHost } from './host.js'

const UPDATE_ID = 'update'
const UPDATE_START = 'update/start'
const SCRIPTS_ID = 'scripts'
const REWIND = 'hub/rewind'
const PACKAGES_REPORT = 'packages/report'

export interface AttachScriptHostOptions {
  /**
   * Gets each line, with the prefix `wishem: `. Default: `console.log`.
   */
  onLine?: (line: string) => void
  /**
   * For tests: called when a scan message arrives, before its input is submitted. `submitted` is the submit.
   */
  onScan?: (scan: HostScan & { submitted?: Promise<unknown> }) => void
  /**
   * For tests: `update/start` waits for this promise.
   */
  holdScriptsStart?: Promise<void>
  /**
   * The digest of the scripts of the code of the state. See `AttachScriptsOptions.codeDigest`. Default: none.
   */
  codeDigest?: () => string | undefined
  /**
   * Called after each restart of the workbench script process.
   */
  onRestart?: () => void
  /**
   * Called when the process has the installed version of each package of the side: after a load with no restart, and
   * after the report of an install that ran at a restart.
   */
  onLoaded?: () => void
}

export interface AttachedScriptHost {
  readonly port: ScriptsPort
  close(): void
}

/**
 * The label of a field of a component, or the ID of the field.
 */
const labelOf = (model: Model | undefined, write: Exclude<StoreWrite, { type: 'add-asset' }>): string => {
  if (model === undefined) {
    return write.payload.field
  }
  const { component, field } = write.payload
  const type = [...model.entities, ...model.assets]
    .flatMap((owner) => owner.components)
    .find((candidate) => candidate.id === component)?.type
  const label = model.definitions
    .find((definition) => definition.id === type)
    ?.fields.find((f) => f.id === field)?.label
  return label ?? field
}

const refused = (message: string): Extract<SubmitResult, { ok: false }> => ({
  ok: false,
  reason: 'invalid',
  problems: [{ message }],
})

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * Attaches `attachScripts(hub, { onFault, onWait })`, connects the scan messages and the failure of the host to it, answers each
 * scan with `scanned`, and prints the lines of the terminal. At a scan, it restarts the script process when the side has
 * a package that the process cannot read, no task runs, and the part `update` holds no fault. With no hold, the port submits `update/start` before this
 * function returns. Resolves after `update/start` is applied. Closes the port when the host goes down.
 */
export const attachScriptHost = async (
  hub: Hub,
  host: ScriptHost,
  options: AttachScriptHostOptions = {},
): Promise<AttachedScriptHost> => {
  const print = (text: string): void => {
    const line = `wishem: ${text}`
    if (options.onLine === undefined) {
      console.log(line)
    } else {
      options.onLine(line)
    }
  }

  let started: () => void = () => undefined
  const startApplied = new Promise<void>((resolve) => {
    started = resolve
  })
  let ready: (port: ScriptsPort) => void = () => undefined
  const portReady = new Promise<ScriptsPort>((resolve) => {
    ready = resolve
  })

  /**
   * The restart that runs now. A scan waits for it.
   */
  let restarting: Promise<unknown> | undefined
  let port: ScriptsPort | undefined
  /**
   * True from the submit of a reload from a version of digests until its result.
   */
  let reloading = false

  /**
   * After a rewind to a version that the script process holds only by digests, submits the reload of its set.
   */
  const reloadFrom = (version: number): void => {
    if (reloading || restarting !== undefined || port === undefined || host.state !== 'running') {
      return
    }
    const next = host.reloadFromDigests(version)
    if (next === undefined) {
      return
    }
    reloading = true
    const done = (): void => {
      reloading = false
    }
    void port.reloaded(next.version, next.digest, next.changed).then(done, done)
  }

  /**
   * True from a restart during an install until the report of that install.
   */
  let restartedInInstall = false

  // The observer attaches first, so it sees the applied `update/start`.
  const observer = hub.attach({ id: 'script-host', kind: 'output' })
  let printed: readonly StoreWrite[] | undefined
  const installStatus = () => (observer.read()[PACKAGES_ID] as PackagesPart | undefined)?.install.status
  const installRuns = (): boolean => installStatus() === 'running' || installStatus() === 'pending'
  const unsubscribeObserver = observer.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const { input } = event
    if (input.type === UPDATE_START && input.source === SCRIPTS_ID) {
      started()
    }
    const state = observer.read()
    const part = state[UPDATE_ID] as UpdatePart | undefined
    if (part === undefined) {
      return
    }
    reloadFrom(part.version)
    // Other inputs, such as a rewind, can show the status of an earlier install.
    if (input.type === PACKAGES_REPORT && restartedInInstall && !installRuns()) {
      restartedInInstall = false
      if (installStatus() === 'installed' && host.missingPackages().length === 0) {
        options.onLoaded?.()
      }
    }
    if (input.type === REWIND || part.writes === printed) {
      printed = part.writes
      return
    }
    printed = part.writes
    for (const write of part.writes) {
      const place = write.store === undefined ? '' : ` in the ${write.store}`
      const cause = `(input ${String(input.seq)}, ${input.type})`
      if (write.type === 'add-asset') {
        print(`the script ${write.script} added the asset ${write.payload.asset.id}${place} ${cause}`)
        continue
      }
      const verb = write.type === 'set-field' ? 'set' : 'cleared'
      const label = labelOf(state[write.store ?? 'store'] as Model | undefined, write)
      print(`the script ${write.script} ${verb} ${label} of ${write.payload.component}${place} ${cause}`)
    }
  })

  let closed = false
  const isClosed = (): boolean => closed

  const updatePart = (): UpdatePart => observer.read()[UPDATE_ID] as UpdatePart

  /**
   * Submits the input of a scan. A scan of a save with no change has no input.
   */
  const submitScan = (port: ScriptsPort, scan: HostScan): Promise<ReloadResult | SubmitResult> => {
    if (scan.error !== undefined) {
      return port.reloadFailed(scan.error)
    }
    if (scan.version === undefined) {
      return Promise.resolve({ ok: true, version: updatePart().version, changed: [] })
    }
    if (scan.digest === undefined) {
      return Promise.resolve(refused('The scan has no digest.'))
    }
    return port.reloaded(scan.version, scan.digest, scan.changed)
  }

  /**
   * True when the script process can restart now.
   */
  const canRestart = (): boolean => host.state === 'running' && host.tasks.running === 0 && updatePart().fault === null

  const printFailedRestart = (message: string): void => {
    print(`the workbench scripts did not start again: ${message.replace(/\.$/, '')}. The earlier process runs.`)
  }

  /**
   * Restarts the script process and submits its reload. After a failure, submits the scan of the earlier process.
   */
  const restartFor = async (
    port: ScriptsPort,
    scan: HostScan,
    names: readonly string[],
  ): Promise<ReloadResult | SubmitResult> => {
    const earlier = host.pid
    let result: ReloadResult
    let version: number
    let changed: readonly string[]
    try {
      const next = await host.restart(updatePart().version)
      ;({ version, changed } = next)
      if (isClosed()) {
        next.abort()
        return refused('The script host is closed.')
      }
      try {
        result = await port.reloaded(version, next.digest, changed, () => host.pid !== earlier)
      } finally {
        next.commit()
      }
    } catch (error) {
      // A closed workbench, or a failed process, has its own line.
      if (isClosed() || host.state !== 'running') {
        return refused(messageOf(error))
      }
      printFailedRestart(messageOf(error))
      return submitScan(port, scan)
    }
    if (host.pid !== earlier) {
      print(`the workbench scripts started again in the process ${String(host.pid)} to load ${names.join(', ')}.`)
      const list = changed.length === 0 ? '' : `: ${changed.join(', ')}`
      print(`the scripts are loaded again (version ${String(version)})${list}`)
      restartedInInstall = installRuns()
      options.onRestart?.()
      return result
    }
    if (!result.ok) {
      printFailedRestart(result.problems.map((problem) => problem.message).join('; ') || result.reason)
      return submitScan(port, scan)
    }
    // The port sends no reload of undone code. The scan of the earlier process takes its place.
    return scan.version === undefined ?
        { ok: true, version: updatePart().version, changed: [] }
      : submitScan(port, scan)
  }

  const handleScan = async (port: ScriptsPort, scan: HostScanMessage): Promise<ReloadResult | SubmitResult> => {
    while (restarting !== undefined) {
      await restarting.catch(() => undefined)
    }
    // A restart retired the process of this scan.
    if (!host.isCurrentScan(scan.scan)) {
      return { ok: true, version: updatePart().version, changed: [] }
    }
    if (!canRestart()) {
      return submitScan(port, scan)
    }
    const names = host.missingPackages()
    if (names.length === 0) {
      const result = await submitScan(port, scan)
      if (result.ok) {
        options.onLoaded?.()
      }
      return result
    }
    const restart = restartFor(port, scan, names)
    restarting = restart
    try {
      return await restart
    } finally {
      restarting = undefined
    }
  }

  const unsubscribeScans = host.onScan((scan) => {
    const submitted = portReady.then((port) => handleScan(port, scan))
    options.onScan?.({ ...scan, submitted })
    void submitted
      .catch((error: unknown) => refused(messageOf(error)))
      .then((result) => {
        // The host drops the answer to a scan of an earlier process.
        host.scanned(scan.scan, result)
      })
  })
  const unsubscribeRefused = host.onRefused((input, problems) => {
    for (const problem of problems) {
      if (problem.path?.[0] === 'through') {
        print(`${problem.message} The input ${input.type} is refused.`)
      }
    }
  })
  const unsubscribeWatch = host.onWatchLine((line) => {
    print(line)
  })

  let runner: TaskRunner | undefined
  const unsubscribeDown = host.onDown((message) => {
    print(`the workbench scripts stopped: ${message.replace(/\.$/, '')}. Restart the workbench to run scripts again.`)
    port?.close()
    started()
  })

  const release = (): void => {
    closed = true
    unsubscribeObserver()
    unsubscribeScans()
    unsubscribeRefused()
    unsubscribeWatch()
    unsubscribeDown()
    runner?.close()
    observer.close()
  }

  try {
    if (options.holdScriptsStart !== undefined) {
      await options.holdScriptsStart
    }
    runner = attachTaskRunner(hub, { execute: host.tasks.execute, onLine: print })
    port = attachScripts(hub, {
      ...(options.codeDigest === undefined ? {} : { codeDigest: options.codeDigest }),
      onFault: (fault) => {
        print(faultLine(fault))
        if (fault.script === UPDATE_ID) {
          started()
        }
      },
      onWait: (item) => {
        print(waitLine(item))
      },
    })
  } catch (error) {
    release()
    throw error
  }
  const attached = port
  ready(attached)
  await startApplied
  return {
    port: attached,
    close: () => {
      release()
      attached.close()
    },
  }
}
