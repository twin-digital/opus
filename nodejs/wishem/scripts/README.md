# @thrashplay/wishem-scripts

The contract of a Wishem script. The package holds the types of a script, the check of the scripts of a folder, the lookups of the context of a handler, and `random`. The root entry uses no Node.js API. The test `no-node-types.test.ts` fails when a source file of the root entry uses a Node.js module or global.

The package is private. It depends on `@thrashplay/wishem-core` and `fast-png`.

## The files of a script

A script is two files in one folder:

- `<Name>.ts`: the code file. Its default export is an object of handlers.
- `<Name>.script.json`: the sidecar. It holds the `componentType` (the ID of one component type) and the prop map `props`.

A sidecar with no code file is an error. A `.ts` file with no sidecar, a file that ends with `.script.gen.ts`, and a file that ends with `.test.ts` are not scripts. A component type has one script or none.

A code file name follows the rule `isCodeFileName('scripts', name)` of `@thrashplay/wishem-core`. A helper file is a regular file of the folder with a code file name that is not the code file or the sidecar of a script. For example, `colors.ts`, `colors.gen.ts`, and `table.json` are helper files. A generated file (`.script.gen.ts`), a test file (`.test.ts`), a swap or backup file of an editor (`Count.ts~`, `.Count.ts.swp`, `4913`), and each other file with no code file name are not helper files and have no effect. A code file imports a helper file of the folder. A file in a sub-folder is not a helper file: a change of it changes no digest, so it needs a Stop and a Run.

## The sidecar

```json
{
  "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }
}
```

The prop map maps the name of each prop to the ID of a field. Each name matches `^[A-Za-z][A-Za-z0-9]*$`. The names `through` and `newAssets` are reserved: a prop map that holds one of them is an error (for example `<file>: the prop map has the reserved name "through"`). `parseScriptSidecar(file, value)` returns the sidecar, or throws a `ScriptError` that starts with the name of the file.

### The secrets

The key `secrets` is optional. It holds a list of 1 to 16 secret names, each name one time:

```json
{ "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d", "props": {}, "secrets": ["retro-diffusion"] }
```

A secret name matches `^[a-z0-9][a-z0-9-]{0,63}$`: 1 to 64 characters, each a lowercase letter, a number, or `-`, with no `-` first. `secretNameProblem` of `@thrashplay/wishem-core` checks a name. A sidecar with no `secrets` declares no secret. `LoadedScript.secrets` gives the names in the order of the sidecar, and has no value when the sidecar declares none.

`parseSecretNames(file, sidecar)` returns `{ names, problem? }`. `MAX_SECRETS` is 16. `parseScriptSidecar` throws a `ScriptError` with the problem. Each text starts with the name of the file:

- `<file>: the entry "secrets" is not a list of 1 to 16 secret names`
- `<file>: the secret name "Retro_Diffusion" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`
- `<file>: a secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`
- `<file>: the secret "retro-diffusion" is in the list two times`

### The stage type

The key `stage` is optional. It marks the script as the script of a stage type (see "The stages"):

```json
{ "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d", "props": {}, "stage": { "each": true } }
```

| Key          | Value                                                                                  |
| ------------ | -------------------------------------------------------------------------------------- |
| `cost`       | A number from 0: the price of one run in US dollars.                                   |
| `each`       | A boolean: the stage works on each picture alone.                                      |
| `state`      | A list of prop names that hold state and that are not settings.                        |
| `references` | A list of prop names of the `image-list` settings that hold reference pictures.        |
| `from`       | A text: the stage type of Wishem that a derived type comes from.                       |
| `action`     | A text of at most 24 characters: the label of the run button of a stage with a secret. |

Each key is optional. A stage costs money when the sidecar of its script has a secret. `cost` does not decide this.

`parseScriptSidecar` ignores other keys of `stage`. `ScriptSidecar.stage` and `LoadedScript.stage` give the value. `checkScripts` fails for a script with the key `stage` whose handler `run` is not a task: `<name>: the script of a stage type is made with stage()`. Each problem of the key starts with the name of the file:

- `<file>: the entry "stage" is not an object`
- `<file>: the entry "stage.run" is not an entry of "stage"`
- `<file>: the entry "stage.cost" is not a number from 0`
- `<file>: the entry "stage.each" is not true or false`
- `<file>: the entry "stage.state" is not a list of prop names` (also for `references`)
- `<file>: the entry "stage.state" names "pushed", which is not a prop` (also for `references`)
- `<file>: the entry "stage.from" is not a text`
- `<file>: the entry "stage.action" is not a text of at most 24 characters`

### The stored wish and the code mark

A sidecar can hold two more keys. The load of a script ignores both.

```json
{
  "wish": { "text": "Change the color at each tick: blue, red, green, then yellow.", "by": "designer" },
  "wishCode": "fnv1a64-72196dd74696f764"
}
```

The root entry has no Node.js API and gives these exports:

- `StoredWish` and `WishAuthor` (`designer` or `agent`): the types of the key `wish`.
- `STORED_WISH_LIMIT`: 20000, the most characters of the text of a stored wish.
- `parseStoredWish(file, sidecar)`: returns `{ wish }`, `{}` for a sidecar with no key `wish`, or `{ problem }` (`The stored wish of <file> is not correct.`).
- `codeMark(text)`: `fnv1a64-` and 16 lowercase hexadecimal digits of the 64-bit FNV-1a hash of the UTF-8 bytes of the text. The mark is for identity, not for security.
- `wishCodeMark(wish, code)`: the `codeMark` of the wish text (empty with no wish), U+0000, and the code text. The key `wishCode` holds this mark.

## The handlers

