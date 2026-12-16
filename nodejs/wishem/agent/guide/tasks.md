# Tasks

A task is an asynchronous handler of a script. A task can call a service on the network, and it returns its writes when it ends. This topic gives `task()`, the context of a task, the run and the end of a task, the status in a view, a chain of tasks, the network, the secrets of a task, the new assets of a task, and `eachImage`.

## The handler

Mark an asynchronous handler with `task(handler, options?)`. `task` and `stage` are the values that a script imports from `@thrashplay/wishem-scripts`. For `stage`, see the topic `stage-types`. Import `task` as follows:

```text
import { task } from '@thrashplay/wishem-scripts'
```

- A task is the value of a key of the default export, as a handler is. The key is an event of the topic `script-api` or the name of a custom event.
- The update subsystem never calls a task. It marks the task, and a task runner outside the hub runs it. The input that has the mark applies no write of that handler.
- `timeLimit` of `options` is the time that a run can last: an integer of 1 to 3600 seconds. The default is 120 seconds. A value that is not valid throws a `TypeError` when the script loads.
- The `props` are the props of the component as they were at the event. They do not change while the task runs.

Use the option `partial` of `options` for a task that can give a part of its result, for example some of the pictures that it asked for. With `{ partial: true }`, a stop and the time limit abort the signal of the context, and the handler then has 10 seconds to return. The writes of a result that the handler returns in that time apply. Read `signal.aborted` between two requests, and return what the task has. With nothing to keep, throw an error. A stage made with `stage` of the topic `stage-types` has `partial`.

## The context of a task

The context of a task has these members:

- `event`, `self`, and the lookups `entity`, `component`, `components`, `entitiesWith`, and `assetComponent`. They read the model after the input of the mark. For a task from a pending mark, see "Pending marks".
- `ref(name)`: the props of the target of the `component` prop `name`. See the topic `script-api`.
- `bytes.put`: `bytes.put(data, mediaType)` stores the bytes, and gives the content hash. The hash is valid in a `bytes` field when the promise resolves.
- `bytes.get`: `bytes.get(hash)` gives the bytes of a hash, or no value.
- `fetch`: sends an HTTP request. See "The network".
- `signal`: an `AbortSignal`. It aborts when the task is stopped, when the time limit ends, and after a rewind to before the input that started the task. The requests of `fetch` abort with it.
- `progress`: `progress(message)` shows a message of at most 200 characters in the entry of the task. A task sends at most one message each second.
- `secrets`: a frozen object with exactly the secret names that the script declares, and their values. See "The secrets of a task".
- `newId`: `newId('asset')` or `newId('component')` gives a new ID for an asset or a component of `newAssets`. A pure handler has no `newId`. See "New assets".
- `eachImage`: `eachImage(items, fn, options?)` runs `fn` on each image of a list, with a cache. See "eachImage".

The context has no `random`, and no handle on the hub. A task can read the clock and use `Math.random`, because the record holds its result and a replay does not run it again.

## The writes of a task

A task returns its writes as a handler of `script-api` does: the own props, and `through` for a write through a reference. A task can also return new assets in `newAssets`. The writes apply as one recorded input, with the rules of the result of a handler. A task has no other way to change the model.

The writes of a task result differ from the writes of a pure handler:

- A write `through` sends `changed` to its target (see "A write through a reference" in the topic `script-api`).
- A write `through` can enter a cycle (see "A chain of tasks").
- A write that breaks a rule makes no fault, and the time does not pause.
- Only a task result can hold `newAssets`, which adds assets (see "New assets").

When a write breaks a rule, no write applies and the task is `failed` with the text of the problem. A task that returns no value, or `undefined`, writes nothing.

A value `undefined` of an own prop, or of a name of `through`, in a task result clears the field, as in the result of a pure handler. This holds also through a reference. A `null` at these places fails the task with `The value of the prop "<name>" is not a prop value.` for an own prop, or `The value of "through.<prop>.<name>" is not a prop value.` for a name of `through`.

## The run of a task

The part `tasks` of the model holds one entry for each component that had a task. The `status` of an entry is one of these:

