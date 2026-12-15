/**
 * The entry of the script process of the workbench. `startScriptHost` forks this file under the permission model.
 * The messages on the IPC channel are in `protocol.ts`.
 */
import { format } from 'node:util'
import { createStore } from '@thrashplay/wishem-core'
import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { SubmitResult } from '@thrashplay/wishem-hub'
import { changedScripts, errorText, taskWarnings } from '@thrashplay/wishem-scripts'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { handleScriptErrors, inLoadedScript, outOfScript } from '@thrashplay/wishem-scripts/script-errors'
import { createRestartLibrary, createScriptLibrary, createUpdateSubsystem } from '@thrashplay/wishem-update'
import type { ReloadResult, ScriptLibrary } from '@thrashplay/wishem-update'
import type { ModelSubsystem } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { versionsOf } from '../library-versions.js'
import { watchProductScripts } from '../watch-product-scripts.js'
import type { WatchPort } from '../watch-product-scripts.js'
import { changedDigests } from './digests.js'
import type { ApplyRequest, HostReply, HostRequest } from './protocol.js'

const send = (message: HostReply): void => {
  if (process.send !== undefined && process.connected) {
    process.send(message, () => undefined)
  }
}

// The console of a script writes `line` messages. The process writes nothing else to its output.
for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) {
  console[name] = (...args: unknown[]) => {
    const text = format(...args)
    outOfScript(() => {
      send({ type: 'line', text })
    })
  }
}

handleScriptErrors((line) => {
  send({ type: 'line', text: line })
})

let update: ModelSubsystem<UpdatePart> | undefined
let byteIndex: string | undefined
let targets: readonly string[] = []
// The `person` of the current request.
let person = false
let watch: { close(): void } | undefined
let startWatch: (() => Promise<void>) | undefined
let loaded: ScriptLibrary | undefined
let scanCount = 0
const scans = new Map<number, (result: ReloadResult | SubmitResult) => void>()

const ask = (scan: Omit<Extract<HostReply, { type: 'scan' }>, 'type' | 'scan'>): Promise<ReloadResult | SubmitResult> =>
  new Promise((resolve) => {
    const id = ++scanCount
    scans.set(id, resolve)
    send({ type: 'scan', scan: id, ...scan })
  })

const refusedReload = (message: string): ReloadResult => ({
  ok: false,
  reason: 'invalid',
  problems: [{ message }],
})

/**
 * The scripts port of the watch: it asks the workbench process to submit each scan.
 * `first` is the loaded set and its version, which is lower than `library.latest` after some restarts.
 */
const makePort = (library: ScriptLibrary, first: { set: ScriptSet; version: number }): WatchPort => {
  let current = first
  return {
    onFault: () => () => undefined,
    onWait: () => () => undefined,
    reload: async (set: ScriptSet) => {
      const changed = changedScripts(current.set, set)
      // The digest also changes with a script that a built-in script keeps out: `changed` is then empty.
      if (set.digest !== current.set.digest) {
        current = { set, version: library.add(set) }
      }
      sendWarnings(set)
      const { version } = current
      return (await ask({ version, digest: current.set.digest, changed })) as ReloadResult
    },
    reloaded: () => Promise.resolve(refusedReload('The script process cannot send a reloaded version.')),
    reloadFailed: async (message) => (await ask({ changed: [], error: message })) as SubmitResult,
    close: () => undefined,
    unchanged: () => ask({ changed: [] }),
  }
}

/**
 * One `line` message for each load problem, and for each script that runs a task at each tick of `time/advance`.
 */
const sendWarnings = (set: ScriptSet): void => {
  for (const text of [...(set.problems ?? []), ...taskWarnings(set.scripts)]) {
    send({ type: 'line', text })
  }
}