The default export has one handler for each event that the script uses:

```ts
type Handler<Props, Refs> = (
  props: Readonly<Props>,
  context: ScriptContext<Event, Refs>,
) => HandlerResult<Props, Refs> | undefined
```

The first argument holds one key for each name of the prop map. The value is the value of the field, or `undefined` when the field has no value. A reference field gives the ID of an entity. A reference list gives a list of IDs. The props and the context are frozen.

A handler returns the props that it changes, or `undefined`. A key of a different name is an error. The result is an object of any class. A result is an object when the built-in `Object.prototype.toString` gives `[object Object]`. An array, a `Map`, a `Date`, an `Error`, a `RegExp`, a function, and an object with another `Symbol.toStringTag` (a module namespace, for example) are faults with the message "The handler gives no object." A `Map` with the tag `Object` is accepted. A value of `undefined` clears the field. A handler is synchronous. A handler that returns a promise (also an `async` function) is a fault with the message "The handler gives a promise."

The key `through` of the result holds the writes into the targets of the `component` props: `{ color: '#fff', through: { target: { image: 'sha256-…' } } }`. Each key of `through` is a `component` prop. Each key of its value is a name of the requirement of that field. A result with no write leaves the key `through` out. `through: undefined` is a fault: `The value of "through" is not an object.`

A handler is a pure function (rule R4). A script keeps no state at module level and does not use `Math.random` or `Date.now`, because a replay then gives a different result. Use `random()` of the context and the fields of the component. A reload loads the module again, so state at module level is lost at each reload.

A key of the default export is the name of an event or a custom name (see "The custom names"). `checkScripts` fails when a value is not a function, and when a key is neither an event name nor a correct custom name.

## The events

| Event          | `event`                                           |
| -------------- | ------------------------------------------------- |
| `time/advance` | `{ type, ms, ticks, now }`                        |
| `start`        | `{ type }`                                        |
| `enable`       | `{ type }`                                        |
| `disable`      | `{ type }`                                        |
| `changed`      | `{ type, props }`: the names of the changed props |
| `reload`       | `{ type }`                                        |

`SCRIPT_EVENTS` lists the names in this order.

`reload` goes to each live component of a type whose script changed, after the code of the script is loaded again. A reload does not send `start`. A handler of `reload` must give the same result for each number of reloads.

## The custom names

A script can have a handler for a custom name. A view sends the name with `wishem.send`, which sends the input `update/send` (`SEND_INPUT`). Its payload is `SendPayload`: `{ component, name, values }`, where `values` is optional. The event of the handler is `CustomEvent`: `{ type: name, values }`. For a payload with no `values`, `values` is an empty object. See "The values of a custom event".

A custom name starts with a lowercase letter. It has lowercase letters and digits, with single hyphens between them (`generate`, `reset-title`, `step-2`). It is not an event name. `isCustomEventName(name)` gives `true` for a name of this form, and `false` for each other text. `checkScripts` fails for a handler name that is not correct:

```
Count.ts: the handler name "Reset_Title" is not correct. A custom name has lowercase letters, digits, and hyphens.
```

`Script<Props, Custom>` types the handlers. `Custom` is the union of the custom names. A key that `Custom` does not list is a type error.

```ts
import type { Script } from '@thrashplay/wishem-scripts'

const script: Script<{ title: string | undefined }, 'reset-title'> = {
  'reset-title': () => ({ title: 'Wishem' }),
}
```

### The values of a custom event

`values` (`EventValues`) is a plain object. Each value (`EventValue`) is a number, a text, or a boolean. A handler narrows a value before it uses it:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

const script: Script<{ moveX: number | undefined }, 'move'> = {
  move: (_props, context) => {
    const { x } = context.event.values
    return typeof x === 'number' ? { moveX: x } : undefined
  },
}

export default script
```

`eventValuesProblem(values)` gives no value for correct values, else `{ message, path }`. The path starts with `values`. The limits are in `EVENT_VALUE_LIMITS`:

| Limit        | Number | Applies to                                                       |
| ------------ | ------ | ---------------------------------------------------------------- |
| `keys`       | 16     | The number of values.                                            |
| `keyLength`  | 32     | A name. A name has letters and digits, and starts with a letter. |
| `textLength` | 256    | `text.length` (UTF-16 code units) of a text.                     |
| `maxBytes`   | 2048   | The UTF-8 bytes of `JSON.stringify(values)`.                     |

A number must be finite.

## The tasks

A task is an asynchronous handler. `task(handler, options?)` marks it. The update subsystem never calls a task. A task runner runs it and writes its result.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Generator.script.gen.ts'

export default {
  generate: task(
    async (props, { bytes, fetch, progress }) => {
      progress('Start')
      const data = new Uint8Array(await (await fetch('https://example.com/a.png')).arrayBuffer())
      return { image: await bytes.put(data, 'image/png') }
    },
    { timeLimit: 300 },
  ),
} satisfies Handlers<'generate'>
```