- `working`: the task runs.
- `idle`: the task ended and its writes applied.
- `failed`: the task ended with an error. The entry holds the text as `error`. An error that the handler throws, a stop, and the time limit end a task with no writes. The texts of a stop and of the time limit are `The task was stopped.` and `The task did not end in <n> seconds.`
- `interrupted`: a rewind or a restart left a task that no runner runs. The text is `The task was interrupted.`

A stop and the time limit of a task with the option `partial` do not end the task at once. The entry stays `working` for at most 10 seconds, and a second stop gets the refusal `The task of the component <ID> is stopping.` A result in that time makes the entry `idle`. An error, or no result in that time, makes it `failed` with the text of the stop or of the time limit. A rewind that ends the run in that time makes it `interrupted`.

The rules of a run:

- One task runs for each component at a time. While the entry is `working`, an `update/send` for a task of that component gets the refusal `The task of the component <ID> is working.`
- A task on `start` runs at each start of the workbench and at each start of a product construct.
- A task on `time/advance` runs at each tick. The host prints the warning `the script <name> runs a task at each tick of time/advance`. Use a task on `time/advance` only with a good reason.
- A rewind and a replay run no task again. The record holds the result of each task, so a replay applies it and sends no request.
- The log of the workbench has the lines `wishem: the task <event> of <component> started`, `ended`, and `failed: <error>`.

## The status in a view

A React view reads and stops a task with the prop `wishem`:

- `wishem.task` is the `TaskView` of the component of the view.
- `wishem.stopTask()` stops the task of the component of the view.
- `wishem.taskOf(component)` gives the `TaskView` of the component with that ID.

A view of the workbench can show a `TaskView` with `TaskStatus` of `@thrashplay/wishem-ui`. Give it the prop `task`. With the prop `onStop`, for example `wishem.stopTask`, it has a button `Stop` while the task works.

See the topic `view-api` for the fields of a `TaskView` and for the code of a view. See the topic `renderers` for a PixiJS view and a Godot view.

### Out of date

- A successful result records the props that it was made from. These are the props of the task, without the props that the result writes on its own component.
- A change of one of these props makes the component out of date (`outOfDate` is `true`) until the next successful result. `outOfDate` is also `false` when each of these props again has the value that the result was made from.
- A run that fails keeps the recorded props and `outOfDate`. An interrupted run also keeps them.
- The workbench keeps the field IDs of these props and a hash of their values in `.wishem/tasks.json` of its model folder, so `outOfDate` stays across a restart. The file holds no status.
- A product construct starts with no status.

## A chain of tasks

A task result can start a task of a different component. That task can start a further task.

- A write `through` of a task result sends `changed` to each started, enabled target whose fields it changed, with the names of the changed props. The target is in the same model as the task: a write of the workbench into the product sends no `changed`.
- The component of the task gets no `changed` from its own result.
- A write `through` of a pure handler sends no `changed`.
- A write of the value that a field holds sends no `changed`.

### The path and a cycle

The `path` of a task is the list of the components from the first input to this task. A task that starts from the `changed` of a task result has the path of that result and then its own component.

A write `through` that changes a field of a component on the path is refused with `The write through the reference "<prop>" enters a cycle: <cycle>.` No write of the result applies, the task is `failed`, and `cycle` of its entry is the path and the target. Only a write that changes a field of a component on the path enters a cycle. A write of the value that the field holds is not refused.

The target of a refused write keeps its status and gets the same `cycle`. A target with no entry gets one with the status `idle` and the event `null`. A view reads the list with `wishem.task.cycle` or `wishem.taskOf`. The next task of a component sets its `cycle` to `null`, but a task from a pending mark keeps `cycle`.

### Pending marks

A `changed` from a task result to a task handler of a `working` component waits in `pending` of its entry, as a pending mark.

- When the task ends with a result, an error, a write problem, or a cycle, the first pending mark starts in the same input. The entry stays `working` with `error` `null`.
- The new task has the event and the props of its pending mark. Its lookups read the model after the input that starts it.
- A stop, an interrupt, and a fault that the construct holds when the result comes empty the pending marks, and no task starts.
- A rewind that ends the run also drops them.
- A fault that a handler of a target makes in the same input also empties `pending`, and the entry is then `idle`, not `failed`. The writes of the result stay. At the resume, the `changed` of the target starts a new path.

