# @thrashplay/wishem-host-nodejs

The Node.js package of Wishem. It runs a construct in one Node.js process. The construct holds a hub, the store of a model folder, and a storage subsystem. It can also mount a product: a second store with a storage subsystem of its own. A WebSocket server carries the link of the hub.

The command is in [`@thrashplay/wishem-command`](../command/README.md).

## The link

The server carries the link of the hub at the path `/link`. A client opens a WebSocket at `ws://127.0.0.1:4747/link` and follows the protocol in [`nodejs/wishem/hub/LINK.md`](../hub/LINK.md). The `openLink` function and the `webSocketChannel` function of `@thrashplay/wishem-hub` are a client for Node.js and for a web browser.

The server checks the `Origin` header of each link request. It accepts a request with no origin, and a request whose origin has the host name `127.0.0.1`, `localhost`, or `[::1]`. It refuses each other origin with status 403.

Each other request gets status 404 and a JSON body with an `error` message.

## Serve the link of a hub

`serveHub` serves the link of a hub that your program made. It needs no model folder and no storage subsystem.

```ts
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { serveHub } from '@thrashplay/wishem-host-nodejs'

const hub = createHub({ subsystems: [createStore({ model })] })
const server = await serveHub(hub, { port: 0 })
hub.start()
console.log(server.linkUrl) // ws://127.0.0.1:41377/link
await server.close() // stops the hub, closes each link, releases the port
```

