# @thrashplay/wishem-agent

The tool server of the Wishem agent, and the guide that the agent reads. The package is private. It runs in Node.js.

## The tool server

`startToolServer` starts an MCP server with the transport Streamable HTTP. The server serves the path `/mcp` and listens on `127.0.0.1` only. A port of the system is used by default. The option `port` selects a port.

The server accepts a client of the MCP revision 2026-07-28 and a client of a 2025 revision. Each request is one POST. The server keeps no MCP session.

A tool is a function in `src/tools/`. It takes a plain object and gives a plain object. `src/mcp.ts` registers each tool on an `McpServer` with its Zod schema. The list of the tool names is `TOOL_NAMES`.

Each result has one text content with the JSON of the result, and the same value as `structuredContent`. The exception is `guide` with a topic: its text content is the Markdown of the topic. An error result has `isError: true`.

## Who can connect

The server applies three checks to each request, in this order:

1. The `Host` header must be `127.0.0.1:<port>` or `localhost:<port>`, where `<port>` is the port of the tool server. Else the answer is `403`.
2. The request must have no `Origin` header. Else the answer is `403`.
3. The `Authorization` header must be `Bearer <token>`, and the token must be the token of an open wish session. Else the answer is `401` with the header `WWW-Authenticate: Bearer`.

A refused request reaches no tool. The server compares the SHA-256 digests of the tokens with `timingSafeEqual`.

The token protects the tool server only. It does not protect the link of the workbench.

## The wish session

`openSession(wish)` opens a wish session. A wish ID has the form `wish-<UUID in lowercase>`. `newWishId` makes one, and `isWishId` checks one. `openSession` throws `WishSessionError` for a wish ID that is not correct, and for a wish ID that an open session has.

A session has its own token of 256 random bits, in base64url text of 43 characters. Only the caller of `openSession` gets the token. The server prints no token, logs no token, and writes no token to a file.

The session attaches one input port with the wish ID as its ID to the hub. Each change of the session goes through that port. Thus the source of each change in the record of the hub is the wish ID.

`WishSession.close()` removes the token and closes the port. The server refuses the token of a closed session with `401`. `ToolServer.close()` closes each session, ends the open connections, stops to listen, and releases the port.

## The wish list

`createWishList()` makes the model subsystem `agent`. It has no Node.js API, so a browser page can import it from the subpath `@thrashplay/wishem-agent/wishes`. The root entry exports it too.

The part holds `wishes` (at most 100 entries, the oldest first), `used` (each wish ID that the part applied, also of an entry that left), and `undo` (the pending or last undo). An entry has the wish ID, the text, the place, the `seq` of its input, the status, the tool names, the number of changes, and the reply, the problem, or `undone`.

The status of an entry is `running`, `stopping`, `done`, `stopped`, or `failed`. One wish runs at a time.

| Input          | Payload                                                | Effect                                                                                  |
| -------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `agent/wish`   | `wish`, `text`, optional `place`, `selection`, `turns` | Adds an entry with the status `running`. The text has at most 20000 characters.         |
| `agent/stop`   | `wish`                                                 | Sets the status of the running wish to `stopping`.                                      |
| `agent/undo`   | optional `includeLater`: a list of at most 100 `seq`s  | Sets a pending undo for the last wish that has changes and is not undone.               |
| `agent/report` | a `WishReport` or an `UndoReport`                      | Sets the full state of an entry, or `undo`. Only the source `agent-runner` can send it. |

`agentInputs` makes each input. A refused input changes nothing. The hub gives the reason `invalid` and the problems.

```json
{
  "type": "agent/wish",
  "payload": { "wish": "wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73", "text": "make the color fill flicker" }
}
```

The result is `{ "ok": true, "seq": 41 }`. A second wish while the first runs gives the reason `invalid` and the problem `A wish runs. Stop it or wait for its reply.` After the end, the entry has the status `done`, the tool names, `changes`, and the `reply`.

## The code checker

