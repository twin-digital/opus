import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, Model } from '@thrashplay/wishem-core'
import { INPUT_MAP_SUFFIX, inputMapProblems } from '@thrashplay/wishem-renderer-react/input-map'
import type { InputMap, InputMapProblem } from '@thrashplay/wishem-renderer-react/input-map'
import { CodeCheckError } from '../check/checker.js'
import { MAX_PROBLEMS } from '../check/problems.js'
import { SESSION_CLOSED, submit } from './change.js'
import { codeTexts, parseSidecarObject, readCodeSidecars } from './code-state.js'
import { codeEntryExists, FolderError, isCodeName } from './folders.js'
import { noCodeText } from './read-code.js'
import type { CheckInputMapArgs, ReadInputMapArgs, WriteInputMapArgs } from './schemas.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Target, TargetFolders, Tool, ToolContext, ToolResult } from './types.js'

const NO_PLAYER_INPUT = 'The workbench takes no player input. An input map is only for the product.'

const refusal = (text: string): ToolResult => ({ ok: false, text })

interface Place {
  readonly ok: true
  readonly model: Model
  readonly folders: TargetFolders
  readonly views: string
  readonly partId: string
  readonly part: CodePart
}

/**
 * The checks that each input map tool makes first: the name, then the target.
 */
const placeOf = (context: ToolContext, target: Target, name: string): Place | { ok: false; text: string } => {
  if (!isCodeName(name)) {
    return { ok: false, text: `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.` }
  }
  if (target === 'workbench') {
    return { ok: false, text: NO_PLAYER_INPUT }
  }
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return { ok: false, text: NO_PRODUCT }
  }
  const { model, folders } = resolved
  if (folders?.views === undefined) {
    return { ok: false, text: `The ${target} has no views folder.` }
  }
  const partId = context.codeParts[target]
  const part = context.port.read()[partId] as CodePart | undefined
  if (part === undefined) {
    return { ok: false, text: noCodeText(target) }
  }
  return { ok: true, model, folders, views: folders.views, partId, part }
}

const fileOf = (name: string): string => `views/${name}${INPUT_MAP_SUFFIX}`

/**
 * The name of the first other input map of the component type. A file with a wrong name is not an input map.
 */
const otherMapOf = (part: CodePart, name: string, componentType: string): string | undefined =>
  Object.entries(codeTexts(part, 'views'))
    .filter(([file]) => file.endsWith(INPUT_MAP_SUFFIX))
    .map(([file, text]) => ({ name: file.slice(0, -INPUT_MAP_SUFFIX.length), text }))
    .toSorted((a, b) => (a.name < b.name ? -1 : 1))
    .find(
      (other) =>
        other.name !== name && isCodeName(other.name) && parseSidecarObject(other.text).componentType === componentType,
    )?.name

type Checked = { ok: true; problems: InputMapProblem[] } | { ok: false; text: string }

const found = (message: string, key: 'componentType' | 'event'): Checked => ({
  ok: true,
  problems: [{ message, path: [key] }],
})

const secondMap = (part: CodePart, name: string, componentType: string): InputMapProblem | undefined => {
  const other = otherMapOf(part, name, componentType)
  return other === undefined ? undefined : (
      { message: `The component type ${componentType} already has the input map ${other}.`, path: ['componentType'] }
    )
}

/**
 * The problems of an input map in the state of the product. It stops after the first group that has a problem.
 */
const problemsOf = async (context: ToolContext, place: Place, name: string, value: unknown): Promise<Checked> => {
  const problems = inputMapProblems(value)
  if (problems.length > 0) {
    return { ok: true, problems }
  }
  const { componentType, event } = value as InputMap
  const { model, folders, part } = place
  if (!model.definitions.some((definition) => definition.id === componentType)) {
    return found(`The component type ${componentType} does not exist.`, 'componentType')
  }
  const second = secondMap(part, name, componentType)
  if (second !== undefined) {
    return { ok: true, problems: [second] }
  }
  const script = readCodeSidecars(part).scripts.find((entry) => entry.componentType === componentType)
  if (script === undefined) {
    return found(`The component type ${componentType} has no script. Write the script first.`, 'componentType')
  }
  if (folders.scripts === undefined) {
    return { ok: false, text: 'The product has no scripts folder.' }
  }
  const texts = codeTexts(part, 'scripts')
  try {
    const check = await context.checker.checkCode(
      'script',
      script.name,
      texts[`${script.name}.ts`] ?? '',
      texts[`${script.name}.script.json`],
      model.definitions,
      { folder: folders.scripts, texts },
      { isWanted: context.isOpen },
    )
    if (!context.isOpen()) {
      return { ok: false, text: SESSION_CLOSED }
    }
    return check.handlers?.includes(event) === true ?
        { ok: true, problems: [] }
      : found(`The script ${script.name} has no handler "${event}".`, 'event')
  } catch (error) {
    if (error instanceof CodeCheckError || error instanceof FolderError) {
      return { ok: false, text: error.message }
    }
    throw error
  }
}