- `timeLimit`: the seconds that a run can last. An integer from 1 to 3600. The default is 120. Another value throws a `TypeError` (`The time limit of a task is an integer from 1 to 3600 seconds.`) when the code file loads.
- `TASK_MARK`: `Symbol.for('wishem.task')`. The mark of a task is a property with this key. It holds the frozen options `{ timeLimit }`. A copy of the package that a bundle holds makes the same mark as the copy of the loader.
- `STAGE_MARK`: `Symbol.for('wishem.stage')`. `stage()` sets this mark on its `run` task. `task()` does not set it. The type of the task of `stage()` has the same brand.
- `isTask(value)`: `true` for a function with a correct mark. `taskOptions(value)` gives the options, or `undefined`.
- `taskNames(script)`: the names of the task handlers of a loaded script.
- `taskWarnings(scripts)`: one line for each script with a task on `time/advance`: `the script <name> runs a task at each tick of time/advance`.
- `Task`, `TaskHandler`, `TaskContext`, `TaskBytes`, `TaskFetch`, `TaskRequestInit`, `TaskResponse`, `TaskOptions`, `TaskSignal`, `EachImage`, `EachImageOptions`, `ImageListItem`, and `ImageResult`: the types. The context of a task has the lookups (but `bytes` is `TaskBytes`), `event`, `self`, `sidecar`, `ref`, `fetch`, `signal`, `progress(message)`, `secrets`, `newId`, and `eachImage` (see "The images of a list"). `TaskSignal` is the global `AbortSignal` in a project that declares it (the library `DOM`, or `@types/node`). Else it is `{ readonly aborted: boolean }`.
- `Script` and the generated `Handlers` accept `Handler | Task` for each key.
- A task uses the network with `context.fetch` (`TaskFetch`). The input is a string or a `URL`. The options are `TaskRequestInit`: `method`, `headers`, `body`, and `signal`. The result is a promise of `TaskResponse`: the global `Response` in a project that declares it, else an object with `ok`, `status`, `statusText`, `url`, `arrayBuffer()`, `json()`, and `text()`. A stop, the time limit, a rewind that ends the run, and the `signal` of the call abort the request. After the task ends, a call rejects and sends no request. A pure handler has no `fetch`.
- A helper file that sends a request gets the `fetch` of the task as a parameter of the type `TaskFetch`.
- `context.sidecar` holds `props` (the prop names of the sidecar of the script) and `stage` (its key `stage`, when it has one). `runTask` sets it. A pure handler has no `sidecar`.
- `context.secrets` holds the values of the secrets that the sidecar of the script declares, by name. It is a frozen object. A script with no declared secret gets an empty object. A pure handler has no `secrets`.
- The type parameter `S` (default `never`) is the last parameter of `TaskContext`, `TaskHandler`, `Task`, `task`, and `Script`. It is the union of the declared names. `context.secrets` has the type `Readonly<Record<S, string>>`, so a name that the sidecar does not declare is a type error. For a sidecar with secrets, the generated `Handlers` passes `Secrets` to `Script`: `Script<Props, Custom, Refs, Secrets>`.

`checkScripts` keeps the task as the handler of its key. `LoadedScript` has no new field.

A script file, or a helper file of the same load, that imports `@thrashplay/wishem-scripts` gets the root entry of the loader. A resolve hook does this when `readScriptSources` runs. The folder of the project needs no `node_modules` and no dependency on the package for this import.

### The result of a task

A task returns `TaskResult<Props, Refs>` or no value. `TaskResult` is `HandlerResult` with the optional key `newAssets`, a list of new assets. The result of a pure handler has no `newAssets`.

```ts
generate: task(async (props, { bytes, newId }) => {
  const hash = await bytes.put(data, 'image/png')
  const id = newId('asset')
  return {
    newAssets: [{ id, components: [{ id: newId('component'), type: IMAGE, fields: { [F_IMAGE]: hash } }] }],
  }
})
```

- `ResultAsset` is `{ id, product?, enabled?, components }`. `product: true` puts the asset into the product. Only a task of a workbench with a product can use it.
- `ResultAssetComponent` is `{ id, type, enabled?, fields }`. The keys of `fields` are field IDs.
- `context.newId(kind)` gives a new ID. `kind` is `'asset'` or `'component'`. A pure handler has no `newId`.
- The result refers to a new asset or component by its ID, in its props and in `through`.

### The images of a list

`context.eachImage(items, fn, options?)` applies `fn` to each image of an `image-list` value and gives the new list. A pure handler has no `eachImage`.

```ts
changed: task(async ({ images }, { eachImage }) => ({
  through: {
    target: {
      images: await eachImage(images, (image) =>
        image.byteLength > 100_000 ? { drop: 'too large' } : { notes: { size: image.byteLength } },
      ),
    },
  },
}))
```

- `items`: a list of `ImageListItem` (`{ image, candidate?, notes }`), or `undefined`, which is the same as `[]`. `ImageListItem` is the item type of the generated `Props` of an `image-list` field.
- `fn(image)` gets the bytes of one item. It can be `async`. It gives an `ImageResult`: `image` (the bytes of a new image), `notes` (notes to add), and `drop` (the reason to drop the item). `{}` keeps the item.
- `options.mediaType`: the media type of each new image. The default is `image/png`.
- The result has the order of `items`. Each item keeps `candidate`. A note of the result replaces the input note of the same name. With `drop`, the item keeps its image and gets the note `dropped` with the reason. With `image`, the item gets the hash of the new bytes.
- An input item with the note `dropped` goes into the result with no change and no call of `fn`.
- `eachImage` works on one item at a time, in order.

`eachImage` rejects with a `TypeError` for these results of `fn`:

| Result                                                           | Text                                                                                  |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| not an object                                                    | `The function of eachImage gave a value that is not an object.`                       |
| `image` that is not a `Uint8Array`                               | `The image of a result of eachImage is not a Uint8Array.`                             |
| `drop` that is not a string of at least one character            | `The drop of a result of eachImage is not a text.`                                    |
| both `image` and `drop`                                          | `A result of eachImage gives image or drop, not both.`                                |
| `notes` that is not a plain object                               | `The notes of a result of eachImage are not an object.`                               |
| a note with the name `dropped`                                   | `The note "dropped" is reserved. Give drop to drop an image.`                         |
| a note value that is not a string, a finite number, or a boolean | `The note "<name>" of a result of eachImage is not a string, a number, or a boolean.` |

