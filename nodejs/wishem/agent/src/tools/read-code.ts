import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CodePart } from '@thrashplay/wishem-core'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { parseStoredWish, wishCodeMark } from '@thrashplay/wishem-scripts'
import { isBuiltInName } from './built-in-types.js'
import { lastCodeChange, parseSidecarObject } from './code-state.js'
import { isCodeName } from './folders.js'
import type { ReadScriptArgs, ReadViewArgs } from './schemas.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Target, Tool, ToolContext, ToolResult } from './types.js'

interface Kind {
  readonly label: 'script' | 'view'
  readonly folder: 'scripts' | 'views'
  readonly codeSuffix: string
  readonly sidecarSuffix: string
}

const SCRIPT: Kind = { label: 'script', folder: 'scripts', codeSuffix: '.ts', sidecarSuffix: '.script.json' }
const VIEW: Kind = { label: 'view', folder: 'views', codeSuffix: '.tsx', sidecarSuffix: '.view.json' }

export const noCodeText = (target: Target): string => `The ${target} keeps no code in the state.`

const read = (context: ToolContext, target: Target, name: string, kind: Kind): ToolResult => {
  if (!isCodeName(name)) {
    return { ok: false, text: `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.` }
  }
  if (target === 'product' && !resolveTarget(context, target).ok) {
    return { ok: false, text: NO_PRODUCT }
  }
  if (context.folders[target]?.[kind.folder] === undefined) {
    return { ok: false, text: `The ${target} has no ${kind.folder} folder.` }
  }
  const partId = context.codeParts[target]
  const part = context.port.read()[partId] as CodePart | undefined
  if (part === undefined) {
    return { ok: false, text: noCodeText(target) }
  }
  const codePath = `${kind.folder}/${name}${kind.codeSuffix}`
  const sidecarPath = `${kind.folder}/${name}${kind.sidecarSuffix}`
  const code = part[codePath] as string | undefined
  const sidecar = part[sidecarPath] as string | undefined
  if (code === undefined || sidecar === undefined) {
    const file = code === undefined ? `${name}${kind.codeSuffix}` : `${name}${kind.sidecarSuffix}`
    return {
      ok: false,
      text: `The ${kind.label} ${name} does not exist: the ${kind.folder} folder has no file ${file}.`,
    }
  }
  const record = context.record()
  const { changedBy, seq } = lastCodeChange(
    record,
    partId,
    kind.label === 'script' ? [codePath] : [codePath, sidecarPath],
  )
  const warnings =
    changedBy === 'person' ?
      [
        `The ${kind.label} ${name} has a hand edit (input ${String(seq)}). Keep each hand edit that the wish does not change.`,
      ]
    : []
  if (
    kind.label === 'script' &&
    changedBy === 'start' &&
    lastCodeChange(record, partId, [sidecarPath]).changedBy !== 'wish'
  ) {
    const object = parseSidecarObject(sidecar)
    const { wishCode } = object
    if (
      typeof wishCode === 'string' &&
      wishCode !== wishCodeMark(parseStoredWish(sidecarPath, object).wish?.text, code)
    ) {
      warnings.push(`The script ${name} has a hand edit. Keep each hand edit that the wish does not change.`)
    }
  }
  return { ok: true, value: { name, code, sidecar, changedBy, warnings } }
}

/**
 * The code of a stage type of Wishem from the package, or no value when the package has no such files.
 */
const readBuiltIn = async (name: string, kind: Kind): Promise<ToolResult | undefined> => {
  const textOf = (suffix: string) => readFile(join(stagesFolder, `${name}${suffix}`), 'utf8').catch(() => undefined)
  const [code, sidecar] = await Promise.all([textOf(kind.codeSuffix), textOf(kind.sidecarSuffix)])
  return code === undefined || sidecar === undefined ?
      undefined
    : { ok: true, value: { name, code, sidecar, changedBy: 'start', warnings: [] } }
}

const readCode = async (context: ToolContext, target: Target, name: string, kind: Kind): Promise<ToolResult> => {
  const builtIn = target === 'workbench' && isBuiltInName(name) ? await readBuiltIn(name, kind) : undefined
  return builtIn ?? read(context, target, name, kind)
}

/**
 * The text of `<name>.ts` and of `<name>.script.json`.
 */
export const readScript: Tool<ReadScriptArgs> = (context, args) => readCode(context, args.target, args.name, SCRIPT)

/**
 * The text of `<name>.tsx` and of `<name>.view.json`.
 */
export const readView: Tool<ReadViewArgs> = (context, args) => readCode(context, args.target, args.name, VIEW)