`createCodeChecker(options)` makes a `CodeChecker`. `checkCode(kind, name, code, sidecar, definitions, files)` checks the code of a script or of a React view, and gives a `CodeCheck`: the problems (at most 50), the number of other problems, the warnings of the generator, the prop map, and the text of the generated types. The checker needs no tool server and no hub. It writes no file and runs no code of the designer.

`files` has these fields:

- `folder`: the absolute path of the scripts folder or the views folder. A folder that does not exist is an empty folder.
- `importRoot`: a folder around `folder`. A view can import the files of this folder. The default is `folder`.
- `texts`: texts that replace files of `folder`, by the path in `folder` with `/`. The value `null` means that the file does not exist.

The sources of a file have this order: the arguments `code` and `sidecar`, then `texts`, then the disk. A text for the code file, for its sidecar, or for the generated file has no effect.

```typescript
const checker = createCodeChecker()
const check = await checker.checkCode('script', 'Color', code, sidecar, definitions, { folder })
await checker.close()
```

The check runs in a child process that the checker starts at the first check. The main thread of the process owns the IPC, the time limit, and a worker thread. The worker thread makes the check with TypeScript. The process stays for the next check and ends after `idleMs` with no check. It also ends at `close()` and when the parent process ends. The process has no permission to write, to start a process, or (Node.js 26) to use the network. It has an empty environment. Its working folder is the root of the file system.

A limit or a fault rejects with a `CodeCheckError`. Its `reason` is one of these:

| Reason   | Cause                                                                                                                                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `time`   | The check needs more than `timeoutMs` (default 10000). The process is stopped.                                                                                                                                                     |
| `memory` | The check needs more than `memoryMb` (default 512) of JavaScript heap, or the process aborts.                                                                                                                                      |
| `size`   | The code has more than 262144 bytes, or the sidecar has more than 65536 bytes.                                                                                                                                                     |
| `files`  | The code imports more than 200 files, a file has more than 262144 bytes, or the files have more than 4194304 bytes together. A link out of the folder, and a file that is not a regular file or cannot be read, also give `files`. |
| `busy`   | One check runs and 4 wait.                                                                                                                                                                                                         |
| `closed` | The checker is closed, or `isWanted` gives `false` for a waiting check.                                                                                                                                                            |
| `failed` | A fault of TypeScript, a process that ends, or a process that cannot start.                                                                                                                                                        |

`memoryMb` is a limit of the JavaScript heap of the worker thread. It is not a limit of the memory of the process. The process holds 150 to 400 MB when idle.

One check runs at a time. At most 4 checks wait, in their order. `isWanted` is called before a waiting check starts. `close()` rejects the running check and each waiting check with `closed`, ends each process, and waits for its exit. It gives the same promise on each call.

The options `onStarted` and `onExit` are for tests. The tests of the process use `dist/check/process.js`, so build the package before you run them.

## The guide folder

The folder `guide/` holds one Markdown file for each topic. The name of a topic is the name of its file with no `.md`. It matches `^[a-z0-9]+(-[a-z0-9]+)*$`. A file with a different name is not a topic.

The title of a topic is its first line that starts with `# `. The summary is the first paragraph after the title.

The tool `guide` reads the folder at each call. With no `topic`, it gives the name, the title, and the summary of each topic in the order of the names. With a `topic`, it gives the text of that topic. A new file adds a topic with no restart. The option `guideFolder` selects a different folder.

## The first topics

The guide has seven topics:

| Topic                   | Content                                                                   |
| ----------------------- | ------------------------------------------------------------------------- |
| `assets`                | The assets, the three layers, the tool `putImage`, and an example.        |
| `model-contract`        | The model, the assets, the IDs, the field types, and the component field. |
| `renderers`             | The React, PixiJS, and Godot renderers and their views.                   |
| `script-api`            | A script, its handlers, its context, the events, and a fault.             |
| `sidecars`              | The sidecars and the prop map.                                            |
| `view-api`              | A React view and its prop `wishem`.                                       |
| `workbench-and-product` | The two targets, and the tags "game" and "workbench".                     |

To add a topic, add a file `guide/<name>.md`. Start it with a line `# <Title>`, then an empty line and a summary paragraph. No code changes.

## The code examples

