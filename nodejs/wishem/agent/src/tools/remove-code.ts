import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import type { CodeKind } from '../check/problems.js'
import { submit } from './change.js'
import { codeImportersOf } from './code-importers.js'
import { codeTexts } from './code-state.js'
import { codeEntryExists, isCodeName } from './folders.js'
import type { RemoveCodeArgs } from './schemas.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Tool, ToolContext, ToolResult } from './types.js'

interface Kind {
  readonly kind: CodeKind
  readonly role: Exclude<CodeRole, 'tests'>
  readonly codeSuffix: string
  readonly sidecarSuffix: string
}

const SCRIPT: Kind = { kind: 'script', role: 'scripts', codeSuffix: '.ts', sidecarSuffix: '.script.json' }
const VIEW: Kind = { kind: 'view', role: 'views', codeSuffix: '.tsx', sidecarSuffix: '.view.json' }

const NAME_SUFFIXES = ['.script.json', '.view.json', '.tsx', '.ts']

const refusal = (text: string): ToolResult => ({ ok: false, text })

const nameOf = (file: string): string => {
  const suffix = NAME_SUFFIXES.find((entry) => file.endsWith(entry))
  return suffix === undefined ? file : file.slice(0, -suffix.length)
}

const remove = async (context: ToolContext, tool: string, args: RemoveCodeArgs, kind: Kind): Promise<ToolResult> => {
  const { target, name } = args
  const { role } = kind
  if (!isCodeName(name)) {
    return refusal(`The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`)
  }
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return refusal(target === 'product' ? NO_PRODUCT : resolved.text)
  }
  const folder = resolved.folders?.[role]
  if (folder === undefined) {
    return refusal(`The ${target} has no ${role} folder.`)
  }
  if (resolved.folders?.readOnly?.includes(role) === true) {
    const reason = target === 'workbench' && role === 'views' ? ' (the views of the installed workbench)' : ''
    return refusal(
      `The ${role} folder of the ${target} is only read${reason}, so the ${kind.kind} ${name} was not removed.`,
    )
  }
  const partId = context.codeParts[target]
  const first = context.port.read()[partId] as CodePart | undefined
  if (first === undefined) {
    return refusal(`The ${target} has no code part, so the ${kind.kind} ${name} was not removed.`)
  }

  const codeFile = `${name}${kind.codeSuffix}`
  const sidecarFile = `${name}${kind.sidecarSuffix}`
  const codePath = `${role}/${codeFile}`
  const sidecarPath = `${role}/${sidecarFile}`
  const texts = codeTexts(first, role)

  for (const file of [codeFile, sidecarFile]) {
    const other = Object.keys(texts).find((entry) => entry !== file && entry.toLowerCase() === file.toLowerCase())
    if (other !== undefined) {
      const suffix = file === codeFile ? kind.codeSuffix : kind.sidecarSuffix
      if (!other.endsWith(suffix)) {
        return refusal(
          `The file ${role}/${other} differs only in case from ${role}/${file}. Rename the file ${role}/${other} to ${file}.`,
        )
      }
      return refusal(
        `The name ${name} differs only in case from the ${kind.kind} ${nameOf(other)}. Use the name ${nameOf(other)}.`,
      )
    }
  }
  for (const file of [codeFile, sidecarFile]) {
    if (!Object.hasOwn(texts, file) && (await codeEntryExists(folder, file))) {
      return refusal(
        `The file ${role}/${file} of the ${target} is not in the state (for example a link, or a file that is not text or is too large), so the ${kind.kind} ${name} was not removed. Ask the designer to remove or rename the file.`,
      )
    }
  }
  if (!Object.hasOwn(texts, sidecarFile)) {
    const helper = ['.ts', '.tsx'].map((suffix) => `${name}${suffix}`).find((file) => Object.hasOwn(texts, file))
    if (helper !== undefined) {
      return refusal(
        `The file ${helper} is a helper file (it has no sidecar), so the ${kind.kind} ${name} was not removed.`,
      )
    }
  }
  const paths = [codePath, sidecarPath].filter((path) => Object.hasOwn(first, path))
  if (paths.length === 0) {
    return refusal(`The ${target} has no ${kind.kind} ${name}.`)
  }
  const importers = await codeImportersOf(texts, codeFile, kind.kind)
  if (importers.length > 0) {
    return refusal(`The ${kind.kind} ${name} was not removed, because these files import it: ${importers.join(', ')}.`)
  }

  const verify = (): ToolResult | undefined => {
    const now = context.port.read()[partId] as CodePart
    if (now[codePath] === first[codePath] && now[sidecarPath] === first[sidecarPath]) {
      return undefined
    }
    return refusal(`The ${kind.kind} ${name} changed while the removal ran, so it was not removed. Read it again.`)
  }
  const files = Object.fromEntries(paths.map((path) => [path, null]))
  return submit(context, tool, target, () => codeInputs(partId).setFiles(files), { files: paths }, undefined, {
    verify,
  })
}

/**
 * Removes the code and the sidecar of the script `<name>` as one input.
 */
export const removeScript: Tool<RemoveCodeArgs> = (context, args) => remove(context, 'removeScript', args, SCRIPT)

/**
 * Removes the code and the sidecar of the view `<name>` as one input.
 */
export const removeView: Tool<RemoveCodeArgs> = (context, args) => remove(context, 'removeView', args, VIEW)
