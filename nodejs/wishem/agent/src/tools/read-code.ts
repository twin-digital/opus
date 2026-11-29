import { FolderError, isCodeName, readCodeFile } from './folders.js'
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

const read = async (context: ToolContext, target: Target, name: string, kind: Kind): Promise<ToolResult> => {
  if (!isCodeName(name)) {
    return { ok: false, text: `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.` }
  }
  const folder = context.folders[target]?.[kind.folder]
  if (folder === undefined) {
    if (target === 'workbench') {
      return { ok: false, text: `The workbench has no ${kind.folder} folder.` }
    }
    const resolved = resolveTarget(context, target)
    return { ok: false, text: resolved.ok ? `The product has no ${kind.folder} folder.` : NO_PRODUCT }
  }
  try {
    const code = await readCodeFile(folder, `${name}${kind.codeSuffix}`)
    const sidecar = await readCodeFile(folder, `${name}${kind.sidecarSuffix}`)
    if (code === undefined || sidecar === undefined) {
      const file = code === undefined ? `${name}${kind.codeSuffix}` : `${name}${kind.sidecarSuffix}`
      return {
        ok: false,
        text: `The ${kind.label} ${name} does not exist: the ${kind.folder} folder has no file ${file}.`,
      }
    }
    return { ok: true, value: { name, code, sidecar } }
  } catch (error) {
    if (error instanceof FolderError) {
      return { ok: false, text: error.message }
    }
    throw error
  }
}

/** The text of `<name>.ts` and of `<name>.script.json`. */
export const readScript: Tool<ReadScriptArgs> = (context, args) => read(context, args.target, args.name, SCRIPT)

/** The text of `<name>.tsx` and of `<name>.view.json`. */
export const readView: Tool<ReadViewArgs> = (context, args) => read(context, args.target, args.name, VIEW)
