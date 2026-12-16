import type { TaskModel } from './model.js'
import type {
  CustomEvent,
  LoadedScript,
  Lookups,
  ScriptEvent,
  ScriptContext,
  ScriptRefs,
  ScriptSelf,
  StageSidecar,
  TaskResult,
} from './types.js'

/**
 * The key of the mark of a task handler. The symbol is in the registry, so a copy of this package that a bundle holds
 * gives the same key as the copy of the loader.
 */
export const TASK_MARK: unique symbol = Symbol.for('wishem.task')

const DEFAULT_TIME_LIMIT = 120
const MAX_TIME_LIMIT = 3600

export interface TaskOptions {
  /**
   * The seconds that a run of the task can last: an integer from 1 to 3600. Default 120.
   */
  readonly timeLimit?: number
  /**
   * After a stop or the time limit, the handler has 10 seconds to return a result, which applies.
   */
  readonly partial?: boolean
}

/**
 * The options that the mark of a task holds. The key `partial` is there only when it is `true`.
 */
type MarkOptions = Required<Pick<TaskOptions, 'timeLimit'>> & Pick<TaskOptions, 'partial'>

/**
 * The global `AbortSignal` when the project declares it, else an object with the flag `aborted`.
 */
export type TaskSignal =
  typeof globalThis extends { AbortSignal: { prototype: infer S } } ? S : { readonly aborted: boolean }

/**
 * The instance type of the global `Name` when the project declares it, else `F`.
 */
type GlobalInstance<Name extends string, F> = typeof globalThis extends Record<Name, { prototype: infer I }> ? I : F

/**
 * The global `Response` when the project declares it, else an object with these members.
 */
export type TaskResponse = GlobalInstance<
  'Response',
  {
    readonly ok: boolean
    readonly status: number
    readonly statusText: string
    readonly url: string
    arrayBuffer(): Promise<ArrayBuffer>
    json(): Promise<unknown>
    text(): Promise<string>
  }
>

export interface TaskRequestInit {
  readonly method?: string
  readonly headers?: Readonly<Record<string, string>> | [string, string][]
  readonly body?: string | Uint8Array | GlobalInstance<'URLSearchParams', never>
  /**
   * Aborts the request. The signal of the task also aborts it.
   */
  readonly signal?: TaskSignal
}

/**
 * The `fetch` of the context of a task.
 */
export type TaskFetch = (input: string | GlobalInstance<'URL', never>, init?: TaskRequestInit) => Promise<TaskResponse>

export interface TaskBytes {
  /**
   * Stores the bytes and gives their content hash.
   */
  put(data: Uint8Array, mediaType: string): Promise<string>
  /**
   * The bytes of a content hash, or no value when the store has none.
   */
  get(hash: string): Promise<Uint8Array | undefined>
}

/**
 * One item of an `image-list` value.
 */
