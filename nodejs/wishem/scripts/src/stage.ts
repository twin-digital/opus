import type { ImageItem } from '@thrashplay/wishem-core'
import type { TaskModel } from './model.js'
import { png, type PngImage } from './png.js'
import { codeMark } from './stored-wish.js'
import {
  task,
  type Task,
  type TaskBytes,
  type TaskContext,
  type TaskFetch,
  type TaskOptions,
  type TaskSignal,
} from './task.js'
import type { CustomEvent, EventValues, Lookups, PropValue, Script, ScriptRefs, ScriptSelf } from './types.js'

/**
 * The key of the mark of the `run` task of a stage. Only `stage()` sets it. The symbol is in the registry, so each copy
 * of this package gives the same key.
 */
export const STAGE_MARK: unique symbol = Symbol.for('wishem.stage')

/**
 * The `run` task that `stage()` makes: a task with the mark `STAGE_MARK`.
 */
export type StageTask<R extends object, Secrets extends string> = Task<
  Record<string, PropValue>,
  CustomEvent<'run'>,
  R,
  Secrets
> & { readonly [STAGE_MARK]: true }

/**
 * The labels of the standard fields of a stage type.
 */
export const STAGE_FIELDS = ['name', 'input', 'output', 'runs', 'run', 'made', 'taken', 'problem', 'spent'] as const

/**
 * The note names that have one meaning for each stage type.
 */
export const RESERVED_NOTES: readonly string[] = [
  'run',
  'number',
  'picked',
  'price',
  'prompt',
  'from',
  'references',
  'name',
  'follows',
  'source',
  'dropped',
]

/**
 * The reserved note names that `make` cannot give: the pipeline writes them.
 */
export const PIPELINE_NOTES: readonly string[] = ['run', 'number', 'picked', 'dropped', 'name', 'follows', 'source']

export type PictureNotes = Readonly<Record<string, string | number | boolean>>

/**
 * A picture that a stage gets. Each picture of `runs` has `label`: `<name of this stage> <run>.<number>`. A picture of
 * `input` or of a setting has no `label`.
 */
export interface StagePicture {
  readonly image: string
  readonly label?: string
  readonly notes: PictureNotes
}

export interface StageRequest<S> {
  readonly input: readonly StagePicture[]
  readonly settings: Readonly<S>
  /**
   * The values of the event `run`.
   */
  readonly values: EventValues
  readonly runs: readonly StagePicture[]
  /**
   * The number of this run.
   */
  readonly run: number
  /**
   * The run adds to the output. For a stage with `each`, `input` then holds only the new pictures, and the event value
   * `add` does not change the run.
   */
  readonly add: boolean
}

/**
 * A picture that a stage gives: new bytes, or the hash of a picture that it got.
 */
export interface MadePicture {
  readonly image: Uint8Array | string
  /**
   * Default: `image/png`.
   */
  readonly mediaType?: string
  readonly notes?: PictureNotes
}

export interface StageOutcome<S, R extends object = ScriptRefs> {
  readonly pictures: readonly MadePicture[]
  /**
   * Input pictures that the stage keeps out of its output, each with the reason.
   */
  readonly dropped?: readonly { readonly image: string; readonly reason: string }[]
  /**
   * Input pictures that this run did not handle. The next run gives them to `make` again.
   */
  readonly failed?: readonly string[]
  readonly problem?: string
  /**
   * The notes of make replace the notes of a picture that `runs` already holds. The reserved notes stay.
   */
  readonly renote?: boolean
  /**
   * The price of this run in US dollars.
   */
  readonly spent?: number
  /**
   * Settings and state of the stage to write. `null` clears a field.
   */
  readonly write?: { readonly [K in keyof S]?: S[K] | null }
  /**
   * Props of the targets of the `component` props to write. `null` clears a field.
   */
  readonly through?: { readonly [K in keyof R]?: { readonly [P in keyof R[K]]?: R[K][P] | null } }
}

export interface StageContext<R extends object = ScriptRefs, Secrets extends string = never> extends Omit<
  Lookups,
  'bytes'
> {
  readonly self: ScriptSelf
  readonly bytes: TaskBytes
  readonly fetch: TaskFetch
  readonly secrets: Readonly<Record<Secrets, string>>
  /**
   * The model service of the host. Only a stage whose sidecar has `model: true` has it.
   */
  readonly model?: TaskModel
  readonly signal: TaskSignal
  progress(message: string): void
  ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined
  readonly png: { decode(data: Uint8Array): PngImage; encode(image: PngImage): Uint8Array }
}

const NO_ITEMS: readonly ImageItem[] = []

const itemsOf = (value: PropValue): readonly ImageItem[] =>
  Array.isArray(value) ? (value as readonly ImageItem[]) : NO_ITEMS

const numberOf = (value: PropValue): number => (typeof value === 'number' ? value : 0)

