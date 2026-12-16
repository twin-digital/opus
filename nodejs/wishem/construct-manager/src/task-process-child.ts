import { inspect } from 'node:util'
import {
  ModelCommandError,
  errorText,
  type ModelAnswer,
  type ModelRequest,
  type ScriptSet,
  type TaskBytes,
  type TaskFetch,
  type TaskModel,
} from '@thrashplay/wishem-scripts'
import { inLoadedScript } from '@thrashplay/wishem-scripts/script-errors'
import { createImageCache, runTask } from '@thrashplay/wishem-update/run-task'
import type { TaskOutcome, TaskRequest } from '@thrashplay/wishem-update'
import type { SecretGuard } from './secret-guard.js'
import type { FromTaskProcess, ToTaskProcess } from './task-process.js'

type Answer = Extract<ToTaskProcess, { t: 'bytes-answer' | 'model-answer' }>

interface Pending {
  resolve: (answer: Answer) => void
}

const send = (message: FromTaskProcess): void => {
  if (process.send !== undefined && process.connected) {
    process.send(message, () => undefined)
  }
}

/**
 * Serves the tasks of a task process over `process.send` and `process.on('message')`. The process keeps each loaded set
 * by its digest. For a digest that it does not hold, it calls `load`. When the set that `load` gives has another digest,
 * the task fails with `The code of the script <name> changed before the task ran.` `guard` gets the `secrets` of each
 * `run` before the task starts.
 *
 * The process shows each string in full in the output of `util.inspect`, so that the parent can mask each value.
 *
 * The process keeps one cache of `eachImage` for its life. A script of a set with no digest for its name gets no cache.
 */
export const serveTasks = (load: (digest: string) => Promise<ScriptSet>, guard?: Pick<SecretGuard, 'add'>): void => {
  if (process.send === undefined) {
    process.stderr.write('This file runs as a child process with an IPC channel.\n')
    process.exit(1)
  }
  inspect.defaultOptions.maxStringLength = Infinity
  const sets = new Map<string, ScriptSet>()
  const controllers = new Map<number, AbortController>()
  const pending = new Map<number, Pending>()
  const cache = createImageCache()
  let targets: readonly string[] = []
  let counter = 0

  type Question =
    | { t: 'bytes-put'; task: number; base64: string; mediaType: string }
    | { t: 'bytes-get'; task: number; hash: string }
    | ({ t: 'model-ask'; task: number; images: string[] } & Omit<ModelRequest, 'images'>)
  const ask = <A extends Answer>(message: Question) =>
    new Promise<A>((resolve) => {
      const request = ++counter
      pending.set(request, { resolve: resolve as (answer: Answer) => void })
      send({ ...message, request })
    })

  const modelOf = (task: number, criteriaMark: string): TaskModel => ({
    criteriaMark,
    ask: async (request: ModelRequest): Promise<ModelAnswer> => {
      if (!request.images.every((image) => image instanceof Uint8Array)) {
        throw new Error('An image of the ask is not a Uint8Array.')
      }
      const { model, system, text, images } = request
      const answer = await ask<Extract<ToTaskProcess, { t: 'model-answer' }>>({
        t: 'model-ask',
        task,
        model,
        system,
        text,
        images: images.map((image) => Buffer.from(image).toString('base64')),
      })
      if (answer.error !== undefined || answer.text === undefined || answer.tokens === undefined) {
        const message = answer.error ?? 'The model service gave no answer.'
        throw answer.kind === 'command' ? new ModelCommandError(message) : new Error(message)
      }
      return { text: answer.text, tokens: answer.tokens }
    },
  })

  const bytesOf = (task: number): TaskBytes => ({
    put: async (data, mediaType) => {
      if (!(data instanceof Uint8Array)) {
        throw new Error('The bytes are not a Uint8Array.')
      }
      const answer = await ask<Extract<ToTaskProcess, { t: 'bytes-answer' }>>({
        t: 'bytes-put',
        task,
        base64: Buffer.from(data).toString('base64'),
        mediaType,
      })
      if (answer.error !== undefined || answer.hash === undefined) {
        throw new Error(answer.error ?? 'The put gave no hash.')
      }
      return answer.hash
    },
    get: async (hash) => {
      const answer = await ask<Extract<ToTaskProcess, { t: 'bytes-answer' }>>({ t: 'bytes-get', task, hash })
      if (answer.error !== undefined) {
        throw new Error(answer.error)
      }
      return answer.base64 === undefined ? undefined : new Uint8Array(Buffer.from(answer.base64, 'base64'))
    },
  })

  const outcomeOf = async (
    task: number,
    request: TaskRequest,
    secrets: Readonly<Record<string, string>>,
    criteriaMark: string,
    controller: AbortController,
  ): Promise<TaskOutcome> => {
    const { digest, script: name } = request.mark
    let set = sets.get(digest)
    if (set === undefined) {
      set = await load(digest)
      sets.set(set.digest, set)
    }
    const script = set.digest === digest ? set.scripts.find((candidate) => candidate.name === name) : undefined
    if (script === undefined) {
      return { error: `The code of the script ${name} changed before the task ran.` }
    }
    const version = Object.hasOwn(set.digests, name) ? set.digests[name] : undefined
    return runTask(
      script,
      request,
      {
        bytes: bytesOf(task),
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- a project with `DOM` needs it
        fetch: globalThis.fetch as TaskFetch,
        signal: controller.signal,
        secrets,
        model: modelOf(task, criteriaMark),
        progress: (message) => {
          send({ t: 'progress', task, message })
        },
        ...(version === undefined ? {} : { images: { cache, version } }),
      },
      {
        inScript: inLoadedScript,
        targets,
        propMapOf: (componentType) => set.scripts.find((candidate) => candidate.componentType === componentType)?.props,
      },
    )
  }

  const onRun = async (
    task: number,
    request: TaskRequest,
    secrets: Readonly<Record<string, string>>,
    criteriaMark: string,
  ): Promise<void> => {
    const controller = new AbortController()
    controllers.set(task, controller)
    let outcome: TaskOutcome
    try {
      outcome = await outcomeOf(task, request, secrets, criteriaMark, controller)
    } catch (error) {
      outcome = { error: errorText(error) }
    }
    controllers.delete(task)
    send({ t: 'done', task, outcome })
  }

  process.on('message', (message: ToTaskProcess) => {
    switch (message.t) {
      case 'init':
        targets = message.targets
        break
      case 'run':
        // A `run` with no `secrets` adds no value.
        guard?.add({ ...message.secrets })
        void onRun(message.task, message.request, message.secrets, message.criteriaMark ?? 'none')
        break
      case 'stop':
        controllers.get(message.task)?.abort()
        break
      case 'bytes-answer':
      case 'model-answer':
        pending.get(message.request)?.resolve(message)
        pending.delete(message.request)
        break
    }
  })
  process.on('disconnect', () => {
    process.exit(0)
  })
}