It also rejects with `The bytes of the image <hash> are not in the store.`, with `The task was stopped.` before the next item of a stopped task, and with the error of `fn` or of `bytes.put`.

A task process can keep the results of `eachImage` in a cache. For an item in the cache, `eachImage` does not call `fn`. The key of the cache holds the script, its digest, the event, the position of the call in the run, the media type, the image, and each prop that is not an `image-list` or a `component` field. Thus the result of `fn` must depend only on the image and these props. `fn` must not read `ref`, the event values, a secret, the clock, or `Math.random`.

## The stages

`stage(make, options?)` makes the script of a stage type: one task for the custom event `run`. No other event starts a run. `options` are the options of `task`.

```ts
import { stage } from '@thrashplay/wishem-scripts'

export default stage(async ({ input }, { bytes, png }) => ({
  pictures: await Promise.all(
    input.map(async ({ image }) => {
      const data = await bytes.get(image)
      if (data === undefined) {
        throw new Error('The picture is missing.')
      }
      return { image: png.encode(png.decode(data)) }
    }),
  ),
}))
```

A stage type has the standard fields (`STAGE_FIELDS`): `name`, `input`, `output`, `runs`, `run`, `made`, `taken`, `problem`, and `spent`.

`make` gets the request and the context:

- `input` and `runs`: pictures (`StagePicture`: `image`, `notes`, and `label`). A picture of `runs` with the notes `run` and `number` has the label `<name> <run>.<number>`. A picture of `input` has no label.
- `settings`: each prop that is not a standard field.
- `values`: the values of the event.
- `run`: the number of this run, from 1.
- `add`: `true` for a run that adds to the output. For a stage with `each` `true`, `input` then holds only the new pictures.
- The context: `self`, the lookups (but not `bytes(hash)`), `ref`, `bytes`, `fetch`, `secrets`, `signal`, `progress(message)`, and `png`. `png.decode` gives the width, the height, and the RGBA data of a PNG picture, 8 bits for each channel. It throws `The picture is not a PNG file.` for other bytes. `png.encode` gives the bytes of a PNG picture.

`make` returns:

- `pictures`: new bytes (with `mediaType`, default `image/png`), or the hash of a picture of `input` or `runs`. Another hash fails the run: `The picture <hash> is not a picture of this stage.`
- `dropped`: input pictures that stay out of the output, each with a `reason`. `runs` holds each one with the note `dropped`.
- `failed`: the hashes of the input pictures that this run did not handle. `taken` leaves them out, and thus the next run of a stage with `each` `true` gives them to `make` again. A hash that is not in `input` of the request fails the run: `The picture <hash> is not a picture of this stage.`
- `renote`: when `true`, the notes of `make` replace the notes of a picture that `runs` holds. The reserved notes stay.
- `problem`, `spent` (US dollars), `write` (settings and state), and `through`. A value `null` in `write` or `through` clears the field.

The run writes `output`, `runs`, `run`, `made`, `taken` (the full input, less `failed`), and `problem` (cleared with no problem). It adds `spent` to the field `spent`. A hash that `runs` holds keeps its item and its label (with `renote`, it gets the notes of `make` and keeps its reserved notes). Each other picture gets the notes of `make`, `run`, and `number`. `output` holds each hash one time, at its first place. The run clears the note `dropped` of an item that it puts into `output`.

The handler reads the prop names, the key `stage`, and the code hash from `context.sidecar`. With no key `stage`, the handler reads the key as `{}`. A run with no `context.sidecar` fails: `The script has no key stage in its sidecar.`

A run replaces the output or adds to it:

- A run of a stage with no `each` and the event value `add` `true` adds: `output` is the old output and then the pictures of the run.
- A run of a stage with `each` `true` adds when the settings part and the code part of the field `made` are the parts of the source hash and `input` holds each picture of `taken`. `make` then gets only the pictures of `input` that `taken` does not hold. The event value `add` does not change a run of a stage with `each` `true`.
- Each other run replaces: `make` gets the full input, and `output` is the pictures of the run.

Each name of `RESERVED_NOTES` has one meaning for each stage type. The pipeline writes the names of `PIPELINE_NOTES`: `run`, `number`, `picked`, `dropped`, `name`, `follows`, and `source`. A note of `make` with one of these names fails the run: `The note "run" is reserved.` `make` can give the notes `prompt` (the text that made the picture), `references` (the names of the references, with commas), `from` (the labels of the pictures that it came from), and `price` (US dollars, a number). A failed run writes no field.

`stageMark(props, state?, code?)` gives the source hash of a stage: the mark of its settings, `/`, the mark of the hashes of `input`, `/`, and the code hash of its script. The names of `state` are not settings. The first two parts are each a `codeMark`. As `made`, the run writes `stageMark` of each prop name of the sidecar, with `null` for no value, with the `state` of the sidecar and the code hash. The props are the props after the writes of `write`.

`codeHash(files, script)` gives the code hash of a script: the `codeMark` of the names and the texts of its code file, its sidecar, and each helper file of the folder. `files` holds the text of each file of the folder by its name. `LoadedScript.code` holds the code hash that the loader computes. It is empty for a script that a bundle or a test gives.

## The context

The context of a pure handler holds `event`, `self`, `random`, `ref`, and six lookups. For the context of a task, see "The tasks".