Each fenced block of a topic with the language `ts`, `tsx`, or `json` is checked. The test `src/guide-examples.test.ts` does these steps:

- It gives each `ts` and `tsx` block to the TypeScript compiler API as one module, with the options of `tsconfig.json` of the package and `jsx: react-jsx`. The examples import `@thrashplay/wishem-scripts`, `@thrashplay/wishem-core`, and `@thrashplay/wishem-renderer-react`.
- It parses each `json` block with `JSON.parse`.
- It reports each failure as `<file>:<line>: error TS<code>: <message>`. The line is the line of the topic.

Follow these rules when you write an example:

- Make the block one whole module with an `import` or an `export`.
- Declare the type of the props in the block.
- Give each model literal the list `assets`.
- For an example that the check cannot take (PixiJS, Godot, or a fragment), use the block language `text`.

The test `tests/bad-example.md` is a topic with a type error. The test uses it to check that the check can fail.

## The system prompt

The file `prompt/system.md` is the system prompt of the agent. `SYSTEM_PROMPT_FILE` is its absolute path. `readSystemPrompt()` reads the file at each call, so an edit gives the new text. The test `src/system-prompt.test.ts` checks that the prompt names each tool of `TOOL_NAMES` in backticks, and no tool that the server does not have.

## The read tools

Each read tool has the argument `target`: `workbench` or `product`. The option `folders` of `startToolServer` says which folders a target has. The tools read the code from the code part of the target (`codeParts`), not from the files. The target `product` with no product gives the error `The workbench has no product.`

- `query` gives `componentTypes`, `entities`, and `assets` of the target. Each component type has its ID, label, fields (with `accept` or `requires` when the field has one), scripts, views, and number of components. The number of components counts the entities and the assets. Each asset has `uses`: the number of `asset` field values of the entities and of the other assets that name it. Each value of a `bytes` field has `bytes`: the entry of the byte index of the target (`mediaType`, `size`, and `width` and `height` of an image with a size), or `null` when the byte index has no entry. The argument `componentType` limits the entities, the assets, and their components to that component type. The component types are in the order of the model. A component whose type has no definition shows the ID of the type as its `typeLabel`. `componentTypes` shows the scripts and the views of the sidecars in the code part of the target. A sidecar that does not parse is not in the result, and `warnings` gives the line `The sidecar <file> is skipped: <reason>`. After the lines of the sidecars, `warnings` has one line for each component reference of the target that is not valid, with the text of the warning of the validation. The target `workbench` is checked with the product as a target model, and the target `product` with no other model. The argument `componentType` limits these lines to the components of that type.
- `readScript` gives `name`, `code` (`<name>.ts`), `sidecar` (`<name>.script.json`), `changedBy`, and `warnings` of a script.
- `readView` gives `name`, `code` (`<name>.tsx`), `sidecar` (`<name>.view.json`), `changedBy`, and `warnings` of a view.

