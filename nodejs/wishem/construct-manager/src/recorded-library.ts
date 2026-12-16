import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCode, setFilesType } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import type { HubRecord, RewindPayload } from '@thrashplay/wishem-hub'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { codeDigests, loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { UPDATE_ID, UPDATE_RELOAD, createVersionLibrary } from '@thrashplay/wishem-update'
import type { ScriptLibrary } from '@thrashplay/wishem-update'

const REWIND = 'hub/rewind'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const keyOf = (part: CodePart): string =>
  JSON.stringify(
    Object.entries(part).sort(([left], [right]) =>
      left < right ? -1
      : left > right ? 1
      : 0,
    ),
  )

/**
 * Walks a record of the workbench and gives each different code part of `part`, in the order of the
 * sequence numbers. It covers the part of the start, each `set-files` of the part, and the target of each rewind.
 * A record whose start has no such part gives no part.
 */
export const codeVersions = (record: HubRecord, part: string): readonly CodePart[] => {
  const first = record.start.state[part] as CodePart | undefined
  if (first === undefined) {
    return []
  }
  const subsystem = createCode({ id: part })
  const type = setFilesType(part)
  const bySeq = new Map<number, CodePart>([[record.start.seq, first]])
  let current = first
  for (const input of record.inputs) {
    if (input.type === type) {
      current = subsystem.apply(current, input, { read: () => record.start.state })
    } else if (input.type === REWIND) {
      const target = bySeq.get((input.payload as RewindPayload).seq)
      if (target !== undefined) {
        current = target
      }
    }
    bySeq.set(input.seq, current)
  }
  const seen = new Set<string>()
  const parts: CodePart[] = []
  for (const code of bySeq.values()) {
    const key = keyOf(code)
    if (!seen.has(key)) {
      seen.add(key)
      parts.push(code)
    }
  }
  return parts
}

export interface RecordedLibraryOptions {
  /**
   * The record to replay.
   */
  readonly record: HubRecord
  /**
   * The record of the workbench that holds the code. Default: `record`.
   */
  readonly code?: HubRecord
  /**
   * For example `product-code`.
   */
  readonly part: string
  /**
   * The built-in scripts folder of the process that made the record. Default: none.
   */
  readonly builtInScripts?: string | undefined
}

/**
 * The version and the digest of each version that the record needs, by version.
 */
const wantedVersions = (record: HubRecord): Map<number, string> => {
  const wanted = new Map<number, string>()
  const add = (value: unknown) => {
    if (isObject(value) && typeof value.version === 'number' && typeof value.digest === 'string') {
      if (!wanted.has(value.version)) {
        wanted.set(value.version, value.digest)
      }
    }
  }
  add(record.start.state[UPDATE_ID])
  for (const input of record.inputs) {
    if (input.type === UPDATE_RELOAD) {
      add(input.payload)
    }
  }
  return wanted
}

/**
 * Loads the scripts of a code part from a new temporary folder. Gives `undefined` when the load fails or the digest differs.
 */
const loadPart = async (
  code: CodePart,
  digest: string,
  builtInScripts: string | undefined,
): Promise<ScriptSet | undefined> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-recorded-'))
  try {
    await mkdir(folder, { recursive: true })
    for (const [path, text] of Object.entries(code)) {
      if (path.startsWith('scripts/')) {
        await writeFile(join(folder, path.slice('scripts/'.length)), text)
      }
    }
    const set = await loadScriptSet(folder, { builtInScripts })
    return set.digest === digest ? set : undefined
  } catch {
    return undefined
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

/**
 * Makes the library of scripts for the replay of a record in a process that has no scripts folder.
 * For each version of the record, it loads the first code of the part with that digest.
 * A version that has no code, or whose code does not load, has no set: the replay gives the error
 * of a version that is not loaded.
 *
 * This function runs the code of the designer in the process that calls it. Never call it in the workbench process.
 */
export const recordedLibrary = async (options: RecordedLibraryOptions): Promise<ScriptLibrary> => {
  const parts = codeVersions(options.code ?? options.record, options.part).map((code) => ({
    code,
    digest: codeDigests(code).digest,
  }))
  const sets = new Map<number, ScriptSet>()
  for (const [version, digest] of wantedVersions(options.record)) {
    const found = parts.find((part) => part.digest === digest)
    if (found !== undefined) {
      const set = await loadPart(found.code, digest, options.builtInScripts)
      if (set !== undefined) {
        sets.set(version, set)
      }
    }
  }
  return createVersionLibrary(sets)
}