- `self`: `{ component, entity, componentType }` of the component of the handler.
- `random()`: a number from 0 to less than 1. The sequence depends only on the sequence number of the input and the ID of the component. A replay and a rewind give the same values for the same input. A new input gets a new sequence number. For example, a `Step` after a `Step back` gets a new sequence number, and can give different values.
- `ref(name)`: the props of the target of the `component` prop `name`, by the names of the requirement, or `undefined` when the field has no value or the reference is not valid.
- `entity(id)`: the entity with the flag `enabled` and its components, or `undefined`.
- `component(id)`: the component with its `props`, or `undefined`. A component of a type with no script has `props: undefined`.
- `components(entity, componentType)`: the components of one type, in order.
- `entitiesWith(componentType)`: the entities that have a component of that type, in the model order.
- `bytes(hash)`: the frozen entry of a content hash (`mediaType`, `size`, and for an image `width` and `height`), or `undefined` when the byte index has no entry or the construct has no byte index. For example, `context.bytes(props.image)?.width`.
- `assetComponent(asset, componentType)`: the first enabled component of the type in the enabled asset of the model, as `{ id, asset, componentType, fields }`, or `undefined`. `fields` holds the value of each field by its label. With two fields of one label, the first field gives the value. A field with no value has no key. For example, `item.candidate === undefined ? undefined : context.assetComponent(item.candidate, IMAGE)?.fields.prompt`.

`entity`, `component`, `components`, and `entitiesWith` give disabled entities and disabled components with their flag `enabled`. Each result of a lookup is frozen.

`createLookups(model, propMapOf, byteIndex?)` makes the lookups of a model. `byteIndex` is a part of a byte index (`ByteIndexPart`) for `bytes`. `createRandom(seq, component)` makes a new generator.

## The rules of the code file

- A code file uses only TypeScript syntax that Node.js can strip. It imports types with `import type`.
- A code file imports its generated types with a `.js` path (`./Color.script.gen.js`).
- A value import of a helper file of the folder uses the `.ts` path (`./colors.ts`). The folder then needs `allowImportingTsExtensions` with `noEmit` in a tsconfig of its own.
- A code file imports no package, except the type of `@thrashplay/wishem-scripts`.

## The trust model

A process that loads the scripts of a product runs with the Node.js permission model (D18 of the change `843-scripts-product-construct`). This applies to each product construct process and to each check.

- A script reads the files of the folder of the scripts and the folders of the Wishem packages that the process loads. It has no read path to the home folder and to the root of the repository.
- A script cannot write a file, start a process, or start a worker thread. Each attempt gives a fault with the text `ERR_ACCESS_DENIED: <message>`.
- The process has an empty environment (on Windows, only `SystemRoot`). A script reads no secret from `process.env`.
- The network is not limited for a product construct process: it gets `--allow-net` for its link. A check has no network. In a product build on Node.js 24, the permission model has no permission for the network.
- The read paths are real paths. `scriptProcessOptions` of `construct-manager` computes them for each layout (the checkout, the installed workbench, and `wishem start`) at each start.
- The list of read paths is not the full reach. Node.js follows symbolic links.
  - In the checkout, the links of pnpm in a granted `node_modules` folder reach other package folders. A script reads `sample-product` with `model/state.json`, `eslint`, `vitest`, and the other linked packages.
  - In the installed workbench, a script reads the whole enclosing `node_modules` folder. It holds only the code of the workbench.