`changedBy` is `wish` when the last input that changed the code file or the sidecar at the position of the hub came from a wish session, `person` when it came from another source, and `start` when no input in the record changed them. With `person`, `warnings` has the line `The <script|view> <name> has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

A name matches `^[A-Za-z][A-Za-z0-9]*$`. A read tool reads no file of the disk. A target whose code part is not in the state gives `The <target> keeps no code in the state.` A target with no scripts folder gives `The <target> has no scripts folder.` for `readScript` and for `checkScript`, for example `The workbench has no scripts folder.` Each read tool has `readOnlyHint: true`.

## The check tools

`checkScript` and `checkView` check code with the code checker. Each has the arguments `target`, `name`, `code`, and the optional `sidecar` (`{ componentType, props? }`). With no `sidecar`, the tool uses the sidecar of the name in the code part of the target. The texts of the code part replace the files of the folder, also for a helper file. A target whose code part is not in the state gives `The <target> keeps no code in the state.` The tool gives `passes`, `problems`, `more`, `warnings`, and, when the sidecar gives types, `props` and `types`. A sidecar with no `props` gets the prop map of the labels. A check writes no file. Each check tool has `readOnlyHint: true`.

## The write tools

`writeScript` and `writeView` write code to the state. Each has the arguments `target`, `name`, `code`, and the optional `sidecar` (`{ componentType, props? }`). A write checks the code first, with the same check and the same files of the state as `checkScript` and `checkView`. Code that does not pass the check is not written.

A write is one `set-files` input of the code part of the target, with the wish ID as the source. The option `codeParts` of `startToolServer` names the code part of each target. The default is `{ workbench: 'code', product: 'product-code' }`. The input holds only the files whose text changes: `scripts/<name>.ts` and `scripts/<name>.script.json`, or `views/<name>.tsx` and `views/<name>.view.json`. The tool does not wait for the storage to write the files.

The sidecar of a write always has a prop map:

- With the argument `sidecar`, the tool writes `componentType` and `props`, and keeps each other key of the sidecar of the state. With no `props`, the map is the prop map of the check. A view sidecar has `kind: "react"`.
- With no argument `sidecar`, the tool uses the sidecar of the state, and adds the prop map of the check when it has none.
- A sidecar that is equal in value to the sidecar of the state keeps its text.

The result of a write is `{ ok, seq, files, props, warnings }`, with `types` for a view of the workbench. When the state already has the code and the sidecar, the result is `{ ok, unchanged: true, props, warnings }` and the tool sends no input.

A write sends no input, and gives an error result, in these cases:

- The check finds problems. The text starts with `The check found problems, so the script <name> was not written.` and has one line for each problem: `- <file>:<line>:<column> <code>: <message>`. The value holds `passes: false`, `problems`, `more`, and `warnings`.
- The name is not correct, the target has no product or no folder, or the folder is only read. The option `folders` of `startToolServer` marks a folder as only read with `readOnly: ['views']` or `readOnly: ['scripts']`.
- The name differs only in case from a name of the state.
- The disk has an entry (a file, a link, also a broken link, or a folder) at the path of the write that the state does not have.
- The state has the code file of the name and no sidecar of that name (a helper file).
- The session closes before the input.
- A hand edit changes the code file or the sidecar during the check: `The script <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.`

Each write tool has `destructiveHint: false` and `idempotentHint: true`. A second call with the same arguments sends no input.

Example of a write:

```json
{
  "tool": "writeScript",
  "arguments": {
    "target": "product",
    "name": "Count",
    "code": "import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 10 } : undefined),\n} satisfies Handlers\n"
  }
}
```

```json
{
  "ok": true,
  "seq": 9,
  "files": ["scripts/Count.ts"],
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" },
  "warnings": []
}
```

## The change tools

Each change tool has the argument `target`: `workbench` or `product`. The tool checks the target first. The target `product` with no product gives the error `The workbench has no product.` and sends no input.

Each call sends at most one input to the hub, through the port of the wish session. The source of the input is the wish ID. The tool makes each new ID (`ct_`, `fld_`, `e_`, `a_`, `c_`). The caller never gives a new ID.

| Tool                  | Arguments                                                          | Result                                             |
| --------------------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| `addComponentType`    | `label`, `fields?`, `index?`                                       | `componentType`, `fields` (the IDs in their order) |
| `removeComponentType` | `componentType`                                                    | `warnings?`                                        |
| `addField`            | `componentType`, `label`, `type`, `accept?`, `requires?`, `index?` | `field`                                            |
| `removeField`         | `componentType`, `field`                                           | `warnings?`                                        |
| `addEntity`           | `components?`, `enabled?`, `index?`                                | `entity`, `components` (the IDs in their order)    |
| `removeEntity`        | `entity`                                                           |                                                    |
| `addComponent`        | `entity?`, `asset?`, `type`, `fields?`, `enabled?`, `index?`       | `component`                                        |
| `removeComponent`     | `component`                                                        |                                                    |
| `setField`            | `component`, `field`, `value`                                      |                                                    |
| `clearField`          | `component`, `field`                                               |                                                    |
| `setEnabled`          | `id` (`e_`, `a_`, or `c_`), `enabled`                              |                                                    |
| `addAsset`            | `components?`, `enabled?`, `index?`                                | `asset`, `components` (the IDs in their order)     |
| `removeAsset`         | `asset`                                                            |                                                    |

A field is `{ label, type, accept?, requires? }`. `type` is one of the eight field types. `accept` is for `bytes` only. `requires` is the ID of a component type for an `asset` field, and a list of `{ name, type, accept? }` for a `component` field (`accept` of an item is one media type). A component of `addEntity` is `{ type, fields?, enabled? }`. `fields` maps field IDs to values.

`setEnabled` sends `set-entity-enabled` for an ID that starts with `e_`, `set-asset-enabled` for an ID that starts with `a_`, and `set-component-enabled` for an ID that starts with `c_`. Another ID gives an error that names the argument `id`.

Each result that the hub accepts is `{ "ok": true, "seq": <n>, ...the new IDs }`. After `removeComponentType` and `removeField`, `warnings` has one line for each script or view sidecar of the target that names the removed component type (`The script Color names the removed component type.`) or maps a prop to the removed field (`The view Count maps the prop count to the removed field.`). A removal changes no sidecar.

A refused change is an error result. Its text is `The store refused the change.` and one line for each problem: `- <message> (at <path>)`. `structuredContent` is `{ "ok": false, "reason": "invalid", "problems": [...] }`. The store refuses a change that makes the model not correct, for example `removeComponentType` of a type that a component has, or `addField` of a `bytes` field with no `accept`. A refused change is not in the record.

Other error results:

- `The workbench is stopping, so the change was not made.` when the hub stops.
- `The wish session is closed.` when the session closes before the input is sent.
- The MCP error for arguments that the schema refuses. It names the argument. No input is sent.

Each removal has `destructiveHint: true`.

## The tool putImage

`putImage` keeps an image in the byte storage of the target and gives its hash. It has the arguments `target`, `name?`, and exactly one of `pixels` and `svg`. `pixels` is `{ palette, rows, scale? }`: `palette` maps one character to a color, `rows` is a list of strings, and `scale` repeats each pixel (1 to 16). `pixels` gives a PNG. `svg` is SVG text, which the tool checks against an allow list. `name` is the name of the asset file of the first asset that uses the image.

The tool calls `put` of the `ByteWriter` of the target, which is the option `bytes` of `startToolServer`. `putImage` sends no input of the wish. The result is `{ ok, hash, mediaType, size, width?, height? }`. The option `byteIndexes` names the part of the byte index of each target. The default is `{ workbench: 'bytes', product: 'product-bytes' }`.

Error results:

- `The <target> has no byte storage.` when the option `bytes` has no entry for the target.
- `The call needs exactly one of the arguments "pixels" and "svg".`
- A text that names the argument (and for a pixel, its row and column) for an image that is not correct.
- `The byte storage could not keep the image: <message>` when `put` throws.
- `The wish session is closed.` when the session closes before `put`.

`putImage` has `destructiveHint: false` and `idempotentHint: true`: equal bytes give one hash.

## Use in the workbench

The `start` script of `@thrashplay/wishem-workbench-app` starts the tool server in the workbench process (`startToolServer({ hub, folders, bytes, port })`). It gives the hub of the workbench construct, the byte storage of each store (`bytes`), and the folders of the views and of the product scripts:

- `workbench`: the folder `--views`.
- `product` (only with `--product`): the folders `--product-views` and `--product-scripts`.

The script prints `wishem: tool server at <address>` before the address of the page, and exposes the server as `Workbench.tools`. The dev script `scripts/call-tools.ts` opens a wish session through `Workbench.tools` and sends the tool calls of a JSON file through the real transport. See the README of `workbench-app`.

## Example

The test `src/readme-example.test.ts` runs this example.

```ts
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { newWishId, startToolServer } from '@thrashplay/wishem-agent'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const hub = createHub({ subsystems: [createStore()] })
hub.start()

const server = await startToolServer({ hub, folders: {} })
const session = server.openSession(newWishId())

const client = new Client({ name: 'example', version: '1.0.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(session.url), {
    requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
  }),
)

const topics = await client.callTool({ name: 'guide', arguments: {} })
console.log(topics.structuredContent)

await client.close()
await session.close()
await server.close()
hub.stop()
```