const onStart = async (message: Extract<HostRequest, { type: 'start' }>): Promise<void> => {
  try {
    const { builtInScripts } = message
    const set = await loadScriptSet(message.folder, { builtInScripts })
    const earlier = message.earlier === undefined ? undefined : new Map(message.earlier)
    const library = earlier === undefined ? createScriptLibrary(set) : createRestartLibrary(earlier, set)
    // A restart library holds one set, which can be below `latest`.
    let version = library.latest
    while (library.get(version) === undefined) {
      version -= 1
    }
    loaded = library
    byteIndex = message.byteIndex
    targets = message.targets
    update = createUpdateSubsystem({
      store: createStore(byteIndex === undefined ? {} : { byteIndex }),
      library,
      inScript: inLoadedScript,
      targets: targets.map((id) => createStore({ id, byteIndex: `${id}-bytes` })),
      invalidReference: 'refuse',
      ...(message.gated === true ? { isPerson: () => person } : {}),
      ...(byteIndex === undefined ? {} : { byteIndex }),
    })
    if (earlier === undefined) {
      sendWarnings(set)
    }
    send({
      type: 'ready',
      initial: update.initial,
      inputs: update.inputs,
      pid: process.pid,
      version,
      digest: set.digest,
      digests: set.digests,
      changed: changedDigests(message.from === undefined ? undefined : earlier?.get(message.from), set),
    })
    startWatch = async () => {
      // A restart prints the warnings only when the host keeps the process.
      if (earlier !== undefined) {
        sendWarnings(set)
      }
      watch = await watchProductScripts(message.folder, makePort(library, { set, version }), set, {
        onLine: (text) => {
          send({ type: 'watch-line', text })
        },
        reportUnchanged: true,
        ...(builtInScripts === undefined ? {} : { builtInScripts }),
        ...(version === 1 ? {} : { firstVersion: version }),
        ...(message.quietMs === undefined ? {} : { quietMs: message.quietMs }),
        ...(message.warnEvery === undefined ? {} : { warnEvery: message.warnEvery }),
      })
    }
    if (earlier === undefined) {
      await startWatch()
    }
  } catch (error) {
    send({ type: 'start-failed', message: errorText(error) })
    setTimeout(() => process.exit(1), 50)
  }
}

const onApply = (request: ApplyRequest): void => {
  const { id } = request
  if (update === undefined) {
    send({ id, type: 'error', message: 'The script process has not started.' })
    return
  }
  const joined: Record<string, unknown> = {
    store: request.state.store,
    ...('time' in request.state ? { time: request.state.time } : {}),
    ...('tasks' in request.state ? { tasks: request.state.tasks } : {}),
    ...(byteIndex !== undefined && request.state.bytes !== undefined ? { [byteIndex]: request.state.bytes } : {}),
    ...Object.fromEntries(
      targets.flatMap((id) =>
        [id, `${id}-bytes`]
          .filter((part) => part in request.state)
          .map((part) => [part, (request.state as unknown as Record<string, unknown>)[part]] as const),
      ),
    ),
  }
  person = request.person === true
  try {
    const next = update.apply(request.part, request.input, { read: () => joined })
    send(next === request.part ? { id, type: 'same' } : { id, type: 'part', part: next })
  } catch (error) {
    if (error instanceof InputRefusedError) {
      send({ id, type: 'refused', problems: error.problems })
    } else {
      send({ id, type: 'error', message: errorText(error) })
    }
  }
}

const end = (): void => {
  watch?.close()
  process.exit(0)
}

if (process.send === undefined) {
  process.stderr.write('This file runs as a child process with an IPC channel.\n')
  process.exit(1)
}

process.on('message', (message: HostRequest) => {
  switch (message.type) {
    case 'start':
      void onStart(message)
      break
    case 'apply':
      onApply(message)
      break
    case 'versions':
      send({ id: message.id, type: 'versions', versions: loaded === undefined ? [] : versionsOf(loaded) })
      break
    case 'watch':
      void startWatch?.()
      break
    case 'scanned':
      scans.get(message.scan)?.(message.result)
      scans.delete(message.scan)
      break
    case 'close':
      end()
      break
  }
})
process.on('disconnect', end)