const read = (context: ToolContext, { target, name }: ReadInputMapArgs): ToolResult => {
  const place = placeOf(context, target, name)
  if (!place.ok) {
    return place
  }
  const text = place.part[fileOf(name)] as string | undefined
  if (text === undefined) {
    return refusal(`The input map ${name} does not exist.`)
  }
  let inputMap: unknown
  try {
    inputMap = JSON.parse(text) as unknown
  } catch {
    // The result holds only the text.
  }
  return { ok: true, value: { text, ...(inputMap === undefined ? {} : { inputMap }) } }
}

/**
 * The text of `views/<name>.input.json` in the code part, and its parsed value.
 */
export const readInputMap: Tool<ReadInputMapArgs> = (context, args) => Promise.resolve(read(context, args))

/**
 * The first problems that a result holds, and the count of the others.
 */
const limited = (all: InputMapProblem[]): { problems: InputMapProblem[]; more: number } => ({
  problems: all.slice(0, MAX_PROBLEMS),
  more: Math.max(0, all.length - MAX_PROBLEMS),
})

/**
 * Checks an input map of the product. It writes nothing.
 */
export const checkInputMap: Tool<CheckInputMapArgs> = async (context, { target, name, inputMap }) => {
  const place = placeOf(context, target, name)
  if (!place.ok) {
    return place
  }
  const checked = await problemsOf(context, place, name, inputMap)
  if (!checked.ok) {
    return checked
  }
  return { ok: true, value: { passes: checked.problems.length === 0, ...limited(checked.problems) } }
}

const problemLine = ({ message, path }: InputMapProblem): string =>
  path.length === 0 ? `- ${message}` : `- ${path.join('.')}: ${message}`

const problemsResult = (name: string, all: InputMapProblem[]): ToolResult => {
  const { problems, more } = limited(all)
  return {
    ok: false,
    text: [
      `The check found problems, so the input map ${name} was not written.`,
      ...problems.map(problemLine),
      ...(more > 0 ? [`- ${String(more)} more problems`] : []),
    ].join('\n'),
    value: { ok: false, passes: false, problems, more },
  }
}

/**
 * The refusal of a write that the storage cannot do.
 */
const storageRefusal = async (place: Place, target: Target, name: string): Promise<ToolResult | undefined> => {
  const file = `${name}${INPUT_MAP_SUFFIX}`
  const texts = codeTexts(place.part, 'views')
  const other = Object.keys(texts).find((entry) => entry !== file && entry.toLowerCase() === file.toLowerCase())
  if (other !== undefined) {
    if (!other.endsWith(INPUT_MAP_SUFFIX)) {
      return refusal(
        `The file views/${other} differs only in case from views/${file}. Rename the file views/${other} to ${file}, or use a different name.`,
      )
    }
    const otherName = other.slice(0, -INPUT_MAP_SUFFIX.length)
    return refusal(
      `The name ${name} differs only in case from the input map ${otherName}. Use the name ${otherName}, or a different name.`,
    )
  }
  if (!Object.hasOwn(texts, file) && (await codeEntryExists(place.views, file))) {
    return refusal(
      `The file views/${file} of the ${target} is not in the state (for example a link, or a file that is not text or is too large), so the input map ${name} was not written. Remove or rename the file, and write the input map again.`,
    )
  }
  return undefined
}

/**
 * Writes `views/<name>.input.json` after the check of `checkInputMap`, as one input of the wish.
 */
export const writeInputMap: Tool<WriteInputMapArgs> = async (context, { target, name, inputMap }) => {
  const place = placeOf(context, target, name)
  if (!place.ok) {
    return place
  }
  if (place.folders.readOnly?.includes('views') === true) {
    return refusal(`The views folder of the ${target} is only read, so the input map ${name} was not written.`)
  }
  const refused = await storageRefusal(place, target, name)
  if (refused !== undefined) {
    return refused
  }
  const path = fileOf(name)
  const before = place.part[path]
  const checked = await problemsOf(context, place, name, inputMap)
  if (!checked.ok) {
    return checked
  }
  const { problems } = checked
  if (problems.length > 0) {
    return problemsResult(name, problems)
  }
  if (!context.isOpen()) {
    return refusal(SESSION_CLOSED)
  }
  const { componentType, event, actions } = inputMap as unknown as InputMap
  const text = `${JSON.stringify({ componentType, event, actions }, null, 2)}\n`
  if ((context.port.read()[place.partId] as CodePart)[path] === text) {
    return { ok: true, value: { ok: true, unchanged: true } }
  }
  // Another input can change the map, or add a map of the component type, while the check runs.
  const verify = (): ToolResult | undefined => {
    const now = context.port.read()[place.partId] as CodePart
    if (now[path] !== before) {
      return refusal(
        `The input map ${name} changed while the check ran, so it was not written. Read it again, and keep each hand edit.`,
      )
    }
    const second = secondMap(now, name, componentType)
    return second && problemsResult(name, [second])
  }
  const result = await submit(
    context,
    'writeInputMap',
    target,
    () => codeInputs(place.partId).setFiles({ [path]: text }),
    {},
    undefined,
    { verify },
  )
  return result.ok ? { ...result, text: `The input map ${name} was written.` } : result
}
