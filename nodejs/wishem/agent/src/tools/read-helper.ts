import { isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { lastCodeChange } from './code-state.js'
import { helperFiles, isHelperFile } from './helper-files.js'
import { noCodeText } from './read-code.js'
import type { ReadHelperArgs } from './schemas.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Tool, ToolResult } from './types.js'

const CODE_FILE = {
  scripts: { suffix: '.ts', label: 'script', tool: 'readScript' },
  views: { suffix: '.tsx', label: 'view', tool: 'readView' },
}

/**
 * The text of a helper file of a scripts folder or a views folder.
 */
export const readHelper: Tool<ReadHelperArgs> = (context, { target, folder, file }) => {
  const read = (): ToolResult => {
    if (!isCodeFileName(folder, file)) {
      return {
        ok: false,
        text: `The file name "${file}" is not correct. A helper file name has no path, for example rules.ts.`,
      }
    }
    if (target === 'product' && !resolveTarget(context, target).ok) {
      return { ok: false, text: NO_PRODUCT }
    }
    if (context.folders[target]?.[folder] === undefined) {
      return { ok: false, text: `The ${target} has no ${folder} folder.` }
    }
    const partId = context.codeParts[target]
    const part = context.port.read()[partId] as CodePart | undefined
    if (part === undefined) {
      return { ok: false, text: noCodeText(target) }
    }
    const path = `${folder}/${file}`
    const { suffix, label, tool } = CODE_FILE[folder]
    const name = file.slice(0, -suffix.length)
    const sidecar = `${folder}/${name}.${label}.json`
    if (file.endsWith(suffix) && Object.hasOwn(part, sidecar)) {
      return { ok: false, text: `The file ${file} is the code file of the ${label} ${name}. Use ${tool}.` }
    }
    if (!isHelperFile(part, folder, file) || !Object.hasOwn(part, path)) {
      const list = helperFiles(part, folder)
      return {
        ok: false,
        text:
          list.length === 0 ?
            `The ${folder} folder of the ${target} has no helper file.`
          : `The ${folder} folder of the ${target} has no helper file ${file}. The helper files are: ${list.join(', ')}.`,
      }
    }
    const { changedBy, seq } = lastCodeChange(context.record(), partId, [path])
    return {
      ok: true,
      value: {
        file,
        code: part[path],
        changedBy,
        warnings:
          changedBy === 'person' ?
            [
              `The helper file ${file} has a hand edit (input ${String(seq)}). Keep each hand edit that the wish does not change.`,
            ]
          : [],
      },
    }
  }
  return Promise.resolve(read())
}
