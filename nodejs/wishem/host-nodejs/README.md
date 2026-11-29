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
- `serveHub` does not start the hub. Start it after `serveHub` resolves.
- If the listen fails (for example, `EADDRINUSE`), `serveHub` rejects with the error and holds no socket.
- `close()` stops the hub when it runs. It gives the same promise on each call.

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

The option `subsystems` of `startConstruct` is a list of more model subsystems. The hub gets them after the stores, so the parts of the joined state are `store`, then `product` (when the construct mounts a product), then the parts of the list, in the order of the list. With no list, the joined state has no more parts. `startConstruct` rejects when a subsystem has the ID of a store, because the hub does not accept two subsystems with the same ID.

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

`startConstruct` takes two hooks. A caller that adds subsystems around the store uses them.

- `wrapStore(store)` gets the store `store` and gives the list of model subsystems that the hub gets in its place. The last subsystem of the list has the ID `store`. The storage subsystem writes the part `store`.
- `onStart(hub)` runs in the task of `hub.start()`. It can return a promise.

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

## The product folder

The product folder has the same form as the model folder. The construct mounts it as a second store with the ID `product`. The joined state has the parts `store` and `product`. The input types of the product start with `product/`, for example `product/set-field`.

- The product model refers to nothing of the model of the workbench. The store `product` validates the product model alone.
- The product has a storage subsystem of its own, with the input subsystem `product-files` and the output subsystem `product-files-writer`. Each rule of the model folder applies to each folder alone: the watch, the last correct model, the write of the files, and the hold of the write of `state.json` while a write of a definition file fails.
- A hand edit of one folder changes only the store of that folder. A change of one store writes only the files of its own folder.
- The product folder and the model folder must be different folders. A product folder inside the model folder is permitted.
- Each problem and each warning of a file of the product folder names the absolute path of the file. Each other line about the product starts with `wishem: product: `, for example `wishem: product: the last correct model stays`.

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

`startConstruct` rejects with a `ModelError` when a model is not correct at the start. A problem of the product names the absolute path of its file. It rejects with an `Error` when `product` is the same folder as `folder`. `construct.hub` is the hub of the construct. Its model subsystem `store` holds the model. With `product`, its model subsystem `product` holds the product model. The package exports the constants `PRODUCT_ID`, `PRODUCT_FILES_ID`, and `PRODUCT_FILES_WRITER_ID`. `readModelFolder` reads a folder into the data for a model. `withSource` sets the file on each problem.