const isStandard = (name: string): boolean => (STAGE_FIELDS as readonly string[]).includes(name)

/**
 * The source hash of a stage: the mark of its settings, `/`, the mark of the hashes of `input`, `/`, and the code hash
 * of its script. The caller gives a key for each prop name of the sidecar, with `null` for no value.
 */
export const stageMark = (
  props: Readonly<Record<string, PropValue>>,
  state: readonly string[] = [],
  code = '',
): string => {
  const settings = Object.keys(props)
    .filter((name) => !isStandard(name) && !state.includes(name))
    .sort()
    .map((name) => [name, props[name] ?? null])
  const input = itemsOf(props.input).map((item) => item.image)
  return `${codeMark(JSON.stringify(settings))}/${codeMark(JSON.stringify(input))}/${code}`
}

/**
 * The parts of a source hash that a run with `add` of a stage with `each` keeps.
 */
const keptPartsOf = (mark: string): string => {
  const [settings, , code] = mark.split('/')
  return `${settings}/${code}`
}

/**
 * The input pictures that a stage with `each` did not take, or no value when the run takes the full input.
 */
const newInputOf = (props: Readonly<Record<string, PropValue>>, mark: string): readonly ImageItem[] | undefined => {
  const { made } = props
  const input = itemsOf(props.input)
  const held = new Set(input.map((item) => item.image))
  const taken = new Set(itemsOf(props.taken).map((item) => item.image))
  if (typeof made !== 'string' || keptPartsOf(made) !== keptPartsOf(mark)) {
    return undefined
  }
  return [...taken].every((image) => held.has(image)) ? input.filter((item) => !taken.has(item.image)) : undefined
}

/**
 * `record` with `undefined` in place of `null`: a result of a task clears a field with `undefined`.
 */
const clearsOf = (record: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, value ?? undefined]))

const throughOf = (through: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(through as Record<string, unknown>).map(([prop, fields]) => [
      prop,
      typeof fields === 'object' && fields !== null ? clearsOf(fields) : fields,
    ]),
  )

const contextOf = <R extends object, Secrets extends string>(
  context: TaskContext<CustomEvent<'run'>, R, Secrets>,
): StageContext<R, Secrets> =>
  Object.freeze({
    entity: (id: string) => context.entity(id),
    component: (id: string) => context.component(id),
    components: (entity: string, componentType: string) => context.components(entity, componentType),
    entitiesWith: (componentType: string) => context.entitiesWith(componentType),
    assetComponent: (asset: string, componentType: string) => context.assetComponent(asset, componentType),
    ref: <K extends keyof R & string>(name: K) => context.ref(name),
    self: context.self,
    bytes: context.bytes,
    fetch: context.fetch,
    secrets: context.secrets,
    ...(context.model === undefined ? {} : { model: context.model }),
    signal: context.signal,
    progress: (message: string) => {
      context.progress(message)
    },
    png,
  })

const requestOf = <S>(
  props: Readonly<Record<string, PropValue>>,
  values: EventValues,
  each: boolean,
  newInput: readonly ImageItem[] | undefined,
): StageRequest<S> => {
  const { name } = props
  const labelOf = ({ run, number }: PictureNotes): string | undefined =>
    typeof name === 'string' && typeof run === 'number' && typeof number === 'number' ?
      `${name} ${run}.${number}`
    : undefined
  return {
    input: (newInput ?? itemsOf(props.input)).map(({ image, notes }) => ({ image, notes })),
    settings: Object.fromEntries(Object.entries(props).filter(([key]) => !isStandard(key))) as Readonly<S>,
    values,
    runs: itemsOf(props.runs).map(({ image, notes }) => {
      const label = labelOf(notes)
      return { image, ...(label === undefined ? {} : { label }), notes }
    }),
    run: numberOf(props.run) + 1,
    add: each ? newInput !== undefined : values.add === true,
  }
}

const checkOutcome = <S, R extends object>(outcome: StageOutcome<S, R>, request: StageRequest<S>): void => {
  const input = new Set(request.input.map((picture) => picture.image))
  const held = new Set(request.runs.map((picture) => picture.image))
  const foreign = (hash: string) => new Error(`The picture ${hash} is not a picture of this stage.`)
  for (const { image, notes } of outcome.pictures) {
    const reserved = Object.keys(notes ?? {}).find((note) => PIPELINE_NOTES.includes(note))
    if (reserved !== undefined) {
      throw new Error(`The note "${reserved}" is reserved.`)
    }
    if (typeof image === 'string' && !input.has(image) && !held.has(image)) {
      throw foreign(image)
    }
  }
  const named = [...(outcome.dropped ?? []).map(({ image }) => image), ...(outcome.failed ?? [])]
  const unknown = named.find((image) => !input.has(image))
  if (unknown !== undefined) {
    throw foreign(unknown)
  }
}

