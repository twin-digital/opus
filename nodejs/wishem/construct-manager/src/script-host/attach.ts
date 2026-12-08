import type { Model } from '@thrashplay/wishem-core'
import type { Hub, SubmitResult } from '@thrashplay/wishem-hub'
import { attachScripts, attachTaskRunner } from '@thrashplay/wishem-update'
import type { ReloadResult, ScriptsPort, StoreWrite, TaskRunner, UpdatePart } from '@thrashplay/wishem-update'
import { faultLine, waitLine } from '../product-construct.js'
import type { HostScan, ScriptHost } from './host.js'

const UPDATE_ID = 'update'
const UPDATE_START = 'update/start'
const SCRIPTS_ID = 'scripts'
const REWIND = 'hub/rewind'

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

/**
 * Attaches `attachScripts(hub, { onFault, onWait })`, connects the scan messages and the failure of the host to it, answers each
 * scan with `scanned`, and prints the lines of the terminal. With no hold, the port submits `update/start` before this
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

  // The observer attaches first, so it sees the applied `update/start`.
  const observer = hub.attach({ id: 'script-host', kind: 'output' })
  let printed: readonly StoreWrite[] | undefined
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

  const unsubscribeScans = host.onScan((scan) => {
    const submitted: Promise<ReloadResult | SubmitResult> = portReady.then(
      (port): ReloadResult | SubmitResult | Promise<ReloadResult | SubmitResult> => {
        if (scan.error !== undefined) {
          return port.reloadFailed(scan.error)
        }
        if (scan.version === undefined || scan.digest === undefined) {
          return refused('The scan has no version.')
        }
        return port.reloaded(scan.version, scan.digest, scan.changed)
      },
    )
    options.onScan?.({ ...scan, submitted })
    void submitted
      .catch((error: unknown) => refused(error instanceof Error ? error.message : String(error)))
      .then((result) => {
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

  let port: ScriptsPort | undefined
  let runner: TaskRunner | undefined
  const unsubscribeDown = host.onDown((message) => {
    print(`the workbench scripts stopped: ${message.replace(/\.$/, '')}. Restart the workbench to run scripts again.`)
    port?.close()
    started()
  })

  const release = (): void => {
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