export interface ImageListItem {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

/**
 * What the function of `eachImage` gives for one image. `{}` keeps the item as it is.
 */
export interface ImageResult {
  /**
   * The bytes of a new image. Give `image` or `drop`, not both.
   */
  readonly image?: Uint8Array
  /**
   * Notes to add. A note replaces the input note of the same name.
   */
  readonly notes?: Readonly<Record<string, string | number | boolean>>
  /**
   * The reason to drop the item.
   */
  readonly drop?: string
}

export interface EachImageOptions {
  /**
   * The media type of each new image. Default `image/png`.
   */
  readonly mediaType?: string
}

/**
 * Applies `fn` to the bytes of each item, one at a time, and gives the new list. An item with the note `dropped`
 * passes with no call of `fn`. A task process keeps the results, so `fn` must depend only on the image and the
 * option props of the component.
 */
export type EachImage = (
  items: readonly ImageListItem[] | undefined,
  fn: (image: Uint8Array) => ImageResult | Promise<ImageResult>,
  options?: EachImageOptions,
) => Promise<ImageListItem[]>

export interface TaskContext<
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
  S extends string = never,
> extends Omit<Lookups, 'bytes'> {
  readonly event: E
  readonly self: ScriptSelf
  /**
   * The sidecar of the script of the task: its prop names and its key `stage`, and the code hash of the script.
   * `runTask` sets it.
   */
  readonly sidecar?: { readonly props: readonly string[]; readonly stage?: StageSidecar; readonly code?: string }
  /**
   * The props of the target of the `component` prop `name`. No value when the field has no value.
   */
  ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined
  readonly bytes: TaskBytes
  /**
   * Maps the images of an `image-list` value. A pure handler has no `eachImage`.
   */
  readonly eachImage: EachImage
  /**
   * The values of the secrets that the sidecar of the script declares, by name. A pure handler has no `secrets`.
   */
  readonly secrets: Readonly<Record<S, string>>
  /**
   * The model service of the host. Only a script whose sidecar has `model: true` has it.
   */
  readonly model?: TaskModel
  /**
   * Sends an HTTP request. A stop, the time limit, and a rewind abort it. Rejects after the task ends.
   */
  readonly fetch: TaskFetch
  readonly signal: TaskSignal
  progress(message: string): void
  /**
   * A new ID for an asset or a component of `newAssets`. A pure handler has no `newId`.
   */
  newId(kind: 'asset' | 'component'): string
}

export type TaskHandler<
  P,
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
  S extends string = never,
> = (
  props: Readonly<P>,
  context: TaskContext<E, R, S>,
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- a task can return nothing
) => Promise<TaskResult<NoInfer<P>, NoInfer<R>> | undefined | void>

/**
 * A task as a value of a key of a script: a function with the mark `TASK_MARK`. Its parameters are the parameters of
 * a `Handler`, so the contextual type of a plain handler in the same position stays unambiguous. The task runner
 * calls it with a `TaskContext`.
 */
export type Task<
  P,
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
  S extends string = never,
> = ((
  props: Readonly<P>,
  context: ScriptContext<E, R>,
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- a task can return nothing
) => Promise<TaskResult<P, R> | undefined | void>) & {
  readonly [TASK_MARK]: MarkOptions & { readonly secrets?: readonly S[] }
}

const LIMIT_MESSAGE = `The time limit of a task is an integer from 1 to ${MAX_TIME_LIMIT} seconds.`

const isTimeLimit = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_TIME_LIMIT

const markOptionsOf = (timeLimit: number, partial: unknown): MarkOptions =>
  partial === true ? { timeLimit, partial } : { timeLimit }

/**
 * Marks an asynchronous handler as a task. The update subsystem never calls a task. A task runner runs it and writes
 * its result. Throws a `TypeError` when `timeLimit` is not an integer from 1 to 3600.
 */
export const task = <
  P,
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
  S extends string = never,
>(
  handler: TaskHandler<P, E, R, S>,
  options: TaskOptions = {},
): Task<P, E, R, S> => {
  const timeLimit = options.timeLimit ?? DEFAULT_TIME_LIMIT
  if (!isTimeLimit(timeLimit)) {
    throw new TypeError(LIMIT_MESSAGE)
  }
  const wrapper = (props: Readonly<P>, context: unknown) => handler(props, context as TaskContext<E, R, S>)
  return Object.defineProperty(wrapper, TASK_MARK, {
    value: Object.freeze(markOptionsOf(timeLimit, options.partial)),
  }) as Task<P, E, R, S>
}

/**
 * The options of a task, or no value for a value that is not a task. Reads the mark of each copy of the package.
 */
export const taskOptions = (value: unknown): MarkOptions | undefined => {
  try {
    if (typeof value !== 'function') {
      return undefined
    }
    const mark = (value as { readonly [TASK_MARK]?: unknown })[TASK_MARK]
    if (typeof mark !== 'object' || mark === null) {
      return undefined
    }
    const { timeLimit, partial } = mark as { readonly timeLimit?: unknown; readonly partial?: unknown }
    return isTimeLimit(timeLimit) ? markOptionsOf(timeLimit, partial) : undefined
  } catch {
    return undefined
  }
}

export const isTask = (value: unknown): boolean => taskOptions(value) !== undefined

/**
 * The names of the task handlers of a script, in the order of its handlers.
 */
export const taskNames = (script: LoadedScript): readonly string[] =>
  Object.entries(script.handlers)
    .filter(([, handler]) => isTask(handler))
    .map(([name]) => name)

/**
 * One line for each script that has a task on `time/advance`.
 */
export const taskWarnings = (scripts: readonly LoadedScript[]): readonly string[] =>
  scripts
    .filter((script) => isTask(script.handlers['time/advance']))
    .map((script) => `the script ${script.name} runs a task at each tick of time/advance`)