Two paths to one component run it two times. A chain has no depth limit, because a path never holds a component two times.

### The warning of the validation

The validation gives the warning `<thing> refers to the component "<via>", and the component references make a cycle: <cycle>` when `component` references make a cycle. It is not an error, because a reference can be only for reads.

## The network

A task uses the network only with the `fetch` of its context: `task(async (props, { fetch }) => ...)`.

- `fetch(input, init?)` takes a string or a `URL`. `init` has `method`, `headers`, `body`, and `signal`. `headers` is an object or a list of pairs. `body` is a string, a `Uint8Array`, or a `URLSearchParams`.
- A stop, the time limit, and a rewind that ends the run abort each request. A `signal` of `init` also aborts its request.
- After the task ends, a call rejects with `The task ended, so it cannot use the network.`

The check knows these web globals, and no others: `Response`, `Headers`, `AbortSignal`, `AbortController`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`. `Response` has `ok`, `status`, `statusText`, `headers`, `url`, `arrayBuffer()`, `json()`, and `text()`. There is no `Buffer`, no `Blob`, no `FormData`, and no `ReadableStream`.

Decode base64 with `atob`. Do not use `Uint8Array.fromBase64`, `toBase64`, or `Temporal` while Node.js 24 is supported. Node.js 24 does not have them.

A script has no global `fetch`. The check refuses it in each script file and in each file of the folder that the script loads, also as `globalThis.fetch`, with this problem:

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

In the workbench, a task of a script with a secret starts only from an event that a person sends: a custom name of `update/send` from the page or from a wish. An `update/send` of a different source gets the refusal `The script <name> uses a secret. Only an action of a person starts its task.` Each other event, for example `start`, `changed`, and `time/advance`, starts no such task: the handler does not run, and the construct gets no fault.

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

## eachImage

Only the context of a task has `eachImage`. It runs a function on each image of an `image-list` value, with a cache:

```text
eachImage(items, fn, options?)
```

- `items`: the list of an `image-list` prop. `undefined` is the same as `[]`.
- `fn(image)`: gets only the bytes of one item. It can be `async`.
- `options.mediaType`: the media type of each new image. The default is `image/png`.

`fn` gives an object with these optional members:

- `image`: the bytes of a new image, a `Uint8Array`. The item gets the hash of these bytes.
- `notes`: notes to add. A note replaces the input note of the same name.
- `drop`: the reason to drop the item. The item keeps its image and gets the note `dropped` with the reason.

`{}` keeps the item as it is. Do not give both `image` and `drop`.

The result is a new list in the order of `items`. `eachImage` works on one item at a time, in order. An input item with the note `dropped` goes into the result with no change and no call of `fn`.

### The errors

`eachImage` rejects, and the task fails with the text:

- `The function of eachImage gave a value that is not an object.`
- `The image of a result of eachImage is not a Uint8Array.`
- `The drop of a result of eachImage is not a text.` (`drop` is a string of at least one character.)
- `A result of eachImage gives image or drop, not both.`
- `The note "dropped" is reserved. Give drop to drop an image.`
- `The note "<name>" of a result of eachImage is not a string, a number, or a boolean.`
- `The bytes of the image <hash> are not in the store.`
- `The task was stopped.` (The signal of the task aborted before the next item.)

An error that `fn` throws, or a rejection of `bytes.put`, also rejects `eachImage`. The cache does not keep the failed item.

### The cache

A task process keeps the results of `fn` in a cache. The key of a result holds these parts:

- The name of the script, and the digest of its file, its sidecar, and the helper files of its folder.
- The event of the task.
- The position of the `eachImage` call in the run.
- The media type.
- The hash of the input image.
- The name and the value of each prop that is not an `image-list` field or a `component` field. These props are the option fields.

For an item in the cache, `eachImage` does not get the image, does not call `fn`, and does not decode the image.

The cache lives only as long as its task process. It is empty after a restart of the workbench and after the task process ends. A new version of a package needs a restart. The cache holds at most 4096 results and 64 MiB of images, and removes the least recently used first. A product build has no cache.

A rewind and a replay run no task. A replay uses the recorded task results and not the cache.

### The rule for fn

The result of `fn` must depend only on the image and the option fields. `fn` must not read `ref`, the event values, a secret, the clock, or `Math.random`. The cache cannot see such a value, so a change of the value does not change the result.

This rule is stricter than the rule of a task. A task can read the clock and use `Math.random`, because the record holds its result. `fn` cannot, because a hit gives the stored result again.

### The line of a run

The workbench prints this line when a run that called `eachImage` succeeds:

```text
wishem: the task <event> of <component> ended (eachImage: <run> run, <cached> from the cache)
```

`<run>` is the number of calls of `fn`. `<cached>` is the number of items from the cache. The model does not hold these counts.

## New assets

A task adds assets with the key `newAssets` of its result. The value is a list of new assets.

- An asset is `{ id, product?, enabled?, components }`. A component is `{ id, type, enabled?, fields }`.
- `type` is the ID of a component type. The keys of `fields` are field IDs, not prop names.
- Make each `id` with `newId` of the context.
- An asset goes to the end of the assets of the model of the task. With `product: true`, it goes to the end of the assets of the product. Only a task of a workbench with a product can use `product: true`.
- The model that gets the asset must define the component type of each component.
- The new assets apply first, in the order of the list, then the own props, and then `through`. Thus the same result can refer to a new asset or a new component by its ID, in its own props and in `through`.
- A new component gets no event.

An asset that breaks a rule fails the task, and no write of the result applies. The error is the text of the refusal of the store, or one of these texts:

- `The value of "newAssets" is not a list.`
- `The item <index> of "newAssets" is not an asset: it needs a string "id" and a list "components".`
- `The component <index> of the new asset <id> needs a string "id", a string "type", and an object "fields".`
- `The ID <id> of a new asset or component is already in use.`
- `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`

The record holds the result with its IDs. A rewind and a replay add the same assets with the same IDs. They run no task and make no new ID.

This task of a workbench gets an image from a service. It keeps the image as a candidate asset of the workbench, and it adds an asset to the product. It then points `target` to the new component of the product, and writes the image through that reference.

The sidecar is `{ "componentType": "ct_..." }`, and the props are:

- `prompt` and `service` (`string`).
- `target` (`component`): it requires `bytes` of the type `bytes` that accepts `image/*`.
- `outputs` (`asset-list`) and `picked` (`asset`).

`IMAGE` is a component type that the workbench and the product define. `IMAGE_BYTES` is its field `bytes`. Use the IDs of your project.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Script } from '@thrashplay/wishem-scripts'

const IMAGE = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE_BYTES = 'fld_11111111-1111-4111-8111-111111111111'

interface Props {
  readonly prompt: string | undefined
  readonly service: string | undefined
  readonly target: string | undefined
  readonly outputs: readonly string[] | undefined
  readonly picked: string | undefined
}

interface Refs {
  readonly target: { readonly bytes: string | undefined }
}

export default {
  generate: task(async ({ prompt, service, outputs }, { fetch, bytes, newId }) => {
    const response = await fetch(service ?? '', { method: 'POST', body: prompt ?? '' })
    if (!response.ok) {
      throw new Error(`The service answered ${String(response.status)}.`)
    }
    const hash = await bytes.put(new Uint8Array(await response.arrayBuffer()), 'image/png')
    const candidate = {
      id: newId('asset'),
      components: [{ id: newId('component'), type: IMAGE, fields: { [IMAGE_BYTES]: hash } }],
    }
    const part = { id: newId('component'), type: IMAGE, fields: {} }
    const product = { id: newId('asset'), product: true, components: [part] }
    return {
      newAssets: [candidate, product],
      outputs: [...(outputs ?? []), candidate.id],
      picked: candidate.id,
      target: part.id,
      through: { target: { bytes: hash } },
    }
  }),
} satisfies Script<Props, 'generate', Refs>
```
