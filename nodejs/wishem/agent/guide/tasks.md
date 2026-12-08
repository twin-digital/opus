# Tasks

A task is an asynchronous handler of a script. A task can call a service on the network, and it returns its writes when it ends. This topic gives `task()`, the context of a task, the run and the end of a task, the network, and the secrets of a task.

## The handler

Mark an asynchronous handler with `task(handler, options?)`. `task` is the one value that a script imports from `@thrashplay/wishem-scripts`:

```text
import { task } from '@thrashplay/wishem-scripts'
```

- A task is the value of a key of the default export, as a handler is. The key is an event of the topic `script-api` or the name of a custom event.
- The update subsystem never calls a task. It marks the task, and a task runner outside the hub runs it. The input that has the mark applies no write of that handler.
- `timeLimit` of `options` is the time that a run can last: an integer of 1 to 3600 seconds. The default is 120 seconds. A value that is not valid throws a `TypeError` when the script loads.
- The `props` are the props of the component as they were at the event. They do not change while the task runs.

## The context of a task

The context of a task has these members:

- `event`, `self`, and the lookups `entity`, `component`, `components`, and `entitiesWith`. They read the model after the input of the mark.
- `ref(name)`: the props of the target of the `component` prop `name`. See the topic `script-api`.
- `bytes.put`: `bytes.put(data, mediaType)` stores the bytes, and gives the content hash. The hash is valid in a `bytes` field when the promise resolves.
- `bytes.get`: `bytes.get(hash)` gives the bytes of a hash, or no value.
- `fetch`: sends an HTTP request. See "The network".
- `signal`: an `AbortSignal`. It aborts when the task is stopped, when the time limit ends, and after a rewind to before the mark. The requests of `fetch` abort with it.
- `progress`: `progress(message)` shows a message of at most 200 characters in the entry of the task. A task sends at most one message each second.
- `secrets`: a frozen object with exactly the secret names that the script declares, and their values. See "The secrets of a task".

The context has no `random`, and no handle on the hub. A task can read the clock and use `Math.random`, because the record holds its result and a replay does not run it again.

## The writes of a task

A task returns its writes as a handler of `script-api` does: the own props, and `through` for a write through a reference. The writes apply as one recorded input, with the rules of the result of a handler, except one: a write `through` of a task result sends `changed` to its target (see "A write through a reference" in the topic `script-api`). A task has no other way to change the model.

A write `through` into a component that is on the path of the task result enters a cycle. The path is the chain of tasks that led to this task, and it holds the task component. No write applies, and the task is `failed` with the text `The write through the reference "<prop>" enters a cycle: <cycle>.` The full text of a chain of tasks comes with #1358.

When a write breaks a rule, no write applies and the task is `failed` with the text of the problem. A task that returns no value, or `undefined`, writes nothing.

## The run of a task

The part `tasks` of the model holds one entry for each component that had a task. The `status` of an entry is one of these:

- `working`: the task runs.
- `idle`: the task ended and its writes applied.
- `failed`: the task ended with an error. The entry holds the text as `error`. An error that the handler throws, a stop, and the time limit end a task with no writes. The texts of a stop and of the time limit are `The task was stopped.` and `The task did not end in <n> seconds.`
- `interrupted`: a rewind or a restart left a task that no runner runs. The text is `The task was interrupted.`

With a chain of tasks (#1358), three facts differ. A target of a refused write gets an entry with the status `idle` and the event `null`. When a task ends and its entry has a pending mark, the pending mark starts at once, so the entry stays `working` with `error` `null`. A task that starts from a pending mark reads the model after the input that starts it.

The rules of a run:

- One task runs for each component at a time. While the entry is `working`, an `update/send` for a task of that component gets the refusal `The task of the component <ID> is working.`
- A task on `start` runs at each start of the workbench and at each start of a product construct.
- A task on `time/advance` runs at each tick. The host prints the warning `the script <name> runs a task at each tick of time/advance`. Use a task on `time/advance` only with a good reason.
- A rewind and a replay run no task again. The record holds the result of each task, so a replay applies it and sends no request.
- The log of the workbench has the lines `wishem: the task <event> of <component> started`, `ended`, and `failed: <error>`.

## The network

A task uses the network only with the `fetch` of its context: `task(async (props, { fetch }) => ...)`.

- `fetch(input, init?)` takes a string or a `URL`. `init` has `method`, `headers`, `body`, and `signal`. `headers` is an object or a list of pairs. `body` is a string, a `Uint8Array`, or a `URLSearchParams`.
- A stop, the time limit, and a rewind abort each request. A `signal` of `init` also aborts its request.
- After the task ends, a call rejects with `The task ended, so it cannot use the network.`

The check knows these web globals, and no others: `Response`, `Headers`, `AbortSignal`, `AbortController`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`. `Response` has `ok`, `status`, `statusText`, `headers`, `url`, `arrayBuffer()`, `json()`, and `text()`. There is no `Buffer`, no `Blob`, no `FormData`, and no `ReadableStream`.

Decode base64 with `atob`. Do not use `Uint8Array.fromBase64`, `toBase64`, or `Temporal` while Node.js 24 is supported. Node.js 24 does not have them.

A script has no global `fetch`. The check refuses it, also as `globalThis.fetch`, with this problem:

```text
fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).
```

A helper function or a helper file gets the `fetch` of the task as an argument of the type `TaskFetch`:

```text
import type { TaskFetch } from '@thrashplay/wishem-scripts'