const stageMarked = <R extends object, Secrets extends string>(
  run: Task<Record<string, PropValue>, CustomEvent<'run'>, R, Secrets>,
): StageTask<R, Secrets> => Object.defineProperty(run, STAGE_MARK, { value: true }) as StageTask<R, Secrets>

/**
 * Makes the script of a stage type: one task for the event `run`. `make` gives the pictures of the run, and the task
 * writes the standard fields. The task has the option `partial`.
 *
 * ```ts
 * export default stage(async ({ input }, { bytes, png }) => ({
 *   pictures: await Promise.all(input.map(async ({ image }) => ({ image: await flip(image, bytes, png) }))),
 * }))
 * ```
 */
export const stage = <S extends object, R extends object = ScriptRefs, Secrets extends string = never>(
  make: (
    request: StageRequest<S>,
    context: StageContext<R, Secrets>,
  ) => StageOutcome<S, R> | Promise<StageOutcome<S, R>>,
  options?: TaskOptions,
): Script<Record<string, PropValue>, 'run', R, Secrets> & { readonly run: StageTask<R, Secrets> } => ({
  run: stageMarked(
    task<Record<string, PropValue>, CustomEvent<'run'>, R, Secrets>(
      async (props, context) => {
        const { sidecar } = context
        if (sidecar === undefined) {
          throw new Error('The script has no key stage in its sidecar.')
        }
        const key = sidecar.stage ?? {}
        const markOf = (values: Readonly<Record<string, PropValue>>): string =>
          stageMark(
            { ...Object.fromEntries(sidecar.props.map((name) => [name, values[name]])), input: values.input },
            key.state,
            sidecar.code,
          )
        const mark = markOf(props)
        const each = key.each === true
        const newInput = each ? newInputOf(props, mark) : undefined
        const request = requestOf<S>(props, context.event.values, each, newInput)
        const outcome = await make(request, contextOf(context))
        checkOutcome(outcome, request)

        const runs = new Map(itemsOf(props.runs).map((item) => [item.image, item]))
        let number = 0
        const newItem = (image: string, notes: PictureNotes): ImageItem => {
          number += 1
          return { image, notes: { ...notes, run: request.run, number } }
        }
        const made: string[] = []
        const given = new Map<string, PictureNotes>()
        for (const picture of outcome.pictures) {
          const image =
            typeof picture.image === 'string' ?
              picture.image
            : await context.bytes.put(picture.image, picture.mediaType ?? 'image/png')
          if (!runs.has(image)) {
            runs.set(image, newItem(image, picture.notes ?? {}))
          } else if (!given.has(image)) {
            given.set(image, picture.notes ?? {})
          }
          made.push(image)
        }
        const dropped = new Set<string>()
        for (const { image, reason } of outcome.dropped ?? []) {
          const item = runs.get(image) ?? newItem(image, {})
          runs.set(image, { ...item, notes: { ...item.notes, dropped: reason } })
          dropped.add(image)
        }
        const renoted = new Set<string>()
        const passed = [...new Set(made)].filter((image) => !dropped.has(image))
        for (const image of passed) {
          const item = runs.get(image) as ImageItem
          const { dropped: _reason, ...notes } = item.notes
          const wasDropped = 'dropped' in item.notes
          const replaced = outcome.renote === true && given.has(image)
          if (replaced) {
            const kept = Object.fromEntries(
              Object.entries(notes).filter(([name]) => name !== 'dropped' && RESERVED_NOTES.includes(name)),
            )
            renoted.add(image)
            runs.set(image, { ...item, notes: { ...kept, ...given.get(image) } })
            continue
          }
          // A held item that a run dropped gets the notes of make.
          runs.set(image, { ...item, notes: wasDropped ? { ...notes, ...given.get(image) } : notes })
        }
        const old =
          request.add ?
            itemsOf(props.output)
              .filter((item) => !dropped.has(item.image))
              .map((item) => (renoted.has(item.image) ? (runs.get(item.image) as ImageItem) : item))
          : []
        const kept = new Set(old.map((item) => item.image))
        const added = passed.filter((image) => !kept.has(image)).map((image) => runs.get(image) as ImageItem)

        const failed = new Set(outcome.failed)

        const written =
          outcome.write === undefined ? undefined : (clearsOf(outcome.write) as Readonly<Record<string, PropValue>>)

        return {
          ...written,
          output: [...old, ...added],
          runs: [...runs.values()],
          run: request.run,
          made: markOf({ ...props, ...written }),
          taken: itemsOf(props.input).filter((item) => !failed.has(item.image)),
          problem: outcome.problem,
          ...(outcome.spent === undefined ? {} : { spent: numberOf(props.spent) + outcome.spent }),
          ...(outcome.through === undefined ?
            {}
            // A value `undefined` of a name of a target is a clear.
          : { through: throughOf(outcome.through) as { readonly [K in keyof R]?: Partial<R[K]> } }),
        }
      },
      { ...options, partial: true },
    ),
  ),
})