- A reloaded script has the same reach as a script of the start. The reload runs in the same process, with the same flags and the same environment, and it adds no flag. A handler of `reload` and the top level of a changed code file cannot read outside the read paths, cannot write a file, cannot start a process or a worker thread, and sees no secret of the parent environment. The network is the same as for a script of the start (question #885).
- The IPC channel to the parent process stays open. A script can send a message on it, also a message that looks like a message of the protocol.
- The permission model is not a boundary against code that is written to attack. A script can use an open file descriptor or follow a symbolic link out of a read path.

## The loader

The entry `@thrashplay/wishem-scripts/node` loads the scripts of a folder with Node.js.

```ts
import { loadScripts, readScriptSources } from '@thrashplay/wishem-scripts/node'

const scripts = await loadScripts('./scripts') // checked scripts, in the order of their names
```

`readScriptSources(folder, { token, productProcess })` reads each `<Name>.script.json` and imports each `<Name>.ts`, in the order of the names. The option `onRead` gets the content of each file of the folder that the call reads as a sidecar or loads as a module. The option `productProcess` (`'play'`, `'play-test'`, or `'check'`; default `'play'`) selects the text of a new package of a product folder. It has no effect on a workbench folder. `loadScriptSet(folder, { productProcess })` and `loadScripts(folder, { productProcess })` pass it to `readScriptSources`. `loadScripts(folder, options)` gives the scripts of `loadScriptSet(folder, options)`. Each failure is a `ScriptError`:

- The folder cannot be read: `<folder>: the folder of the scripts cannot be read: <reason>`.
- A sidecar has no code file: `<Name>.script.json: the script has no code file <Name>.ts`.
- A sidecar is not valid JSON: `<Name>.script.json: the text is not valid JSON`.
- A code file does not load: `<Name>.ts: the code file cannot be loaded: <errorText>` (for a new package of a project, see below). The `ScriptError` has `packageFolder`: the real folder of the first package that the side of the folder links in the frames of the stack (else in the message), or `undefined`. The loader takes the project root and the side from the path `<root>/<side>/scripts` and reads only `<side>/node_modules` and `node_modules/.pnpm`. A path of Wishem never gives a folder.

A process with the slot read paths cannot read a package that an install adds after its start. In place of `<errorText>`, the message then has the text of the side of the scripts folder:

| Scripts folder                                          | Text                                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `<root>/product/scripts`                                | `The package <name> was installed after the start of play. Play starts again to load <name> when no task runs and no fault is held.` |
| `<root>/product/scripts`, `productProcess: 'play-test'` | `The package <name> was installed after the start of the play-test. Start the play-test again to load <name>.`                       |
| `<root>/product/scripts`, `productProcess: 'check'`     | `The package <name> was installed after the start of the check. Check the scripts again to load <name>.`                             |
| `<root>/workbench/scripts`                              | `The package <name> was installed after the start of the workbench scripts. Restart the workbench to load <name>.`                   |

The loader gives this text only when all of these conditions are true:

- The scripts folder is `<root>/<side>/scripts`, and `<side>` is `product` or `workbench`.
- `deniedPackage(error)` gives `<name>`.
- The refused access is a read (`permission` is `FileSystemRead`). A refused write does not have this text.
- The links of `<side>/node_modules`, and of each slot that the process reads, reach the refused package folder.

Else the message has `<errorText>`. Thus a read of a package of the other side, also of another version of a package of this side, gives `ERR_ACCESS_DENIED: <message>`. To find the folders, the loader reads links only. It reads no file of a refused folder.

### The built-in scripts folder

`loadScriptSet`, `loadScripts`, and `readScriptDigests` take the optional folder `builtInScripts`. A load with it holds the scripts of that folder and of the scripts folder, in the order of the names. A script of the scripts folder with the name or the component type of a built-in script does not load, and `problems` of the set holds one text for it:

- `<name>: the name is the name of a script that comes with Wishem`
- `<name>: the component type has a script that comes with Wishem`

`digests` of the set holds the scripts that load, the built-in scripts too. `digest` is the digest of the code files of the scripts folder alone, also of each script that a built-in script keeps out, so it equals the digest of `codeDigests`. With no `builtInScripts`, the load is the load of the scripts folder.

Node.js strips no types under `node_modules`. The loader strips the types of each `.ts` file of a load there, for example of a built-in folder of an installed package.

### The packages of a project

The entry `node` also gives the lookups for the packages of a project (`src/packages.ts`). A scripts folder `<root>/<side>/scripts` is in a project when `<side>` is `product` or `workbench`, `<root>/pnpm-workspace.yaml` exists, and `<root>/<side>/package.json` exists.

- `scriptPackages(scriptsFolder)` gives `ScriptPackages` (the lists `dependencies` and `devDependencies` of the side, and the names of the other side), or `undefined`. A `package.json` that is not valid JSON gives empty lists.
- `outsideLinks(root)` lists each `PackageLink` at any depth in the real folders below `<side>/node_modules` and `node_modules/.pnpm` (a walk that follows no link) whose real path is not below `node_modules/.pnpm`. It also lists `<side>/node_modules`, `node_modules`, and `node_modules/.pnpm` when they are links (a link at `node_modules` has no side), at any target (also inside the project), and it does not walk below them. `linkWarning(link)` gives the warning line for it.
- `sidePackageFolders(root, side)` gives the real folders of the packages of a side: the folders that the links in `<side>/node_modules` (also in `@scope` folders) lead to, and the folders that the links in the `node_modules` folder of each such package lead to, again for each added folder. A folder is a package only when `isStorePackageFolder(root, folder)` holds: it is strictly below `node_modules/.pnpm/<slot>/node_modules/` and holds a `package.json`. The walk follows no link out of `.pnpm`. In a process that cannot read `node_modules/.pnpm`, `isStorePackageFolder` finds the store from the real path of `<side>/node_modules`.
- `packageFolderOf(path)` gives the part of a path up to the segment after the last `node_modules` segment (two segments for a scope). A `file://` URL gives a path. A path with no `node_modules` segment gives `undefined`.
- `packageReadPaths(packages, links?, { limit?, all? })` gives `SideReadPaths` for `--allow-fs-read`. `paths` holds the real path of `<side>/node_modules` and then the sorted slot folders `.pnpm/<slot>/node_modules` of the packages of `sidePackageFolders`. `slots` is the set of these slot folders. `packageReadPaths` gives no path when `outsideLinks` lists a link for the side or in `.pnpm`, or a path leads to the root, to `product/model`, or to `workbench/`. `links` is a result of `outsideLinks(root)` that one start keeps. With no `links`, the call walks the folders.
- With the option `all`, `paths` holds `<side>/node_modules` and the whole `node_modules/.pnpm`, `slots` is empty, and `all` is `true`. A process with these paths reads each package of both sides by its path.
- When the flags `--allow-fs-read=<slot>`, with one space between them, have more characters than `limit` (default `READ_PATHS_LIMIT`, 24000), the result is that of `all`, with a `warning` line to print.
- `missingPackages(packages, readPaths)` gives the sorted names of the packages of the side whose slot folder `readPaths.slots` does not hold, for example after an install that adds a package or changes a version. With `readPaths.all`, it gives none. Call `outsideLinks` first.
- `linkedVersions(packages)` gives the version of each package that `<side>/node_modules` links, by name. Record it at the start of a process.
- `recordLinkedVersions(packages, atStart)` sets the base version of each package that `<side>/node_modules` links and `atStart` lacks, at its first record for the same `atStart` object. It never changes a base that exists. It gives the linked versions that it read.
- `packagesForNewProcess(packages, readPaths, atStart)` gives the sorted names of the packages of the side that need a new process: the names of `missingPackages`, and each package whose linked version differs from `atStart`, also with `readPaths.all`. For a name that `atStart` lacks, the base is the first record of the name for the same `atStart` object. Node.js keeps the real path of a package link, so only a new process loads a changed version. Call `outsideLinks` first.
- `ensurePackageFolders(root)` makes `<side>/node_modules` of each side and `node_modules/.pnpm` when they do not exist. `ensurePackageFolders` makes no folder through a link, and no `.pnpm` below a link at `node_modules`. After this call, a process with the option `all` reads a package that a later install adds. A process with slot folders reads only the slots of its start.
- `installedVersions(root)` gives the version of each package in `<side>/node_modules` of each side (`InstalledVersions`). It lists the entries and the `@scope` folders, skips each name that `packageNameProblem` refuses and each entry that is not a package folder of the virtual store, and reads only `<side>/node_modules/<name>/package.json`. No name comes from a `package.json`.
- `packagesStamp(packages)` gives a text that changes with each install, or `undefined`.
- `packageNameOf(specifier)` gives the package name of a bare specifier (two segments for `@scope/name`). The root entry and `node` give it.

The root entry gives `deniedPackage(error)`: the package name when the error, or its `cause`, has the code `ERR_ACCESS_DENIED` and a `resource` below `node_modules/.pnpm/<slot>/node_modules/`. Else it gives `undefined`.

The root entry gives `packageImports(code)`: the sorted package names that a script text imports (static imports, type-only imports, re-exports, `import '<x>'`, and `import('<literal>')`). It reads the text as code: a comment or a string that holds `from 'x'` is not an import, and a relative path, a `node:` specifier, a specifier with `:`, and a `#` import give no name.

### Digests and loads

`loadScriptSet(folder)` gives `{ scripts, digests, digest }`. The digest of a script is the SHA-256 of its code file, its sidecar, and each helper file, in the order of the names. A change of a helper file changes the digest of each script. `digest` is the digest of the set. The digests of a load are those of the content that the load read, also when a file changes during the load. `readScriptDigests(folder)` gives `{ digests, digest }`, hashes the files, and imports nothing. `digestScriptFiles(files)` (a map from file names to texts or bytes) and `codeDigests(part)` (the `scripts/` entries of a code part) give the same digests for the same code files.

`changedScripts(previous, next)` (root entry) gives the names of the scripts of `next` that are new or whose digest differs from `previous`, and the names of the scripts of `previous` that `next` lacks, in the order of the names. A set with no digests (`digests` is `{}`) has each script changed.

Each load takes the next number of a load counter of the process, also a load that fails. The load imports each code file at the address `<file URL>?load=<number>`. A resolve hook, which the first load registers with `module.registerHooks`, gives the same query to each file that a code file imports from its own folder. Thus a load runs the files as they are at the time of the load, and never gives a module or an error of an earlier load. The scripts of an earlier load keep their code. Node.js cannot unload a module, so each load stays in memory until the process ends.

A second resolve hook, which the first load also registers, gives the exact specifier `@thrashplay/wishem-scripts` the root entry of the copy of the package that the loader belongs to. This applies to a code file and to a helper file of a load. A script can import `task` from the package, also when the project has no dependency on it. A package of the project that imports the specifier gets no such answer.

```ts
import { changedScripts } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'

const first = await loadScriptSet('./scripts')
// A person changes ./scripts/Count.ts.
const second = await loadScriptSet('./scripts')
changedScripts(first, second) // ['Count']
```

### The watch

`watchScripts(folder, { onChange, onError, quietMs })` watches one folder with `fs.watch`. It does not watch a sub-folder. It returns `{ close() }`.

- `onChange(files)` runs one time for each burst of events, after `quietMs` (default 50) with no event. `files` holds the names of the files of the burst, with no repeat.
- The watch reports a code file, a sidecar, and a helper file. It ignores a file with a name that is not a code file name.
- `onError(error)` runs one time when the watch fails or the folder is removed. The message names the folder. The watch then closes.

The watch reports a name. It does not read a file. Use `readScriptDigests` to find out what changed.

## The generator of the types

The entry `@thrashplay/wishem-scripts/script-types` writes the types of the props.

```ts
import { generateScriptTypes, scriptTypesLines } from '@thrashplay/wishem-scripts/script-types'

const result = await generateScriptTypes({ definitions, scripts: '/abs/scripts', command: 'pnpm generate' })
scriptTypesLines(result).forEach((line) => console.log(line))
```

`generateScriptTypes` writes `<Name>.script.gen.ts` for each sidecar whose component type has a definition. The file exports `Props`, with one read-only member for each name of the prop map whose field the definition has, and `Handlers<Custom extends string = never>`, which is `Script<Props, Custom, Refs>`, and `Refs`, with one member for each `component` prop, in the order of the map (`readonly target: { readonly image: string | undefined }`). A `component` field with no requirement gives `Record<string, never>`, and a script with no `component` prop has `Refs = Record<string, never>`. `Script<P, Custom, R>` types `ref(name)` and the key `through` with the names of `R`. A `component` field has the type `string | undefined`: the ID of a component, or no value. An `image-list` field has the type `readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[] | undefined`: the items in order, or no value. A requirement item of the type `image-list` has the same type. The generated file writes the item type in place and imports only `Script`. A handler gets the list, each item, and its `notes` frozen. The header names `command`. A script imports `Handlers` with `import type { Handlers } from './Color.script.gen.js'` and ends its default export with `satisfies Handlers`. A script with custom names lists them: `satisfies Handlers<'reset-title'>`.

- A sidecar with the key `stage` also gets the type `Settings` in its generated file: one read-only member for each prop of the prop map that is not a standard field (`STAGE_FIELDS`), with the type of its field or `undefined`. With no such prop, `Settings` is `Record<string, never>`. A stage script imports it: `import type { Settings } from './Scale.script.gen.js'`, then `stage<Settings>(…)`.
- A sidecar with no `props` gets the prop map of the labels of the fields, with the rule of the view sidecars. The generator never changes a map that exists. A label that gives no usable name, or the reserved name `through` or `newAssets`, is an error, and the generator writes no map for that sidecar.
- A sidecar that declares secrets also gets the type `Secrets` in its generated file: the union of the names as string literal types, in the order of the sidecar (`export type Secrets = 'fake-image' | 'retro-diffusion'`). This holds for a new sidecar with no `props` too. A bad name is an error. A sidecar with no secrets gives a file with no `Secrets`. The generator keeps the key `secrets` when it writes a sidecar again.
- A generated file with no sidecar is removed.
- A component type with no definition gives a warning, and no file is written.
- With `check: true`, the generator changes no file and gives the status `not-current` for each file that is not current.

`scriptTypesLines(result)` gives one line for each warning, each error, and each file that is not current.

`scriptSidecarTypes(file, text, definitions, command)` makes the generated file of one sidecar in memory. `file` is the name of the sidecar file, and `text` is its text. The generator calls it, so the text is the text that the generator writes. It returns `SidecarTypes`:

- `text`: the text of the generated file. No value: the sidecar has an error, or its component type has no definition.
- `props`: the prop map. With no `props` in the sidecar, `props` is the map of the labels, and `isNewMap` is `true`.
- `componentType`: the component type of the sidecar, when the sidecar names one.
- `hasDefinition`: `false` for an error in the sidecar, or for a component type with no definition. A component type with no definition gives no warning in the result.
- `errors` and `warnings`: the texts of the generator.
- `unnamedFieldWarnings`: one text for each field that the prop map does not name. The generator reports these texts. The check does not.

## Asynchronous errors

The entry `script-errors` (`@thrashplay/wishem-scripts/script-errors`) keeps a process alive when a script makes an error in a later turn. It uses `AsyncLocalStorage`, so it is not in the root entry.

- `inScript(scope, body)` runs `body` in the scope `scope` (an object with the `name` of the script). Each promise, timer, and socket that `body` makes belongs to the scope. `inLoadedScript(script, body)` uses `script.scope`, or the script when it has no scope.
- The loader (`readScriptSources`) makes one scope object for each script and load, and runs the import of the code file in it. The scope is on the source and on the `LoadedScript`. `loadScriptSet` runs the check of the default export and the text of an import error in the same scope. A process that runs handlers passes `inLoadedScript` as the option `inScript` of the update subsystem. A process that has no loader (a bundle) makes one scope for each script and passes it in the same way.
- A file that more than one script imports runs one time. Its top-level code has the scope of the script that the loader runs first, in the order of the names.
- `handleScriptErrors(onLine, mask?)` registers the listeners of `uncaughtException` and `unhandledRejection`. An error with a scope gives the line `the script <name> has an asynchronous error: <message>` to `onLine`, and the process continues. The error gives no fault, no input, and no change of the state.
- Each scope object gives one line, also when the top-level code and a handler both make an error. A new load (a reload) has a new scope and can give a new line.
- `mask(text)` is optional. It changes `errorText` of the error before the escape and the cut, for example to remove a secret value. When `mask` throws, the message is `[the guard failed]`.
- The message is one line. It is `errorText` of the error (after `mask`) with each control character and line break replaced by an escape (`\n`, `\u001b`). It has at most 500 characters. A longer message is cut at 500 characters, never inside a surrogate pair, and `...` follows the cut. The `...` does not count in the 500. A reason with no readable text gives `The error has no text.`
- An error with no scope ends the process with exit code 1 and its text on the standard error. A text that cannot be read gives `The error has no text.` An error of `onLine` ends the process in the same way.
- `outOfScript(body)` runs `body` with no scope. Code of the process that a script can start, for example a log function, runs in it, so that an error of its own asynchronous work ends the process. The workbench script process formats the arguments of `console` in the scope of the script, and sends the line outside it.
- The scope can miss these errors, so the process can end: code that attacks the process (it removes the listeners, calls `process.exit`, or replaces `console.error` or `process.send`; issue #911), a callback of a `FinalizationRegistry`, a rejection of `WebAssembly.compile` or `WebAssembly.instantiate`, a listener on `process` that the process calls with no scope, a list value of a result that has code (a Proxy, a getter, a `toJSON`, or an iterator), and an error of a Wishem class that a script imports.

## Errors

`errorText(error)` gives `<code>: <message>` for an error with a text `code`, the message for a different `Error`, and `String(error)` for a value that is not an `Error`. It always gives a string and never throws. A value with no readable text gives `The error has no text.`

## Example

```ts
import { createLookups, createRandom, checkScripts, type Script } from '@thrashplay/wishem-scripts'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'

const script: Script<{ count: number }> = {
  'time/advance': ({ count }, { random }) => ({ count: count + Math.floor(random() * 3) + 1 }),
}

const [loaded] = checkScripts([
  { name: 'Count', sidecar: { componentType: COUNTER, props: { count: COUNT } }, code: { default: script } },
])

const model = {
  assets: [],
  definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' as const }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: 'c_11111111-1111-4111-8111-111111111111', type: COUNTER, enabled: true, fields: { [COUNT]: 4 } },
      ],
    },
  ],
}

const lookups = createLookups(model, (type) => (type === loaded.componentType ? loaded.props : undefined))
const component = lookups.component('c_11111111-1111-4111-8111-111111111111')
const result = loaded.handlers['time/advance'](component?.props ?? {}, {
  ...lookups,
  event: { type: 'time/advance', ms: 50, ticks: 1, now: 50 },
  self: { component: component?.id ?? '', entity: component?.entity ?? '', componentType: COUNTER },
  random: createRandom(1, 'c_11111111-1111-4111-8111-111111111111'),
})
// result: { count: 5 } to { count: 7 }, the same for the same input.
```
