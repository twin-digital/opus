import type { CodePart } from '@thrashplay/wishem-core'
import { lastCodeChange } from './code-state.js'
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
  const { changedBy, seq } = lastCodeChange(context.record(), partId, [codePath, sidecarPath])
  const warnings =
    changedBy === 'person' ?
      [
        `The ${kind.label} ${name} has a hand edit (input ${String(seq)}). Keep each hand edit that the wish does not change.`,
      ]
    : []
  return { ok: true, value: { name, code, sidecar, changedBy, warnings } }
}

/** The text of `<name>.ts` and of `<name>.script.json`. */
export const readScript: Tool<ReadScriptArgs> = (context, args) =>
  Promise.resolve(read(context, args.target, args.name, SCRIPT))

/** The text of `<name>.tsx` and of `<name>.view.json`. */
export const readView: Tool<ReadViewArgs> = (context, args) =>
  Promise.resolve(read(context, args.target, args.name, VIEW))