export const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()
```

The rule has this reason. A global `fetch` of a script on the disk does different things in each host:

- In the script process of the workbench on Node.js 26, the call fails with `ERR_ACCESS_DENIED`. The workbench shows only the line `the script <name> has an asynchronous error: <message>`.
- In a product construct on Node.js 25 or later, and in each process on Node.js 24, the request goes out, the record does not hold it, and a replay sends it again.
- A top-level `await fetch(...)` runs at each load of the script.

## The secrets of a task

A script declares the names of its secrets in its sidecar, in `secrets`. Declare them with `sidecar.secrets` of `writeScript`. `[]` removes them, and a write with no `secrets` keeps them. See the topic `sidecars`. A name is never a value.

- The workbench shows `Needs a key` in the panel of the component type for each declared secret that the secret store does not hold.
- The designer adds the key in the field `Key of <name>` of that panel. Never ask for the value of a key, and never write one into code, a field, a sidecar, or a reply.

### How a task reads a secret

- A task reads the value in `context.secrets`, for example `context.secrets['fake-image']`. The object is frozen and holds only the names that the sidecar of the script declares. A handler that is not a task has no `secrets`.
- The generated type `Handlers` of `<Name>.script.gen.ts` holds the declared names in its type `Secrets`, so the check refuses a name that the sidecar does not declare. Use `satisfies Handlers<'generate'>`, or give the names as the fourth type parameter of `Script`, as the example does. The third parameter of a script with no reference is `Record<string, never>`.
- Each run reads the secret store again. A replaced key works at the next run.
- A task fails before its handler runs with `The secret "<name>" is not in the secret store.` when the store does not hold a declared name. A value of fewer than 8 characters, or with a control character or a line separator, gives `The secret "<name>" has no usable value.`
- A store file that is not correct or that cannot be read also fails the task. The status of the task shows the error, with the path of the store file.
- The workbench uses its own store, for its scripts and for the product construct. `wishem start` and a product build use the store of the user who runs them. A build holds no key. Its `README.txt` gives the place of that store.
- `WISHEM_SECRETS_FILE`, an absolute path, selects a different store file.

### The secret guard

Send a key only to the service that needs it. Wishem guards against a key that leaves a task by accident:

- A task result that holds a key is refused with `The task result holds the value of the secret "<name>". The result is refused.` No write applies.
- A `bytes.put` of bytes or of a media type that holds a key rejects with `The put holds the value of the secret "<name>". The put is refused.` A `bytes.get` of a hash that holds a key rejects with `The get holds the value of the secret "<name>". The get is refused.`
- An error, a progress message, and a line of the terminal show `[secret <name>]` in place of a key.
- The guard checks each key that the task process got since its start, also a key of a different task.

The guard finds the exact text of a key, its URL-encoded text, and its JSON-escaped text. It finds no other form. Base64, a split, or a change of case passes the guard. Do not change the form of a key and then return it, store it, or show it.

The record, the joined state, and the files of the project hold no value of a key.

The guard does not check a request. It does not limit where a task sends a key:

- A task has the full network and can send a value away. On Node.js 24 the permission model does not limit the network. On Node.js 26 a task process has `--allow-net`.
- Code of a designer in a script can ask for each name of the store, and it can read the raw `run` message that carries the values. Wishem does not guard this (#1356).

## Example

This task makes an image with the endpoint of the topic `pixellab`. The field `service` holds the URL of the endpoint.

The sidecar is `{ "componentType": "ct_...", "secrets": ["pixellab"] }`, and the props are `description` (`string`), `service` (`string`), and `image` (`bytes`).

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly description: string | undefined
  readonly service: string | undefined
  readonly image: string | undefined
}

export default {
  generate: task(
    async ({ description, service }, { fetch, secrets, bytes, progress }) => {
      progress('Asking the service')
      const response = await fetch(service ?? '', {
        method: 'POST',
        headers: { authorization: `Bearer ${secrets.pixellab}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          description: description ?? '',
          image_size: { width: 64, height: 64 },
          no_background: true,
        }),
      })
      if (!response.ok) {
        throw new Error(`The service answered ${String(response.status)}.`)
      }
      const { image } = (await response.json()) as { image: { base64: string } }
      const binary = atob(image.base64.slice(image.base64.indexOf(',') + 1))
      const data = new Uint8Array(binary.length)
      for (let index = 0; index < binary.length; index += 1) {
        data[index] = binary.charCodeAt(index)
      }
      return { image: await bytes.put(data, 'image/png') }
    },
    { timeLimit: 300 },
  ),
} satisfies Script<Props, 'generate', Record<string, never>, 'pixellab'>
```

The check gives a wrong prop of a task the error TS2322 for an expression body and TS2345 for a block body. Correct it as any other problem of a check.