- The server listens only on `127.0.0.1`. Use port 0 to let the system select a port. There is no default port.
- The server obeys the rules of [The link](#the-link): the path `/link`, the `Origin` check, and status 404 for each other request.
- The option `handleRequest(request, response)` gets each HTTP request that does not open a WebSocket. The default answers with status 404 and a JSON error. A WebSocket at a path other than `/link` still gets status 404, and the handler gets no request. When the handler throws or rejects, the server answers status 500 with a JSON error, or ends the response if the handler sent the headers. The link keeps running.
- The option `refusedInputs` adds input types to the list that a client of the link cannot send. The list always holds `tasks/result`, `tasks/progress`, and `tasks/interrupt`, which only the task runner in the process of the hub sends. `tasks/stop` stays permitted. A `submit` with such a type gets the rejection `not-permitted`, and the hub gets no input.
- `startConstruct` adds `tasks/restore` to this list, so only the task storage in the process of the hub sends it, also when a client selects the subsystem ID `task-storage`.
- `serveHub` does not start the hub. Start it after `serveHub` resolves.
- If the listen fails (for example, `EADDRINUSE`), `serveHub` rejects with the error and holds no socket.
- `close()` stops the hub when it runs. It gives the same promise on each call, so the options of the first call apply.
- `close({ keepHub: true })` sends `stopping` to each client, closes each link, and releases the port. It does not stop the hub, so a new `serveHub` can serve the hub again.

## The model folder

```
model/
  definitions/
    ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json
  state.json
```

- Each `.json` file in `definitions` holds one component type. The `id` in the file is the ID of the component type. The file name has no meaning. Other files in `definitions` are ignored. The order of the definitions in a model folder is the order of the file names.
- `state.json` holds an object with the key `entities`, the list of the entities. It can also hold the key `assets`, the list of the assets. A `state.json` with no key `assets` gives a model with no asset.

The construct watches the model folder. After a change of a file, it reads the folder again and gives the new model to the store. A client of the link sees the change.

When a change of the store makes the folder different, the storage subsystem writes the files. It writes `state.json` for a change of an entity or an asset, and it writes the definition files for a change of a definition. A rewind writes the definitions and the entities of the store in the same way. Each write is atomic: the storage subsystem writes a temporary file in the same folder and renames it to the name of the file. `state.json` is a JSON object with the key `entities`, and then the key `assets` when the store has one asset or more. A model with no asset gives a file with no key `assets`. A definition file is a JSON object with the keys `id`, `label`, and `fields`. A definition keeps its file. A new definition gets `definitions/<ID>.json`, and the storage subsystem makes the `definitions` folder when it does not exist. The storage subsystem removes the file of a removed definition. The construct ignores the change of the watch that its own write causes. It compares two lists of definitions by ID, with no order, so a read that gives the definitions in a different order sends no input.

The storage subsystem writes the files of one change in this order, so that the folder gives a correct model after each write:

1. Each added definition, and each changed definition that removes no field.
2. `state.json`, when the entities or the assets differ.
3. Each changed definition that removes a field, and the removal of each removed definition file.

A stop between two writes leaves a folder that starts. A read of the watch between two writes sends no input. While a write of a definition file fails, the storage subsystem does not write `state.json`. It prints one line that names `definitions` and `state.json`, and it writes again at the next change.

## More model subsystems

The option `subsystems` of `startConstruct` is a list of more model subsystems. The hub gets them after the stores, so the parts of the joined state are `bytes`, `store`, `asset-files`, then `product-bytes`, `product`, and `product-asset-files` (when the construct mounts a product), then the parts of the list, in the order of the list. With no list, the joined state has no more parts. `startConstruct` rejects when a subsystem has the ID of a store, because the hub does not accept two subsystems with the same ID.

```ts
const counter: ModelSubsystem<number> = {
  id: 'counter',
  inputs: ['counter/bump'],
  initial: 0,
  apply: (part) => part + 1,
}
const construct = await startConstruct({ folder, subsystems: [counter] })
```

## Start hooks

`startConstruct` takes three hooks. A caller that adds subsystems around the store uses them.

- `wrapStore(store)` gets the store `store` and gives the list of model subsystems that the hub gets in its place. The last subsystem of the list has the ID `store`. The hub gets the part `asset-files` directly after it. The storage subsystem writes the part `store`.
- `onStart(hub)` runs in the task of `hub.start()`. It can return a promise.
- `wrapProduct(store)` gets the store `product` and gives the model subsystem that the hub gets in its place. The result has the ID `product`, or `startConstruct` rejects and opens no server. The order of the hub does not change: `product-bytes`, `product`, `product-asset-files`. The storage subsystem writes the part `product`. `startConstruct` does not call it when no product is mounted.

`onStorageIdle(store)` is an option for tests. It runs when the queue of reads and writes of the storage subsystem of `store` or `product` is empty. It is the known event that a write of a `state.json` ended.

The order of the start with no `onStart`: serve the link, start the hub, start the watch.

The order of the start with `onStart`: start the hub, call `onStart(hub)` and wait for it, serve the link, start the watch of each storage subsystem. The hub has the status `running` in `onStart`. No client and no hand edit can send an input before `onStart` ends, so the input of `onStart` is the first input of the record. A hand edit saved while `onStart` runs comes after it.

A rejection of `onStart`, or a failure to serve the link after it, stops the hub, closes each storage subsystem and each server that the start opened, and rejects `startConstruct` with that error.

```ts
const construct = await startConstruct({
  folder,
  wrapStore: (store) => [update, store],
  onStart: async (hub) => {
    await hub.attach({ id: 'boot', kind: 'input' }).submit({ type: 'update/start' })
  },
})
```

The storage subsystem of `attachModelFolderStorage` takes the option `onIdle` for tests. It is called each time the queue of reads and writes becomes empty: after a write, and after the read that follows it. It is not called while a job runs.

## The code folders

The option `code` of `startConstruct` is `{ store?, product? }`. Each target has `CodeFolders`: absolute paths `scripts`, `views`, and `tests`, and `readOnly`, a list of roles that the storage reads and never changes.

- `code.store` makes the part `code`, with the model folder as its model folder. `code.product` makes the part `product-code`, with the product folder as its model folder. The folder `tests` holds the kept play-tests (`<name>.playtest.json`); the storage reads, watches, and writes it as it does the scripts folder, and a file with a different name is not state. A target with no `scripts`, no `views`, and no `tests` makes no part. `code.product` with no option `product` rejects the start.
- `startConstruct` calls `repairCodeFolders` for each target before it reads the folders. It prints one line for each file that is not state. A line of the product starts with `wishem: product: `.
- Each target has a code storage (`attachCodeStorage`) that attaches the IDs `code-files` and `code-files-writer`, or `product-code-files` and `product-code-files-writer`. The storages attach before the link serves. Their watch starts after `onStart`, and `close()` closes them.
- The link refuses `code/set-files` and `product-code/set-files` for each client (`refusedInputs`). A `hub/rewind` through the link is permitted, and restores the files. Each file that a write replaces goes to `.wishem/replaced/` of the model folder of its target.
- The options `onCodeSync(store, sync)` and `holdCodeWrite(store, paths)` are for tests. `store` is `store` or `product`.
- The package exports `CODE_ID` (`code`), `PRODUCT_CODE_ID` (`product-code`), `repairCodeFolders`, and the types `CodeFolders` and `CodeSync`.

## A product that is not correct at the start

The option `holdProduct` of `startConstruct` is `true` or absent. It needs the option `product`. Without it, a product model that is not correct stops the start with a `ModelError`, as before.

With it, `startConstruct` mounts the part `product-load` and the store `product` with `holdStore` of `@thrashplay/wishem-core`. The start continues in these cases:

- The product is correct. The part `product-load` is `{ "loaded": true }`, and the start is as without the option. `construct.productHeld` is `false`.
- The product read gives problems. `construct.productHeld` is `true`. The part `product-load` is `{ "loaded": false }`, the store `product` is empty, `product-bytes` has no entry, and `product-asset-files` has no path. The store refuses each change of `product` with `HELD_STORE_MESSAGE` of `core`. The workbench folder is read with no targets.

Two cases still stop the start with a `ModelError`: a problem of the workbench folder (the error also holds the problems of the product), and a product folder that does not exist.

While the product is held, the product loader (`attachProductLoader`) runs. It attaches the input port `product-loader` and the output port `product-loader-reader`, and it watches the product folder and `definitions/` with a quiet time of 50 ms. It writes no file of the product folder and of its hidden store, and it sends no input before a load. Each read gives rows to the key `model` of the problem list: the problems of the read, and then one row of the severity `message` with `HELD_MESSAGE`. The loader prints the problem lines and `wishem: product: the product stays empty until its files are correct` only when the rows change. A save during a read gives one more read after it.

When a read gives a correct model, the loader does these steps:

1. It writes the bytes of the files to the hidden store.
2. It sends `product-bytes/add` for each entry that the index does not have.
3. It sends `product/replace-model` from the source `product-loader`. The part `product-load` is then `{ "loaded": true }`.
4. It sends `product-asset-files/set` with the paths of the asset files.
5. It sets the key `model` to the rows of the warnings.

The loader then calls `onLoaded` one time. `startConstruct` attaches the storage subsystem of the product with the model of the read and starts its watch. The loader prints `wishem: product: the model is correct: <counts>`. A step 2 or 3 that the hub refuses prints the problem, gives the rows, and keeps the product held. The next save tries again.

The storage subsystem of the product has the option `held`. While it gives `true`, a read returns at once, a write job writes no file, and a scan of the asset files sends no input. `startConstruct` gives `() => !isModelLoaded(...)` for the part `product-load`. A rewind to before the load gives `{ "loaded": false }` again: the storage subsystem writes nothing, and the loader reads the folder and loads it again.

While the product is held, `construct.bytes.product` reads the hidden store. Its `put` rejects with `the model of the product is not correct`, and its `ensure` and `fileOf` give `undefined`.

## The problems of the product

The option `problems` of `startConstruct` is `true` or absent. With it, `startConstruct` does these steps:

- It mounts the model subsystem `problems` of `@thrashplay/wishem-core` after the parts of the stores and before the parts of the option `subsystems`.
- It attaches the problem list (`attachProblemList`) and gives it to the caller as `construct.problems`. The list has the port `problems-reporter`. When the hub refuses the problems of a key, the list prints `wishem: the problems panel refused the problems of <key>: <message>`.
- It gives the storage subsystem of the product the option `onProblems`. The list gets the rows of the product under the key `model`. The storage subsystem of the store `store` gives no row.
- The link refuses `problems/set` for each client (`refusedInputs`).

The option `onProblems(rows)` of `attachModelFolderStorage` gets the full list of `ProductProblem` rows of the model folder after each read that ends. It does not change the lines of the terminal. It calls `onProblems` only when the rows differ from the rows of the last call, and never for a read that a write job overlapped.

| Read                                        | Rows                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| A file is not JSON, or is missing           | One error for each file, and the message row                             |
| The check of the model fails                | One row for each problem, and the message row                            |
| The store refuses the `replace-model` input | One error for each problem of the refusal, and the message row           |
| The model is correct                        | One warning for each warning of the check. A quiet read also gives them. |

- Each row has the source `model`. The `file` is relative to the model folder, with `/`. A problem of the model folder itself has no `file`.
- A parse failure has the `line` and the `column` of the first fault that `jsonc-parser` finds. A problem of the check has the `line` and the `column` of the value that its path names, or of the nearest value that holds it (`locateProblems`).
- A problem of the check has the `thing` that its path names (`modelProblemThing` of `@thrashplay/wishem-core`). The IDs and the labels come from the files that the read got.
- A row holds no path of the computer. A file that cannot be read gives `the file cannot be read (<error code>)`. A model folder that does not exist gives `the model folder does not exist`.
- The message row is `The last correct model stays.` While saves wait, it is `The last correct model stays. Saves wait until <file> is fixed.`
- An input of a subsystem other than the store (for example `problems/set`) starts no write job, unless an earlier write job did not finish and saves do not wait.

## The package storage

The option `packages` of `startConstruct` is a `ConstructPackages`. It makes the part `packages` and attaches the package storage (`attachPackageStorage`) before the hub starts.

- `root` is the root of the project. The storage keeps `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml` in it. `readPackageFiles(root)` gives their texts, and `null` for a file that does not exist.
- The storage attaches the input port `packages-files` and the output port `packages-files-writer`. Their IDs are not free for a client.
- **Watch.** The storage watches the three files, with a quiet time of 50 ms. A text that the storage did not write becomes `packages/set-files` with the source `packages-files`. A text over the limit (262144 bytes for a `package.json`, 4194304 bytes for the lockfile) is not sent. The storage prints one line for it.
- **Write.** After an input changes a file of the part, the storage writes the changed files. Each write is a temporary file and a rename. The storage writes only the three files and `.wishem/replaced/` of the model folder. A rewind that replaces a hand edit copies the text to `.wishem/replaced/<time>/packages/<file>` and prints one line.
- **Install.** One job runs at a time. A job writes the files, checks them, reports `running`, and calls `install({ force, signal })`. A job starts after `packages/add`, `packages/remove`, `packages/install`, or a rewind that changes a file. A request during a job gives one more job, with `force` when one request had it. A `packages/set-files` from a hand edit does not start a job.
- **Checks.** Before each install, the storage checks each dependency entry of both `package.json` files, the root of the project (no `package.json`), and `pnpm-workspace.yaml` (only the lines of `workspaceText`, comments, and empty lines). A problem reports `failed` and runs no `install`.
- **Report.** When the `package.json` texts equal the texts of the job, the storage sends `packages/lock` when the lockfile differs, and sends `packages/report` with `installed` or `failed`. Otherwise it sends nothing of that install and starts the job again with the files of the part. A `package.json` hand edit during the install goes as `packages/set-files` after the report.
- **Rewind.** A rewind during an install waits for the install. A rewind that changes no file starts no job. The storage reports its last state again when the part holds a different one.
- `close()` aborts the signal of a running install. The job ends with no report.
- `loaded(side)` removes the entries of `side` from `restart` of the install status with a new `packages/report`. It sends nothing when the status is not `installed` or `restart` has no entry of `side`. `Construct.packageStorage` gives `loaded` of a construct with the option `packages`.
- The link refuses `packages/set-files`, `packages/lock`, and `packages/report` for each client (`refusedInputs`). A client can send `packages/add`, `packages/remove`, and `packages/install`.
- The options `holdInstall`, `onJob`, and `onSync` are for tests.
- The package exports `attachPackageStorage`, `readPackageFiles`, and the types `ConstructPackages`, `PackageInstall`, `InstallOutcome`, `PnpmRun`, and `PackageStorage`.

## The product folder

The product folder has the same form as the model folder. The construct mounts it as a second store with the ID `product`. The joined state has the parts `bytes`, `store`, `asset-files`, `product-bytes`, `product`, and `product-asset-files`. The input types of the product start with `product/`, for example `product/set-field`.

- The product model refers to nothing of the model of the workbench. The store `product` validates the product model alone, and the storage of the product gets no `targets`. A `component` value of the product that names a component of the workbench gives a warning that names the product file.
- The validation of the model folder of the workbench gets the product model in `targets`, so a `component` value that names a component of the product gives no warning when the target meets the requirement. At the start, `startConstruct` reads and validates the product folder first, and then validates the workbench folder with the product model. At each later read of the workbench folder, the storage of the workbench uses the part `product` of that time. A change of the product prints no warning for the workbench.
- The product has a storage subsystem of its own, with the input subsystem `product-files` and the output subsystem `product-files-writer`. Each rule of the model folder applies to each folder alone: the watch, the last correct model, the write of the files, and the hold of the write of `state.json` while a write of a definition file fails.
- A hand edit of one folder changes only the store of that folder. A change of one store writes only the files of its own folder.
- The product folder and the model folder must be different folders. A product folder inside the model folder is permitted.
- Each problem and each warning of a file of the product folder names the absolute path of the file. Each other line about the product starts with `wishem: product: `, for example `wishem: product: the last correct model stays`.

## The session log

The session log is one file of lines of JSON for each run of the workbench. The subpath `@thrashplay/wishem-host-nodejs/session-log` exports `createSessionLog`, `sessionId`, `parseSessionLine`, `listSessions`, `summarizeSession`, `formatSummary`, `ACTION_KINDS`, `CHANGE_SOURCES`, and the types `Action`, `ActionKind`, `ChangeSource`, `ActionLine`, `SessionLine`, `SessionStartLine`, `SessionLog`, `SessionLogOptions`, and `SessionSummary`.

```ts
import { createSessionLog, formatSummary, summarizeSession } from '@thrashplay/wishem-host-nodejs/session-log'

const log = createSessionLog({ folder: '.wishem/sessions' }) // writes <id>.jsonl with the session-start line
log.append({ kind: 'undo', seq: 12 }) // one line with the time of now
```

The actions `picture` and `image-call` show who made each image. `ChangeSource` is `agent`, `script`, `task`, `page`, `storage`, or `unknown`. The summary counts the pictures for each source (`pictures`) and lists the image calls of each wish (`wishes`).

A failed write prints one line and stops the log. The workbench goes on. `summarizeSession` skips a line that is not correct and counts it in `skipped`.

## The secret store

The secret store is one file of the user, outside each project. It holds the values of the secrets by name. The subpath `@thrashplay/wishem-host-nodejs/secret-store` exports `createSecretStore`, `secretStoreFile`, `secretValueProblem`, `userSecretReader`, `SecretStoreError`, and the types `SecretStore` and `SecretStoreOptions`.

```ts
import { createSecretStore, secretStoreFile } from '@thrashplay/wishem-host-nodejs/secret-store'

const store = createSecretStore({ file: secretStoreFile() })
await store.set('fake-image', 'fake-key-5f2c')
await store.names() // ['fake-image']
await store.get(['fake-image']) // { 'fake-image': 'fake-key-5f2c' }
await store.remove('fake-image') // true
```

- `secretStoreFile` gives the file. The value of `WISHEM_SECRETS_FILE` wins when it is not empty, and it must be an absolute path. Else the file is `%APPDATA%\wishem\secrets.json` on Windows (`~/AppData/Roaming` with no `APPDATA`), `$XDG_CONFIG_HOME/wishem/secrets.json` when `XDG_CONFIG_HOME` is an absolute path, and `~/.config/wishem/secrets.json` in each other case.
- The file is `{ "version": 1, "secrets": { "<name>": "<value>" } }`. A missing file is a store with no secret. A name follows `secretNameProblem` of `@thrashplay/wishem-core`. A value is a well-formed string of 8 to 4096 characters, with no character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029, and the store does not trim it. A file that holds a value that the rule refuses is not correct. The task process of construct-manager uses the same rule for the values that a reader gives.
- A change reads the file, changes one entry, writes a temporary file in the same folder, and renames it over the file. The file has the mode 0600 and a new folder has the mode 0700. The changes of one store run one at a time. On Windows the store sets no mode.
- `get` is the only operation that gives values, and only for the names that the caller gives. `names` gives the names in sorted order.
- A file that is not correct gives `SecretStoreError` with the text `The secret store <file> is not correct: <reason>.` The error text holds no value and no part of the text of the file.
- The option `beforeRename` is for tests.

`userSecretReader(env = process.env)` gives a reader of the values in the store of the user. It has the shape of `SecretStore.get`.

```ts
import { userSecretReader } from '@thrashplay/wishem-host-nodejs/secret-store'

const readSecrets = userSecretReader()
await readSecrets(['fake-image']) // { 'fake-image': 'fake-key-5f2c' }
```

- The first call finds the file with `secretStoreFile(env)`, and the reader keeps that file. Each call reads the file again.
- A relative `WISHEM_SECRETS_FILE` rejects the call with the `SecretStoreError`. The creation of the reader does not fail.
- The reader prints no line.

## The hidden store and the entry of bytes

The hidden store keeps the bytes of each content hash of a model folder in `.wishem/blobs/<hash>`. It is a local cache. A start needs no file of it for a hash that an asset file or a byte file holds. A start reads it for a hash that no asset file and no byte file holds. The folder `.wishem/replaced/` is no cache: the code storages fill it, and no program reads or removes it. A write uses a temporary file and a rename, so that a reader never gets part of a file. A hash that has a file is not written again. The store never changes or removes a file.

`Construct.bytes[<store>]` (`store`, and `product` when a product is mounted) gives the bytes API of a store:

```ts
const result = await construct.bytes.product.put(data, { name: 'iron-ring' })
if (result.ok) {
  const bytes = await construct.bytes.product.read(result.hash)
}
```

- `put(data, { mediaType?, name? })` writes the bytes to the hidden store, and sends `add` to the byte index when it has no entry for the hash. It gives `{ ok: true, hash, entry }`. When the hub refuses the input (for example, the hub is stopped), it gives `{ ok: false, reason, problems }`. Equal bytes give the same hash and at most one `add`. The `name` is the source of the name of the asset file of the hash, when the hash gets its first file.
- `ensure(hash)` gives the entry of a hash in the byte index. For a hash with an entry, it sends no input. For a hash with no entry and with bytes in the hidden store, it adds the entry through the path of `put` and gives it, so a hash from before a restart gets its entry and `/bytes/<hash>` answers `200`. For a hash with no bytes, it gives `undefined`. It runs in the queue of `put`.
- `read(hash)` gives the bytes of `.wishem/blobs/<hash>`, or `undefined` when the hash has no file.

A read of a value that is not a content hash gives no value and reads no file. A read of a file whose bytes do not agree with its name gives no bytes and the warning `the bytes do not agree with the hash, so they are ignored` for the path `.wishem/blobs/<hash>`.

`describeBytes(data, hint)` gives the entry of bytes for the byte index. The media type of a PNG, JPEG, GIF, WebP, or SVG image comes only from the bytes, with its `width` and `height` when both are positive integers. Other bytes get the normalized media type of the writer, else the media type of the extension (`.wav`, `.ogg`, `.mp3`), else `application/octet-stream`, and no size of a picture. `contentHash(data)` (module `content-hash`) gives `sha256-` and 64 lowercase hexadecimal digits. It imports no `image-size`. Both functions are internal: the root entry does not export them.

## The bytes of a hash over HTTP

A construct gives the bytes of a content hash at `GET /bytes/<hash>` on the port of its link. `startConstruct` serves the bytes of the byte index of the store `store`, and then of the store `product` when a product is mounted. It serves new bytes after the event that adds their entry. Each other path gets the answer that it gets with no bytes handler.

`createModelBytesReader({ folder, model, bytesFolder?, files? })` of `@thrashplay/wishem-host-nodejs/model-files` makes a function `read(hash)` for a construct that has no storage subsystem. It reads each asset file of the hash in the order of `asset-files.json`, then each file of `files` (the asset files and the byte files; a map of path to hash, as `readModelBytes` gives it) with the hash, then `<bytesFolder>/<hash>`. It gives only bytes with the content hash, reads the files again at each call, and reads no path for a text that is not a content hash. It gives `undefined` for a file that does not exist, and rejects for each other read error.

`createBytesHandler(sources)` makes the handler, and `withBytes(sources, next)` is the handler followed by `next` (default: status 404). A source has `entries()` (the byte index part now) and `read(hash)`. The handler uses the first source that has an entry for the hash and has the bytes. The handler reads the path before `?`, decodes the hash one time, and reads no source for a text that is not a content hash. The optional third parameter of the handler replaces the path. It gives `false`, and does nothing, for a path that does not start with `/bytes/`. It imports no `image-size`.

| Status | When                                                                      | Headers                                       |
| ------ | ------------------------------------------------------------------------- | --------------------------------------------- |
| 200    | an entry and the bytes                                                    | the headers below                             |
| 403    | the `Origin` header is not local (a request with no `Origin` is accepted) | `Cache-Control: no-store`                     |
| 404    | not a hash, no entry, or no bytes                                         | `Cache-Control: no-store`                     |
| 405    | a method that is not `GET` or `HEAD`                                      | `Cache-Control: no-store`, `Allow: GET, HEAD` |
| 503    | a source with an entry fails, and no other source has the bytes           | `Cache-Control: no-store`                     |

A response with status 200 has the `Content-Type` of the entry, `Content-Length`, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox`, and `Access-Control-Allow-Origin: *`. Each response has `Vary: Origin`. A response with a different status has a JSON body `{ "error": "<message>" }`. A `HEAD` request gets the same status and headers with no body. When the client closes the connection during a read, the handler writes nothing.

## The asset files

A storage subsystem with the option `byteIndex` (the ID of the byte index of its store) and the option `firstBytes` (the result of the read of the asset files for the first model) keeps one asset file for each `bytes` value of an asset. The file is in `assets/` of the model folder. The store `store` keeps its assets in the same way as the store `product`: the model folder of the workbench can hold `assets/`, `asset-files.json`, `bytes/`, and `.wishem/blobs/`, and the workbench keeps them with a product and with no product. A storage subsystem with no `byteIndex` writes no asset file, no byte file, no map, and no file of the hidden store. A model with no `bytes` value of an asset gets no `assets/` and no `asset-files.json`. A model with no item image and no `bytes` value of an entity gets no `bytes/`.

```
model/
  definitions/
  state.json
  asset-files.json
  assets/
    image-5f0e1d2c.png
  bytes/
    .gitattributes
    sha256-<hex>.png
  .wishem/
    blobs/
```

- Each `bytes` value of an asset has its own file. Two values with the same hash have two files with equal bytes. A `bytes` value of an entity has no asset file. An item image of an `image-list` value, of an entity or of an asset, is a hash of the model with no asset file and no entry in `asset-files.json`. Its bytes are in a byte file and in the hidden store.
- A byte file is `bytes/<hash><extension>`, with the extension of the media type (as for an asset file). The storage subsystem keeps one byte file for each hash of an item image and of a `bytes` value of an entity, also when an asset file holds the same bytes. A file whose name before its first `.` is the hash is the byte file of the hash. The folder holds only the hashes that the current model needs. No person edits it.
- The job writes `bytes/.gitattributes` with the line `* -text` before the first byte file, so that git keeps the bytes. It never changes an existing `.gitattributes`.
- The extension follows the media type of the byte index: `.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, and `.bin` for each other media type.
- The name is lowercase letters, digits, and hyphens, with at most 64 characters. A name that `put` gave for the hash is the source of the name. With no such name, the name is the label of the component type and the first eight digits of the ID of the asset, for example `image-5f0e1d2c`. A reserved device name of Windows gets the suffix `-asset`. A path that another value or an existing file holds gets `-2`, `-3`, and so on, before the extension.
- A new version keeps the name of the file of the value. A new media type changes the extension, and the storage subsystem removes the old file. A file whose hash has no known media type keeps its extension. A rewind that restores a removed value gives its file the same name again in the same session.
- `assetFileName` gives the path of a new asset file. It is internal: the root entry does not export it.

The file `asset-files.json` is the map of the asset files. It is next to `state.json`, and git holds it. It has one entry for each `bytes` value of an asset, in the order of the model, with the path, the asset, the component, and the field. It holds no hash. The storage subsystem ignores a map that is not valid, and an entry that names no `bytes` value of the model. At the start, it leaves out an entry with a path that is not `assets/<name>` with one warning for each entry, and it keeps each other entry. It writes the map with a temporary file and a rename, and only when its content differs from the content that it last read or wrote.

The storage subsystem writes the files of one change in this order. The folder gives a correct model after each write.

1. Each added definition, and each changed definition that removes no field.
2. Each asset file whose hash differs from the hash of its value, or whose file does not exist. The storage subsystem reads the bytes from the hidden store. It makes `assets/` when it does not exist.
3. `asset-files.json`, when its content differs.
4. `bytes/.gitattributes`, when it does not exist and the model has a byte file to write or `bytes/` exists. Then each needed byte file that does not exist or whose bytes do not agree with its name. A byte file uses a temporary file and a rename.
5. `state.json`, when the entities or the assets differ.
6. Each changed definition that removes a field, and the removal of each removed definition file.
7. Each asset file that no entry names, and each old file of a changed extension. Then each byte file whose hash the model does not need.

The first write job of a session also runs when no input came. It writes each missing byte file, and it removes each temporary file of a stopped write in `bytes/`.

A write job handles a failure in this way:

- A value of an asset has no bytes in the hidden store: the job prints `wishem: the hidden store has no bytes for <hash>, so <path> is not written`. The job continues, and it removes no asset file.
- A needed byte file has no bytes in the hidden store: the job prints `wishem: the hidden store has no bytes for <hash>, so its byte file is not written`, one time for each session. The job continues.
- A write of a definition file of step 1 fails: the job writes no asset file and no byte file, and it removes none.
- A write of an asset file, of `asset-files.json`, of a byte file, or of `bytes/.gitattributes` fails: the job prints `wishem: cannot write <path>: <error>` and stops before `state.json`. The next change writes again.
- A removal of an asset file or of a byte file fails: the job prints `wishem: cannot remove <path>: <error>` and continues. A later job removes the file.

A rewind is an input, so a rewind writes the bytes of the restored hash to the file.

### The parts of the asset files

`startConstruct` gives the hub the part `asset-files` for the store `store`, and the part `product-asset-files` for the store `product`. A part maps the ID of each asset that has an asset file to the list of its paths, for example `{ "a_5f0e1d2c-…": ["assets/iron-ring.png"] }`. The paths are in the order of the components and the fields of the asset, and each path is in a list one time. The part holds no hash. The part leaves out a path that it refuses (a file name with `\`). [`@thrashplay/wishem-core`](../core/README.md) holds the model subsystem of a part.

- The first part holds the paths that the start found for the first model.
- A storage subsystem with the option `assetFilesPart` (the ID of the part) keeps the part. The option has no effect with no `byteIndex`.
- At the end of each write job, the storage subsystem compares the paths of the map with the part. When they differ, it sends `<part>/set` with the whole map through its input subsystem (`files` or `product-files`), after `state.json`. A rewind restores the part, and the write job of the rewind compares in the same way.
- A write job that stops at a failed write sends no `<part>/set`. The next write job compares again.
- A refused `<part>/set` prints `wishem: the paths of the asset files are not published: <problems>`. The job continues.
- The link refuses `asset-files/set` and `product-asset-files/set` for each client (`refusedInputs`).

The option `onAssetWrite(write)` is for tests. The storage subsystem calls it at the end of each run of the write job, also when the job wrote nothing. `write` has `written` and `removed` (the asset file paths), `bytesWritten` and `bytesRemoved` (the byte file paths, relative to the model folder), and `held` (`true` when a failed write of a definition file stopped the job).

### The watch of the asset files

The storage subsystem watches `assets/` by name, with no recursion. It does not watch `bytes/`: a change of a byte file starts no scan and no read. The next write job writes a removed byte file again. A write job does not read again a byte file that it wrote or checked in the session, so a hand edit of its bytes stays. Do not commit such a file. After the next start, the first write job writes the file again from the hidden store. When `assets/` appears after the start, the watch of the model folder attaches it. An event for `assets`, `bytes`, `.wishem`, `asset-files.json`, or a temporary file of the map starts no read of `state.json`. A name that starts with `.` in `assets/` starts no scan.

After 50 milliseconds with no event, a scan reads the asset files of the events. For each file of a value of the store:

- The hash equals the hash that the storage subsystem last read or wrote: no input.
- The file does not exist: the storage subsystem writes it again from the hidden store, and sends no input.
- The bytes are new: the storage subsystem writes them to the hidden store, sends `add` to the byte index when it has no entry, and then sends `set-field` for the one value of the file. The source is the input subsystem of the storage subsystem.
- The store refuses a save: the storage subsystem prints each problem with the path of the file, and `wishem: the last correct model stays` for the store `store`, and `wishem: product: the last correct model stays` for the store `product`. It keeps the file, and sends no input again until the file changes.

A file that no entry names gets one warning for its name: `no asset has this file, so it is ignored`. The first scan after the start reads each file of `assets/`, so it sends the bytes of a file that changed while no construct ran.

When a read of `state.json` gives a hash that the byte index does not have, the storage subsystem looks for its bytes in the hidden store, then in the files of `assets/`, and then in the byte files of the hash. It writes the bytes to the hidden store when necessary, and sends `add` before `replace-model`.

The option `onAssetScan(scan)` is for tests. The storage subsystem calls it at the end of each scan. `scan` has `read` (the asset file paths) and `submitted` (the inputs).

## The start

For each model folder, `startConstruct` calls `readModelBytes(folder, model)` of `@thrashplay/wishem-host-nodejs/model-bytes` before the hub starts. The function writes no file. It does these steps:

1. It reads `asset-files.json`. It reads the file of each entry. A file with the hash of its value is the file of the value. A file with a different hash is an edit: the start prints `wishem: <path> changed while no construct ran, so its new bytes are sent`, and the first scan sends the new bytes. A file that does not exist, and whose hash a file of `assets/` that no entry names holds, is moved: that file becomes the file of the value, and the map gets its path. A file that does not exist and whose bytes are in the hidden store or in another asset file is a restore: the start prints `wishem: <path> does not exist, so it is written again from the hidden store`, and the first write job writes the file at the path of the entry. A file that does not exist and whose bytes are nowhere is a problem with the source `asset-files.json`. A map that is not valid gives the warning `the map of the asset files is not valid, so it is ignored`.
2. For each asset value with no entry in the map, it hashes each file of `assets/` that is not the file of an entry and whose name does not start with `.`. The first file with the hash of the value that no other value claimed is its file. When each file with the hash is claimed, the value has no file, and the first write job writes a new file for it from the hidden store. A file of an entry is never the file of another value.
3. For each other hash that needs a byte file (an item image, or a `bytes` value of an entity), it reads its byte file in `bytes/`. A byte file whose bytes do not agree with its name gives the warning `the bytes do not agree with the hash, so they are ignored` with its path, and the start reads the next file of the hash.
4. For each other hash, including each item image of an `image-list` value, it reads `.wishem/blobs/<hash>`. It reads no other file of the hidden store. An unmapped file of `assets/` with the bytes of an item image is not the file of a value.
5. It finds the entry of each hash that has bytes. A hash with no bytes is a problem with the source `state.json`. A value whose file is an edit gives no such problem. An item image with no bytes gives one warning, with the source `state.json`, that names the entity or the asset, the component, the field, the index, and the hash. The byte index holds no entry for it, and the start does not fail.

When a step gives a problem, `startConstruct` rejects with a `ModelError`. Else `keepFiles` writes to the hidden store the bytes of each asset file and of each byte file that it found, and the start makes the byte indexes. The first part of a byte index holds the entry of each hash of the first model that has bytes, and no other entry. A clone of a project, with `state.json`, `assets/`, `asset-files.json`, and `bytes/` and with no `.wishem/`, starts with the same model. A project with no map starts through step 2, and the first write job writes the map. An edit of an asset file while no construct runs is a new version at the next start.

The options `onAssetScan(store, scan)` and `onAssetWrite(store, write)` of `startConstruct` are for tests. They give the storage subsystems the test options of their store, and call them with `store` or `product`.

## Problems

The `wishem` command of [`@thrashplay/wishem-command`](../command/README.md) prints the lines below.

- At the start, the command prints each problem with the file that has the problem. If the model is not correct, it does not start the server and it stops with exit code 1.
- During a run, if the model is not correct, the command prints each problem and `the last correct model stays`. The store keeps the last correct model. When the files are correct again, the command prints that the model is correct.
- The command prints each warning.
- If a write of `state.json` or of a definition file fails, or a removal of a definition file fails, the command prints the file and the reason and keeps running.
- If the product folder is the model folder, the command prints that the two folders are the same folder and stops with exit code 1.
- If the port is in use, the command prints the reason and stops with exit code 1.

## Use in code

```ts
import { startConstruct } from '@thrashplay/wishem-host-nodejs'

const construct = await startConstruct({ folder: './model', port: 0 })
console.log(construct.linkUrl, construct.hub.read().store)
await construct.close()
```

To mount a product, give the option `product`:

```ts
const construct = await startConstruct({ folder: './model', product: './product', port: 0 })
console.log(construct.hub.read().store, construct.hub.read().product)
```

`startConstruct` rejects with a `ModelError` when a model is not correct at the start. A problem of the product names the absolute path of its file. It rejects with an `Error` when `product` is the same folder as `folder`. `construct.hub` is the hub of the construct. Its model subsystem `store` holds the model. With `product`, its model subsystem `product` holds the product model. `construct.bytes` is the bytes API of each store. The package exports the constants `PRODUCT_ID`, `PRODUCT_FILES_ID`, `PRODUCT_FILES_WRITER_ID`, `BYTES_ID` (`bytes`), `PRODUCT_BYTES_ID` (`product-bytes`), `ASSET_FILES_ID` (`asset-files`), and `PRODUCT_ASSET_FILES_ID` (`product-asset-files`). `attachModelFolderStorage` accepts the option `targets`: a function that gives the models that a `component` value can name besides the model of the folder. Each read of the folder calls it. `readModelFolder` reads a folder into the data for a model. `withSource` sets the file on each problem.
