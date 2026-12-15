import type { CodePart, Id, Model, ProblemSeverity, ProblemThing, ProductProblem } from '@thrashplay/wishem-core'

export type ProblemPlace =
  | { kind: 'entity'; entity: Id; component?: Id; field?: Id }
  | { kind: 'asset'; asset: Id }
  | { kind: 'type'; componentType: Id }
  | { kind: 'code'; componentType: Id; file: string; line?: number }

export type PlaceResult = { found: true; place: ProblemPlace; label: string } | { found: false; text: string }

export interface PlaceParts {
  product: Model | undefined
  code: CodePart | undefined
}

export type MarkSeverity = 'error' | 'warning'

const NO_PLACE: PlaceResult = { found: false, text: 'This problem has no place on the page.' }

const gone = (label: string): PlaceResult => ({ found: false, text: `${label} is not on the page now.` })

const codePathOf = (problem: ProductProblem): string | undefined => {
  if (problem.file === undefined) {
    return undefined
  }
  switch (problem.source) {
    case 'script':
    case 'run':
    case 'task':
      return `scripts/${problem.file}`
    case 'view':
      return `views/${problem.file}`
    default:
      return undefined
  }
}

/**
 * The sidecar path of a code path, or the path itself for a sidecar.
 */
const sidecarOf = (path: string): string | undefined => {
  const match = /^(scripts|views)\/(.+)$/.exec(path)
  if (match === null) {
    return undefined
  }
  const [, folder, file] = match
  const kind = folder === 'scripts' ? 'script' : 'view'
  if (file.endsWith(`.${kind}.json`)) {
    return path
  }
  const dot = file.lastIndexOf('.')
  return `${folder}/${dot > 0 ? file.slice(0, dot) : file}.${kind}.json`
}

const parseObject = (text: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ?
        (value as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

const sidecarType = (path: string, code: CodePart | undefined): Id | undefined => {
  const sidecar = sidecarOf(path)
  const text = sidecar === undefined ? undefined : code?.[sidecar]
  const type = text === undefined ? undefined : parseObject(text)?.componentType
  return typeof type === 'string' ? type : undefined
}

const thingType = (thing: ProblemThing | undefined): Id | undefined =>
  thing !== undefined && 'componentType' in thing ? thing.componentType : undefined

const withLine = (file: string, line: number | undefined) => (line === undefined ? file : `${file}:${line}`)

const codePlace = (
  path: string,
  line: number | undefined,
  thing: ProblemThing | undefined,
  label: string,
  goneLabel: string,
  { product, code }: PlaceParts,
): PlaceResult => {
  const componentType = thingType(thing) ?? sidecarType(path, code)
  if (componentType === undefined) {
    return NO_PLACE
  }
  if (product?.definitions.some(({ id }) => id === componentType) !== true || code?.[path] === undefined) {
    return gone(goneLabel)
  }
  return {
    found: true,
    place: { kind: 'code', componentType, file: path, ...(line === undefined ? {} : { line }) },
    label,
  }
}

/**
 * The place on the page of a problem row, by the rules of D3 of the change `1640-go-to-problem`.
 */
export const problemPlace = (problem: ProductProblem, parts: PlaceParts): PlaceResult => {
  const { thing, line } = problem
  const path = codePathOf(problem)
  const fileLabel = problem.file === undefined ? '' : withLine(problem.file, line)
  const codeLabel = thing?.label ?? fileLabel
  const goneLabel = thing?.label ?? problem.file ?? ''
  const byCode = path === undefined ? undefined : codePlace(path, line, thing, codeLabel, goneLabel, parts)
  if (line !== undefined && byCode?.found === true) {
    return byCode
  }
  if (thing === undefined) {
    return byCode ?? NO_PLACE
  }
  const { product } = parts
  switch (thing.kind) {
    case 'entity':
    case 'component':
    case 'field': {
      if (product?.entities.some(({ id }) => id === thing.entity) !== true) {
        return gone(thing.label)
      }
      const place: ProblemPlace = {
        kind: 'entity',
        entity: thing.entity,
        ...(thing.kind === 'entity' ? {} : { component: thing.component }),
        ...(thing.kind === 'field' ? { field: thing.field } : {}),
      }
      return { found: true, place, label: thing.label }
    }
    case 'asset':
      return product?.assets.some(({ id }) => id === thing.asset) === true ?
          { found: true, place: { kind: 'asset', asset: thing.asset }, label: thing.label }
        : gone(thing.label)
    case 'component-type':
      return product?.definitions.some(({ id }) => id === thing.componentType) === true ?
          { found: true, place: { kind: 'type', componentType: thing.componentType }, label: thing.label }
        : gone(thing.label)
    case 'script':
      return codePlace(`scripts/${thing.script}.ts`, undefined, thing, thing.label, thing.label, parts)
    case 'view':
      return codePlace(`views/${thing.view}`, undefined, thing, thing.label, thing.label, parts)
  }
}

/**
 * The key of a row: the JSON of its severity, source, file, line, column, message, and thing.
 */
export const problemKey = (problem: ProductProblem): string =>
  JSON.stringify([
    problem.severity,
    problem.source,
    problem.file,
    problem.line,
    problem.column,
    problem.message,
    problem.thing,
  ])

/**
 * The code files of a component type: its script, the sidecar of the script, then each view and its sidecar.
 */
export const codeFiles = (code: CodePart, componentType: Id): string[] => {
  const ofType = (folder: string, kind: string) =>
    Object.keys(code)
      .sort()
      .flatMap((path) => {
        const match = new RegExp(`^${folder}/(.+)\\.${kind}\\.json$`).exec(path)
        return match !== null && parseObject(code[path])?.componentType === componentType ?
            [{ name: match[1], sidecar: path }]
          : []
      })
  const script = ofType('scripts', 'script').at(0)
  const files = [
    ...(script === undefined ? [] : [`scripts/${script.name}.ts`, script.sidecar]),
    ...ofType('views', 'view').flatMap(({ name, sidecar }) => [`views/${name}.tsx`, sidecar]),
  ]
  return files.filter((path) => Object.hasOwn(code, path))
}

const RANK: Record<ProblemSeverity, number> = { message: 0, warning: 1, error: 2 }

const raise = (marks: Map<Id, MarkSeverity>, id: Id, severity: ProblemSeverity) => {
  if (severity === 'message') {
    return
  }
  const current = marks.get(id)
  if (current === undefined || RANK[severity] > RANK[current]) {
    marks.set(id, severity)
  }
}

/**
 * The highest severity of the rows of each entity and of each component type (D9).
 */
export const problemMarks = (
  problems: readonly ProductProblem[],
  parts: PlaceParts,
): { entities: ReadonlyMap<Id, MarkSeverity>; types: ReadonlyMap<Id, MarkSeverity> } => {
  const entities = new Map<Id, MarkSeverity>()
  const types = new Map<Id, MarkSeverity>()
  for (const problem of problems) {
    const { thing } = problem
    if (thing !== undefined && 'entity' in thing) {
      raise(entities, thing.entity, problem.severity)
    }
    const result = problemPlace(problem, parts)
    if (result.found && result.place.kind === 'code') {
      raise(types, result.place.componentType, problem.severity)
    }
  }
  return { entities, types }
}
