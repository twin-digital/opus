# Design

## Context

See `proposal.md` for the reason. The marker issue #870 gives the decisions of the owner (**Agreed**) and the proposed tools (**Proposed**). The issue #874 gives the scope of this change.

These are the facts of `main` (commit `95ac7504`, with #843 and #895) that shape the design.

- `core/src/store.ts`: the store applies twelve inputs: `replace-model`, `add-entity`, `remove-entity`, `set-field`, `clear-field`, `add-reference`, `remove-reference`, `set-entity-enabled`, `set-component-enabled`, `add-asset`, `remove-asset`, and `set-asset-enabled`. No input adds a component type, a field, or a component. A change of the definitions is possible only with `replace-model`. Each refusal is an `InputRefusedError` with problems that have a `message` and a `path`. The messages of `validateModel` (`core/src/validate-model.ts`) give the kind and the ID of the owner (`Entity <ID>` or `Asset <ID>`) and the label of the component type and of the field, for example `Entity e_… has the value "ten" for the field "count" of "Counter", but the type of the field is "number"`.
- `core/src/model.ts` (#895): a `Model` has `definitions`, `entities`, and `assets`. An entity and an asset have the form `ComponentOwner`. An asset is not live: no handler gets an event for a component of an asset (`wishem/update/update-subsystem`). The seven field types are `FIELD_TYPES`: `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, and `asset`. A `bytes` field must have `accept`, a list of media types. An `asset` field can have `requires`, the ID of a component type. The inputs `set-field`, `clear-field`, `add-reference`, `remove-reference`, and `set-component-enabled` find a component in the entities and in the assets (D7 of #895). `NewComponentOwner` is the form of a new entity and of a new asset in an input. Each model literal of a test needs `assets: []`.
- `hub/src/types.ts`: `RecordedInput.source` is the ID of the input port that sent the input. An ID matches `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` (`hub/src/names.ts`). `Hub.attach` refuses an ID that is in use, and `Port.close` frees it. `SubmitResult` is `{ ok: true, seq }` or `{ ok: false, reason, problems }`.
- `host-nodejs/src/model-folder-storage.ts`: the storage subsystem writes only `state.json`, as `{ "entities": [...] }` when the store has no asset, and as `{ "entities": [...], "assets": [...] }` when it has one (D10 of #895). It compares the entities and the assets with the last read or write. While the definitions of the store differ from the files in `definitions`, it does not write `state.json` and prints `wishem: the definitions of the store differ from the files in definitions, so state.json is not written` (the hold of #570). The spec requirement "The storage subsystem writes no definition file" forbids a write in `definitions`. `sameDefinitionList` compares the definitions in their order. `readModelFolder` reads the definition files in the order of their names (`read-model-folder.ts`, `.sort()`), so the order of the definitions in the model is the order of the file names. #577 asks for the write of the definition files before an agent changes a definition through the hub.
- `workbench-app/scripts/start.ts`: `startWorkbench` prints `wishem: model <folder>`, `wishem: product <folder>`, `wishem: product scripts <folder>`, and `wishem: product views <folder>`, checks the product scripts in a child process (`checkProductScripts`, with a reaper next to it, #843) before the construct starts, starts the construct with `startConstruct` (stores `store` and `product`), attaches the construct manager with `childProcessLauncher({ productScripts })`, starts the Vite development server on `127.0.0.1`, and runs the generator of the view types. The views folder of the workbench is `src/views` (option `views`). `--product-views` gives the folder of the React views of the product. The link server accepts only an `Origin` of the loopback address (`host-nodejs/src/link-server.ts`, `isAllowedOrigin`). `WISHEM_TEST_HOLD_START=1` is the hold point of a start.
- `construct-manager/src/product-changes.ts`: a change of the definitions of the part `product`, or of the IDs, the types, or the order of the components of a common entity or asset, gives one `replace-model` to each running product construct. Else it gives part inputs, also for the assets (D12 of #895). Thus the new inputs of the store need no change in the construct manager. In a product construct, the update subsystem gives the events of the scripts by the rule of D7 of #843: a component that a `replace-model` adds gets `start` when it is live, a removed component gets no event, and a kept component gets `changed` for each mapped prop whose value changed.
- `update/src/update.ts`: the wrapped store declares the input types of `store.inputs` of the store (`createStore` of `core`). Thus each new input of `core` reaches the wrapped store of a product construct with no change in `update`.
- Each product construct process and each check process of #843 runs under the permission model with an empty environment, and a reaper (`startReaper` of `construct-manager/src/reaper.ts`) next to it. The reaper is a detached process: it kills its child when the parent ends, and it ends when its child ends (D18 of #843).
- `workbench-archive/src/archive/copy-rules.ts`: the archive copies `package.json`, `dist/`, `src/`, and the run-time files of the table `RUNTIME_FILES` of each Wishem package.
- The repository has no MCP package. The catalog has `zod` `^4.4.3` and `typescript` `^6.0.0`.

The MCP facts. They come from the documentation of the SDK (`ts.sdk.modelcontextprotocol.io/v2`), the packages on npm (read on 2026-11-28), and the specification revision 2026-07-28.

- `@modelcontextprotocol/server` 2.4.0 (2026-10-23) is the stable v2 line of the official TypeScript SDK. Its README says that it implements the revision 2026-07-28 and replaces the v1 package `@modelcontextprotocol/sdk` (1.32.2). It depends on `zod` `^4.2.0` and `@modelcontextprotocol/core` 2.4.0, and needs Node.js 20 or later.
- `createMcpHandler(factory, options?)` gives `{ fetch, close, notify, bus }`. The factory gets `{ era, authInfo, … }` and gives a new `McpServer` for each request. The option `legacy` is `'stateless'` by default: a 2025 client (for example 2025-06-18) gets an `initialize` result and is served with no session. The handler checks no `Host`, no `Origin`, and no token: `authInfo` passes through from the caller.
- `@modelcontextprotocol/node` 2.1.2 gives `toNodeHandler(handler)` (it passes `req.auth` as `authInfo`), `localhostHostValidation()`, and `hostHeaderValidation(names)`. It depends on `hono` and `@hono/node-server`.
- `McpServer.registerTool(name, { title, description, inputSchema, outputSchema, annotations }, handler)`. `inputSchema` is a Zod schema. A handler gives `{ content: [{ type: 'text', text }], structuredContent?, isError? }`. A result with `isError: true` is a normal result that the model reads.
- `@modelcontextprotocol/client` 2.4.0 gives `Client` and `StreamableHTTPClientTransport`.
- The specification (Streamable HTTP, "Security & Endpoint"): a server MUST validate the `Origin` header and answer `403` to a present `Origin` that is not valid; a local server SHOULD bind only to `127.0.0.1`; a server SHOULD authenticate each connection. The revision 2026-07-28 has no protocol session: each message is one POST.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #870 that is in the scope of #874: the tool server; the agent reads and changes the project only through its tools; each change is an input whose source is the wish; the store checks each change, and the tool gives the problem to the agent; the system prompt is one Markdown file; `guide` lists the topics, and each topic is one Markdown file in one folder.
- Each tool of the issue: `query`, `readScript`, `readView`, `addComponentType`, `addField`, `addEntity`, `addComponent`, `setField`, `setEnabled`, and the matching removals, and `guide`.
- The six first guide topics, and a test that each code example passes the type check.
- The security of the tool server: who can connect, and a test that a client outside the workbench cannot.
- The definitions that a tool changes are stored in the model folder (#577).
- An interface that the agent subsystem of #876 can use with no change: open a wish session, give its address and token to the adapter, and close it.

**Non-Goals:**

- The agent subsystem, the input `agent/wish`, the adapters, the undo of a wish, and the stop of a wish (#876).
- The tools that check and write code (`checkScript`, `checkView`, `writeScript`, `writeView`), and the code as a part of the state (#875). `readScript` and `readView` read the files in this change.
- Scripts of the workbench construct (#845). The target `workbench` has no scripts folder until #845.
- The wish box and the component type panel (#877, #878).
- The controls of the product panel that add and remove an entity or a component (#713).
- A change of a label or of the type of a field. The issue names no tool for it.
- The tools for the assets, and the assets in the result of `query` (#901). The asset support of the inputs `add-component`, `remove-component`, `remove-field`, and `remove-component-type` (#906, blocked by this change). See "What this change takes from #895".
- A tool server in a product build. `run.mjs` and `construct.mjs` of a product build do not import `agent`.

## What this change takes from #843

#843 is on `main` (commit `95ac7504`, archived in `openspec/changes/archive/2026-11-29-843-scripts-product-construct/`). The reconcile of the plan compared each row with the code of `main` on 2026-11-29. The decisions D1 to D19 in this table are the decisions of #843.

| Interface of #843                                                                                                                                                                                                                                                                                                                | Use in this change                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The files of a script: `<Name>.ts` and `<Name>.script.json` in a scripts folder; the sidecar `{ componentType, props }` (D1). The generator also writes `<Name>.script.gen.ts`                                                                                                                                                   | `readScript` reads the two files; `query` lists the scripts of each component type. The name rule of D9 does not match `<Name>.script.gen.ts`                                                                                        |
| `parseScriptSidecar(file, value): ScriptSidecar` and `ScriptSidecar` of `@thrashplay/wishem-scripts`                                                                                                                                                                                                                             | `query` and the warnings of a removal read the script sidecars                                                                                                                                                                       |
| `Script<P>`, `ScriptContext`, `ScriptEvent`, `Handler`, and `SCRIPT_EVENTS` (`time/advance`, `start`, `enable`, `disable`, `changed`) of `@thrashplay/wishem-scripts`; the event table of D5                                                                                                                                     | The topic `script-api`, its code examples, and the test that the event table names each event of `SCRIPT_EVENTS`                                                                                                                     |
| The rules of the events (D7): one event at most for each component and input; a component that keeps its ID and gets a different type is a removal and an addition (the retype rule)                                                                                                                                             | The topic `script-api` gives the events that the change tools cause in a running product construct (D19 of this change)                                                                                                              |
| A fault (D10): `attachScripts(hub, { onFault })` registers the listener before `update/start`; `ScriptsPort.onFault`; a refused `update/start` gives a `ScriptFault` with the script `update`; the line `the script <name> failed at the event <event>: <message>`                                                               | The topic `script-api` says what a fault does and which line it prints. No code of this change calls `attachScripts`                                                                                                                 |
| `PropMap` of `@thrashplay/wishem-core` (D3)                                                                                                                                                                                                                                                                                      | The type of a prop map in the results                                                                                                                                                                                                |
| `WorkbenchOptions.productScripts` and `--product-scripts <folder>` of `workbench-app/scripts/start.ts` (D12); the check of the product scripts in a child process before the construct starts                                                                                                                                    | The scripts folder of the target `product`. A start of a test with `--product-scripts` also runs the check process                                                                                                                   |
| The scripts `Count` and `Color` of the sample product, in `sample-product/scripts/` (D14)                                                                                                                                                                                                                                        | The tests of `query` and `readScript`, and the test guide                                                                                                                                                                            |
| The update subsystem declares each input type of the store that it wraps (D15; `store.inputs` in `update/src/update.ts`)                                                                                                                                                                                                         | The new store inputs reach the wrapped store of a product construct with no change in `update`                                                                                                                                       |
| The reaper `startReaper` (`construct-manager/src/reaper.ts`, D18): a detached process for each product construct process and each check process                                                                                                                                                                                  | A test of this change that starts the workbench with a product kills its own process group. Each reaper then ends by itself when its child ends (Task 7)                                                                             |
| The permission model and the empty environment of the product construct processes, of the check process, and of `construct.mjs` of a product build with `constructProcessOptions` (D18, D19); the read paths of D18, also the installed layout (the enclosing `node_modules` folder of a bundled package with no `dependencies`) | The token of a wish session stays in the memory of the workbench process. No variable and no file gives it to a script (D2). `agent` is not in the closure of the read paths of a checkout, and a product build holds no tool server |
| The requirements of `wishem/architecture/diagrams` that #843 modified (the container diagram with the reapers, the check process, and the product scripts folder; the component diagram of the workbench process)                                                                                                                | This change adds a requirement and modifies none. Task 7 adds the relationship from the workbench process to the product scripts folder to the container diagram                                                                     |

## What this change takes from #895

#895 (the assets) is on `main` (archived in `openspec/changes/archive/2026-11-29-895-assets-collection/`). Its design gives the list "When this change merges first, #874 needs these edits" (section "What to reconcile"). This change does each item of it:

- Each model literal of a test or a fixture of this change has `assets: []`.
- The write job of D8 writes `state.json` with the entities and then the assets (D10 of #895), and compares the entities and the assets together. `sameDefinitions` compares only `definitions`, by ID with no order (D8).
- The schema of a field of `addField` and of `addComponentType` has the seven field types, the key `accept` (a list of strings) for `bytes`, and the key `requires` (a component type ID) for `asset` (D11). The store checks the keys (D6 of #895).
- The topic `model-contract` gives the seven field types, `accept`, `requires`, and the collection `assets`, and says that an asset is not live and gets no event of a script. Its code examples pass the check of D14.
- The four inputs of #906 (`add-component`, `remove-component`, `remove-field`, and `remove-component-type`) do not handle an asset in this change (D6). #906 holds that work and turns each of the four requirements of `wishem/core/store` into a MODIFIED requirement. The requirement names and the payload keys of this change are the names that #906 uses: "An input adds a component to an entity", "An input removes a component", "An input removes a field from a component type", "An input removes a component type", and `AddComponentPayload` with `entity` (#906 adds `asset`).
- `query` gives no asset, and `setEnabled` takes no asset ID. #901 adds the tools for the assets.

## What this change shares with #896

#896 (the byte storage) is fully planned on the branch `worktree-896-byte-storage` and is not on `main`. The change that merges second merges `main` first, and reconciles with this list and with "What to reconcile" of the design of #896.

- Shared files: `host-nodejs/src/model-folder-storage.ts` (the write job: D8 of this change, and the steps of the asset files of D7 of #896), `host-nodejs/src/model-folder-storage.test.ts`, `host-nodejs/src/model-folder-storage.controlled.test.ts`, `host-nodejs/src/start-construct.test.ts`, `host-nodejs/README.md`; `core/src/store.ts`, `core/src/store.test.ts`, `core/src/store.hub.test.ts`, `core/src/index.ts`, `core/README.md`; `nodejs/wishem/docs/architecture/render.mjs` and `README.md` (the text of the storage subsystems in the container diagram and in the component diagram of the workbench process); `nodejs/wishem/CLAUDE.md`.
- Shared requirements: `wishem/host-nodejs/model-folder` (this change modifies "A change of the entities is written to state.json", "A write of the model folder does not come back as a change", and the requirements of the hold, adds "A change of the definitions is written to the definitions folder" and "The storage subsystem writes in an order that keeps the model folder correct", and removes "The storage subsystem writes no definition file"; #896 modifies "The store follows the model files" and adds "The asset files and the hidden store are not model data"); `wishem/core/store` (this change adds six inputs; #896 checks each hash of an input against a byte index, so `add-component` with a `bytes` value needs an entry); `wishem/architecture/diagrams` (this change adds "The diagrams show the tool server"; #896 modifies the container diagram and the component diagram of the workbench process).
- The write order: the steps of #896 go into the order of D8. The asset files are written before `state.json`, and the removal of an asset file comes after it, with the removals of D8. The write job knows the paths of the asset files of each step, so a read of an intermediate step sends no input.

## Approaches

Three ways to give the tools to the agent were considered.

1. **A tool server in the workbench process, over Streamable HTTP on `127.0.0.1` (selected).** The tool server reads the joined state and sends inputs through ports of the hub of the workbench, as each other part of the workbench process does. The agent of #876 is a child process that connects to it.
2. **A stdio server that the agent command starts.** Rejected: the stdio server is a new process that must reach the hub of the workbench through the link, with a second way to give the wish ID and the token. It adds a process for each wish, and the record still needs a port of the workbench for the source.
3. **The tools as function calls of an API, with no MCP.** Rejected: #870 agreed on a tool server (MCP). A later adapter for an API that is compatible with the OpenAI API can call the same tool functions as function calls (#870), so the tool functions are separate from the MCP binding (D11).

## Decisions

Each decision here is a decision of the planner, not of the owner. None is **Agreed**. The **Agreed** items of #870 bind each decision. The decisions settle these **Proposed** items of #870: the rows `guide`, `query`, `readScript`, `readView`, and the add, set, and remove tools of the table of tools; the first guide topics; the test of the code examples. The rows `checkScript`, `checkView`, `writeScript`, and `writeView` stay for #875.

### D1. The transport: Streamable HTTP on `127.0.0.1`, on its own port

The tool server listens on `127.0.0.1` only, on a port that the system selects (port 0), at the path `/mcp`. It is a separate HTTP server, not a path of the Vite development server.

- Alternative: a path of the page server (port 5173). Rejected: the page server serves the page to a web browser, and it passes paths to the hub. A separate server has no route from the page, and its own rules for `Origin`.
- `ToolServer.close()` calls `handler.close()` of `createMcpHandler` (it ends the open event streams) and `server.closeAllConnections()`, and then `server.close()`. Thus a close does not wait for a client that keeps a connection open.
- Alternative: a fixed default port with an option. Rejected: the agent subsystem of #876 gets the address in the process, so no person types it, and two workbenches on one computer do not conflict. No port of the table in `docs/autonomous-flow.md` changes. `WorkbenchOptions.toolPort` selects a port for a test only.

### D2. Who can connect: a token for each wish session, the loopback `Host`, and no `Origin`

The tool server applies these checks before the MCP handler, in this order:

1. The `Host` header must be `127.0.0.1:<port>` or `localhost:<port>`, where `<port>` is the port of the tool server. The check is an exact match. Else `403`. This stops DNS rebinding.
2. A request with an `Origin` header gets `403`. The agent is a command, not a web page, so no client of the tool server sends `Origin`. The specification allows a server to treat an `Origin` as not valid.
3. The `Authorization` header must be `Bearer <token>`, and the token must be the token of an open wish session. Else `401` with `WWW-Authenticate: Bearer`. The check compares the SHA-256 digests with `timingSafeEqual`.

A token is 32 random bytes of `randomBytes`, as base64url text. The workbench gives it only to the caller of `openSession`, in the process. The tool server prints no token and writes it to no file. The token is valid while the session is open. A refused request reaches no tool, so it sends no input.

These checks stop a web page of a different site (it cannot send the token, and its `Origin` is refused), a page that uses DNS rebinding (its `Host` is refused), a program on a different computer (the server listens only on `127.0.0.1`), and a local program that does not know the token. The token protects only the tool server. The link server of the workbench (`ws://127.0.0.1:4747/link` and `/link` of the page server) accepts each local client, with no `Origin` and no token, and a client of the link can send each store input. Thus the link stays the weaker way in, and a local program can change the model through the link with no token. The token also does not stop a program of the same user that can read the memory of the workbench process or the model folder. A script cannot get the token: each process that loads scripts has an empty environment and runs under the permission model (D18 of #843), and the token is in no variable and no file. An issue for a token on the link is recorded in "Follow-up".

- Alternative: no token, because the server is local. Rejected: each local program and each web page with DNS rebinding could change the project. The specification says that a server SHOULD authenticate each connection.
- Alternative: one token for the workbench. Rejected: the token then does not give the wish, and a token of an ended wish stays valid.
- Alternative: `localhostOriginValidation`, which accepts an `Origin` of the loopback address. Rejected: a page of the workbench has no reason to call the tool server, and a different local web server could serve a page with that `Origin`.

### D3. The source of a change is the wish: one input port for each wish session

`openSession(wish)` attaches one input port with the ID `wish` to the hub of the workbench. A wish ID has the form `wish-<UUID in lowercase>`, which is a correct ID of a subsystem. Each change of the session goes through that port, so `RecordedInput.source` is the wish ID. `WishSession.close()` closes the port. Thus the undo of #876 selects the inputs of a wish by their source, and the provenance (#711) reads the source from the record.

- Alternative: one port `agent`, and the wish ID in each payload. Rejected: each store input must then take and keep a key that is not a part of the model, and the record gives `agent` as the source, not the wish (**Agreed**: "Its source is the wish").
- Alternative: a new field of `RecordedInput` for the wish. Rejected: a change of the hub, the link, and the record for a value that the source already gives.

### D4. Each call of a change tool sends at most one input

A tool that adds a thing with parts (`addEntity` with components, `addComponentType` with fields) sends one input. Thus one call is one step of the record, the store checks the whole change, and a refused call changes nothing. A tool checks its arguments with its Zod schema before it sends the input. A refused input is not in the record.

### D5. The target is a required argument

Each tool other than `guide` has `target: 'workbench' | 'product'`. `workbench` is the store `store`, and `product` is the store `product`. The argument has no default, so the agent selects the target for each change, and its reply can tag each change "workbench" or "game" (#870, Proposed reply rule). With no product, a call for `product` gives `The workbench has no product.`

### D6. Six new store inputs (and the answer to #713)

The store gets `add-component-type`, `remove-component-type`, `add-field`, `remove-field`, `add-component`, and `remove-component` (see the spec `wishem/core/store` and "Interfaces").

- `addComponent` uses the input `add-component`. #713 plans this input and the input `remove-component` but has no plan or change. This change adds the two inputs, so #713 needs only the controls of the product panel. The finisher writes a comment on #713 that says this.
- `remove-field` removes the values of the field from each component of the type in the same input. A removal that leaves values is not a correct model, so the agent would need one `clearField` for each component first, and the undo would have many steps.
- `remove-component-type` is refused while a component has the type, with one problem for each such component. A removal of the components with the type would hide a large change in one call. The agent removes the components first, and each removal is visible in its reply.
- The definitions keep their order in the store: `add-component-type` and `add-field` add at the end, or at `index`.
- The assets (#895, reconciled after the plan): `add-component` and `remove-component` act only on the components of the entities, `remove-field` removes the values only from the components of the entities, and `remove-component-type` gives its problems only for the components of the entities. An asset component ID gives the refusal of a component that does not exist: `No entity has a component with the ID "<ID>"`. When the model after one of the four inputs is not correct because of an asset (an asset component holds a value of the removed field, or has the removed type), the store refuses the input with the problems of `validateModel`, which name the asset. A removal of a component type that a field `requires` is refused in the same way. Thus no input of this change makes a model with an asset incorrect, and #906 adds the asset support with the same names. Each entity and each asset that the input does not change stays the same object, and so does the list of the assets. Reason: #895 moved this work to #906, which is blocked by this change, and a refusal is easy to change into an action in #906.
- Alternative: the tools send `replace-model` with a changed model. Rejected: the record then holds a full model for each change, and a change of a different source between the read and the write is lost.

### D7. The tool server makes each new ID

The add tools make each ID with `randomUUID()` and the prefix of its kind (`ct_`, `fld_`, `e_`, `c_`), and give the IDs in the result. The agent does not give a new ID.

- Alternative: the agent gives the IDs. Rejected: a model writes a UUID with mistakes, and the store would refuse the change for a reason that is not in the wish.

### D8. The storage subsystem writes the definition files (#577)

When the definitions of the store differ from the definitions that were last read from or written to the folder, the write job of the storage subsystem writes the files in an order that keeps the model folder correct after each write. A model folder is correct when `validateModel` accepts the model that it holds. The order is:

1. Write each added definition, and each changed definition that removes no field.
2. Write `state.json`, when the entities or the assets differ. The file holds the entities, and then the assets when the store has one (D10 of #895).
3. Write each changed definition that removes a field, and remove the file of each removed definition.

Thus an addition (a new component type, a new field, a new component) writes the definition files first, and then `state.json`. A removal (a removed field with its values, a removed component type with its components) writes `state.json` first, and then the definition files. A change that adds and removes uses the order of the removal for the removed parts and the order of the addition for the added parts. After step 1 the folder holds the old entities and definitions that are a superset of the old definitions. After step 2 the folder holds the new entities and definitions that are a superset of the new definitions. Each folder is correct, so a stop or a crash between two writes leaves a folder that starts, and a read of the watch between two writes gives no problem line.

- The write job knows the folders of its own steps. A read that equals the old folder, a folder of an intermediate step, or the new folder of the job in progress sends no input. The file watch is not held.
- The byte storage of #896 adds the steps of the asset files to this order. See "What this change shares with #896".
- A `replace-model` that changes the type of a field has no order that keeps each folder correct (see Open Questions). No tool of this change sends it.

- A definition that has a file keeps its file name (the storage subsystem keeps the map from ID to file name of its last read, from `definitionFiles` of `readModelFolder`). A new definition gets `definitions/<ID>.json`. A removed definition loses its file. Each write uses a temporary file and a rename, as the write of `state.json` does. The storage subsystem makes the `definitions` folder when it does not exist.
- The comparison of two lists of definitions uses the IDs, with no order. `readModelFolder` gives the definitions in the order of the file names, and a new file `<ID>.json` sorts at a random position. With a comparison in order, the read after each write would replace the order of the store, as an input with the source `files`. A read that gives the same definitions in a different order keeps the order of the store and sends no input. After a new start, the order is the order of the file names. No part of Wishem gives a meaning to the order of the definitions (the order of the entities and of the components is the model order of #841; the definitions have no such rule). Task 2 checks this with a search of the uses of `definitions` in `nodejs/wishem/*/src`.
- The hold of #570 stays as a guard. It is true only when a write of a definition file fails, for example when the folder is read-only.
- A rewind writes the definitions of the store, as it writes `state.json`. A rewind to a sequence number before a hand edit of a definition file writes the old definition to that file.
- The keeper of the view types (`keepViewTypesCurrent` in `workbench-app/scripts/start.ts`) keeps the definitions of the store as its source (#577, last item). Reason: after this change the storage subsystem writes each change of the definitions, so the store and the folder differ only while a write is pending or after a failed write, and the store holds the definitions that the views get.

- Alternative: names that keep the order of the store (for example a number before the ID). Rejected: a person who renames a file then changes the order, and a person can name a file freely (the rule "The name of a definition file has no meaning"), so a name that holds a number is not kept.
- Alternative: `add-component-type` puts the new definition at the position of its file name. Rejected: the store then needs the file names, which are not a part of the model.

### D9. The read tools read the joined state and the files of the folders

`query` reads the part of the target through the port of the session. The scripts and the views of a component type come from the sidecars of the folders of the target: the product views folder (`--product-views`) and the product scripts folder (`--product-scripts`, #843) for `product`, and the views folder of the workbench (`src/views` of `workbench-app`) for `workbench`. The target `workbench` has no scripts folder until #845, so its scripts list is empty and `readScript` gives `The workbench has no scripts folder.` A sidecar that does not parse is not in the list, and the result holds a warning that names its file.

The result gives each field with its ID, its label, and its type, and with `accept` or `requires` when the field has the key (#895). Reason: the agent reads the definitions that `addField` writes, and a `bytes` field has no meaning with no `accept`. The result gives the entities and no asset, and the number of components of a component type counts the components of the entities. #901 adds the assets to `query`.

`readScript` and `readView` read `<name>.ts` with `<name>.script.json`, and `<name>.tsx` with `<name>.view.json`, at each call. A name must match `^[A-Za-z][A-Za-z0-9]*$`, and the real path of each file must be in the real path of the folder, so a symbolic link out of the folder gives an error result. #875 moves the source of the code into the state of the workbench construct; then these two tools read the state.

### D10. The form of a result

Each result has one text content with the JSON of the result, and the same value as `structuredContent`. One exception: for `guide` with a topic, the text content is the Markdown of the topic, and `structuredContent` is `{ "topic": ..., "text": ... }`.

- A change that the hub accepts: `{ "ok": true, "seq": <n>, …the new IDs, "warnings"?: [...] }`.
- A refused change: `isError: true` and the text `The store refused the change.` followed by one line for each problem: `- <message> (at <path joined with ".">)`. `structuredContent` is `{ "ok": false, "reason": "invalid", "problems": [...] }`.
- `not-running` (the hub stops): `The workbench is stopping, so the change was not made.`
- Arguments that the Zod schema refuses: the MCP SDK gives the error result of the validation, which names the argument. No input is sent.

### D11. The tool functions are separate from the MCP binding

`src/tools/` holds one function for each tool, with the arguments as a plain object and the result as a plain object (`ToolResult`). `src/mcp.ts` registers each function on an `McpServer` with its Zod schema. A later adapter for an API that is compatible with the OpenAI API (#870) can give the same functions as function calls. The Zod schemas are in `src/tools/schemas.ts`, and `z.toJSONSchema` of Zod 4 gives the JSON Schema of each one for such an adapter.

### D12. The guide: one folder, one file for each topic, read at each call

The folder is `guide/` of `@thrashplay/wishem-agent`. A topic is a file `<name>.md`, where `<name>` matches `^[a-z0-9]+(-[a-z0-9]+)*$`. `guide` reads the folder at each call, so a new file adds a topic with no restart. The list gives the name, the title (the first line that starts with `# `), and the summary (the first paragraph after the title) of each topic, in the order of the names. The option `guideFolder` of the tool server selects a different folder for a test.

### D13. The system prompt: one file

The file is `prompt/system.md` of `@thrashplay/wishem-agent`. The package exports `SYSTEM_PROMPT_FILE` (its absolute path) and `readSystemPrompt()`. The adapter of #876 gives the file to the agent. A test checks that the system prompt names each tool of the server in backticks, and no other tool name. The rules of the prompt:

- You are Wishem. You read and change the project only through the tools of the tool server. You have no other tool.
- Call `guide` before the first change of a wish, and read the topics that the wish needs.
- Each tool except `guide` needs the argument `target`. `product` is the game. `workbench` is the workbench itself. A tool has no default target (D1). When a wish names no target, the agent uses `product` and states the assumption in its answer.
- The agent cannot write a script or a view yet. The tools for these come later (#875). The agent reads them with `readScript` and `readView`.
- Each change is live. A change that the store refuses gives its problems. Correct the change and call the tool again.
- In the reply, say what you changed, tag each change "game" or "workbench", and state each assumption (rule R16).

### D14. The type check of the code examples

`src/guide-examples.test.ts` of `agent` reads each topic file, and takes each fenced block with the language `ts`, `tsx`, or `json`. It gives each `ts` and `tsx` block to the TypeScript compiler API as one module (`<topic>.<line>.ts` or `.tsx`) in memory, with the compiler options of the tsconfig of the package (`customConditions: ["source"]`, `jsx: react-jsx`, `strict`, `noEmit`). It reports each diagnostic with the file, the line of the block in the topic, and the text. It parses each `json` block with `JSON.parse`. The examples import only `@thrashplay/wishem-scripts` (`Script`) and `@thrashplay/wishem-renderer-react` (`ViewTools`), which are dev dependencies of `agent`. An example for a different renderer (PixiJS, Godot) uses the block language `text`, which the check does not take. An example declares the type of its props in the block. A test with a fixture topic that has a type error checks that the check can fail. The test runs in `pnpm test` of `agent`, so the CI job of the pull request runs it.

- Alternative: `tsc` on files that a script writes. Rejected: a script must then write files and clean them, and the line of the block is lost.
- Alternative: a marker that skips an example. Rejected: the issue asks for each code example.

### D15. A new private package `agent` in the layer "Hosts, renderers, and products"

`@thrashplay/wishem-agent` (`nodejs/wishem/agent`) holds the tool server, the guide, and the system prompt. It runs in Node.js. Its runtime dependencies are `core`, `hub`, `scripts` (#843), `@modelcontextprotocol/server`, `@modelcontextprotocol/node`, and `zod`. #876 adds the agent subsystem and the adapters to it. The `start` script of `workbench-app` starts the tool server.

- Alternative: the tool server in `workbench-app`. Rejected: `workbench-app` holds the page and its scripts, and the agent subsystem of #876 needs the tool server in a package that a test can use with no page.

### D16. The SDK version

The plan uses `@modelcontextprotocol/server` `^2.4.0`, `@modelcontextprotocol/node` `^2.1.2`, and `@modelcontextprotocol/client` `^2.4.0` (dev only), in the catalog of `pnpm-workspace.yaml`. Each one is older than one day, so the gate `minimumReleaseAge` of pnpm accepts it. The handler keeps `legacy: 'stateless'`, so a client of a 2025 revision works. The Claude command is the client of #876, and its revision is **Unverified**; this keeps both.

- Alternative: `@modelcontextprotocol/sdk` 1.32.2. Rejected: the README of v2 says that v2 replaces it, and v1 implements the 2025 revisions only.

### D17. The dev script `call-tools.ts` of the test guide

`workbench-app/scripts/call-tools.ts` takes the options of `start.ts` and `--calls <file>`. It starts the workbench in its own process with `startWorkbench`, opens one wish session with a new wish ID, connects a `Client` of `@modelcontextprotocol/client` with `StreamableHTTPClientTransport` and the header `Authorization: Bearer <token>`, sends each call, and prints `wishem: call <n> <tool>: ok <JSON>` or `wishem: call <n> <tool>: error: <text>`. Then it prints `wishem: the calls are done`, and keeps the workbench until `SIGINT` or `SIGTERM`. Thus the test guide sends tool calls through the real transport and the token, with no agent. The script is not a part of the workbench archive.

A string in the `arguments` of a call can refer to the result of an earlier call. The reference has the form `$<n>.<path>`: `<n>` is the number of the call (the first call is 1), and `<path>` is a list of names that are separated by dots. Each name selects a key of the `structuredContent` of that result, or an index when the value is a list. Examples: `"$5.componentType"` is the ID of the component type that call 5 made, and `"$5.fields.0"` is the ID of its first field. The rules:

- The script resolves a reference when it sends the call, after each earlier call ended. A reference works as a string value and as the key of an object (a key of `fields` is a field ID).
- The whole string is the reference. A string that holds `$` in a different form is not a reference. A string that starts with `$$` is the same string with one `$` removed.
- A reference to a call that did not run (a number that is not before the current call), to a call that gave an error result, or to a name that the result does not have is an error. The script prints `wishem: call <n> <tool>: error: The reference "<reference>" does not resolve: call <m> has no result.` or `... call <m> has no field "<name>".`, sends no call for that line, and continues with the next call.

### D18. A closed session sends no more inputs

`WishSession.close()` removes the token and closes the port. A call that did not submit its input gets `The wish session is closed.` The port refuses a submit after its close with `not-permitted`, so a call after the close can never send an input. The test option `holdBeforeSubmit?: (tool: string) => Promise<void>` of the tool server holds a call before its submit. It is the hold point of the test of a close during a call. Only a test sets it.

### D19. A removal names the sidecars that it affects

After an accepted `removeComponentType` or `removeField`, the tool reads the sidecars of the folders of the target, and gives one warning for each sidecar that names the removed component type, or that maps a prop to the removed field: `The script Color names the removed component type.`, `The view Count maps the prop count to the removed field.` The removal does not change a sidecar. #875 adds the tools that write code.

In a running product construct, a change of the part `product` gives the events of D7 of #843. The topic `script-api` gives these effects from the code of `update` and the spec `wishem/update/update-subsystem`, so that the agent can say them in its reply:

- `addEntity` and `addComponent`: `start` for each new live component. `addComponentType`, `addField`, and `addComponent` give a `replace-model` in the product construct (`productChanges`); a kept component gets `changed` only for a mapped prop whose value changed.
- `removeEntity` and `removeComponent`: no event for a removed component. `removeField`: the prop that a sidecar maps to the removed field has no value after it (D17 of #843).
- `setField` and `clearField`: `changed` for a mapped prop. `setEnabled`: `enable` or `disable`, or `start` for a component that is live the first time.
- A component of an asset gets no event.

## Interfaces

`@thrashplay/wishem-core` (`src/store.ts`):

```ts
export interface AddComponentTypePayload {
  componentType: ComponentTypeDefinition
  /** An integer from 0 to the number of definitions. Default: the end. */
  index?: number
}
export interface RemoveComponentTypePayload {
  componentType: Id
}
export interface AddFieldPayload {
  componentType: Id
  field: FieldDefinition
  /** An integer from 0 to the number of fields of the type. Default: the end. */
  index?: number
}
export interface RemoveFieldPayload {
  componentType: Id
  field: Id
}
/** `enabled` is optional, and the default is `true`. */
export type NewComponent = Omit<Component, 'enabled'> & { enabled?: boolean }
export interface AddComponentPayload {
  entity: Id
  component: NewComponent
  /** An integer from 0 to the number of components of the entity. Default: the end. */
  index?: number
}
export interface RemoveComponentPayload {
  component: Id
}

export interface StoreInputs {
  // … the twelve functions of `main`
  addComponentType(payload: AddComponentTypePayload): Input
  removeComponentType(payload: RemoveComponentTypePayload): Input
  addField(payload: AddFieldPayload): Input
  removeField(payload: RemoveFieldPayload): Input
  addComponent(payload: AddComponentPayload): Input
  removeComponent(payload: RemoveComponentPayload): Input
}
```

`NewComponentOwner.components` (the form of `NewEntity` and `NewAsset`) uses `NewComponent`, with no change of its form. `AddComponentPayload` has the key `entity`; #906 adds the key `asset`.

`@thrashplay/wishem-host-nodejs`: no change of the API. `attachModelFolderStorage` writes the definition files (D8).

`@thrashplay/wishem-agent` (root entry, Node.js):

```ts
export type Target = 'workbench' | 'product'

export interface TargetFolders {
  /** The absolute path of the folder of the React views and their sidecars. */
  views?: string
  /** The absolute path of the folder of the scripts and their sidecars. */
  scripts?: string
}

export interface ToolServerOptions {
  hub: Hub
  /** The store of each target. Default: `{ workbench: 'store', product: 'product' }`. */
  stores?: Readonly<Record<Target, string>>
  folders: Readonly<Partial<Record<Target, TargetFolders>>>
  /** Default 0: the system selects a port. */
  port?: number
  /** Default: `guide/` of the package. */
  guideFolder?: string
  /** For tests only: a call waits for this promise before it sends its input. */
  holdBeforeSubmit?: (tool: string) => Promise<void>
}

export interface WishSession {
  /** For example `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`. The source of each change of the session. */
  readonly wish: string
  /** For example `http://127.0.0.1:40123/mcp`. */
  readonly url: string
  /** The bearer token. Give it only to the client of this wish. */
  readonly token: string
  /** Gives the same promise on each call. */
  close(): Promise<void>
}

export interface ToolServer {
  /** For example `http://127.0.0.1:40123/mcp`. */
  readonly url: string
  /** Throws `WishSessionError` for a wish ID that is not correct or that an open session has. */
  openSession(wish: string): WishSession
  /** Closes each session, stops to listen, and releases the port. Gives the same promise on each call. */
  close(): Promise<void>
}

export class WishSessionError extends Error {}

/** Rejects when the server cannot listen. */
export const startToolServer: (options: ToolServerOptions) => Promise<ToolServer>
/** `wish-` and a new UUID. */
export const newWishId: () => string
export const isWishId: (value: string) => boolean

export const TOOL_NAMES: readonly string[]

export const GUIDE_FOLDER: string
export interface GuideTopic {
  readonly name: string
  readonly title: string
  readonly summary: string
}
export const listGuideTopics: (folder?: string) => Promise<GuideTopic[]>
/** Rejects with `GuideTopicError` for a topic that does not exist. */
export const readGuideTopic: (name: string, folder?: string) => Promise<string>
export class GuideTopicError extends Error {}

export const SYSTEM_PROMPT_FILE: string
export const readSystemPrompt: () => Promise<string>
```

The tool functions (`src/tools/`, not exported from the root entry):

```ts
export type ToolResult =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly text: string; readonly value?: Readonly<Record<string, unknown>> }

export interface ToolContext {
  readonly port: Port
  readonly stores: Readonly<Record<Target, string>>
  readonly folders: Readonly<Partial<Record<Target, TargetFolders>>>
  readonly guideFolder: string
  readonly isOpen: () => boolean
  readonly holdBeforeSubmit?: (tool: string) => Promise<void>
}

export type Tool<A> = (context: ToolContext, args: A) => Promise<ToolResult>
```

The arguments of the tools (Zod schemas in `src/tools/schemas.ts`):

```ts
type FieldType = 'string' | 'number' | 'boolean' | 'reference' | 'reference-list' | 'bytes' | 'asset' // FIELD_TYPES of core
/** `accept` only with `bytes`, `requires` only with `asset`. The store checks the keys (D6 of #895). */
type NewField = { label: string; type: FieldType; accept?: string[]; requires?: Id }
type Value = string | number | boolean | string[]

guide: { topic?: string }
query: { target: Target; componentType?: Id }
readScript: { target: Target; name: string }
readView: { target: Target; name: string }
addComponentType: { target: Target; label: string; fields?: NewField[]; index?: number }
removeComponentType: { target: Target; componentType: Id }
addField: { target: Target; componentType: Id; index?: number } & NewField
removeField: { target: Target; componentType: Id; field: Id }
addEntity: {
  target: Target
  components?: { type: Id; fields?: Record<Id, Value>; enabled?: boolean }[]
  enabled?: boolean
  index?: number
}
removeEntity: { target: Target; entity: Id }
addComponent: { target: Target; entity: Id; type: Id; fields?: Record<Id, Value>; enabled?: boolean; index?: number }
removeComponent: { target: Target; component: Id }
setField: { target: Target; component: Id; field: Id; value: Value }
clearField: { target: Target; component: Id; field: Id }
setEnabled: { target: Target; id: Id; enabled: boolean }
```

`@thrashplay/wishem-workbench-app` (`scripts/start.ts`):

```ts
export interface WorkbenchOptions {
  // … the options of `main` and of #843
  /** The port of the tool server. Default 0: the system selects a port. Only a test sets it. */
  toolPort?: number
}

export interface Workbench {
  pageUrl: string
  linkUrl: string
  /** The tool server of the agent. */
  tools: ToolServer
  close(): Promise<void>
}
```

### The result of query

```json
{
  "target": "product",
  "componentTypes": [
    {
      "id": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
      "label": "Color",
      "fields": [{ "id": "fld_694d6cb2-97e8-444e-961e-aa76744837fb", "label": "color", "type": "string" }],
      "scripts": [{ "name": "Color", "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" } }],
      "views": [
        { "name": "ClearColor", "kind": "react", "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" } }
      ],
      "components": 1
    }
  ],
  "entities": [
    {
      "id": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
      "enabled": true,
      "components": [
        {
          "id": "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94",
          "type": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
          "typeLabel": "Color",
          "enabled": true,
          "fields": [{ "id": "fld_694d6cb2-97e8-444e-961e-aa76744837fb", "label": "color", "value": "#1d4ed8" }]
        }
      ]
    }
  ],
  "warnings": []
}
```

This is the result with `componentType` set to the ID of `Color`. A field with no value is not in `fields`.

## Data Model

New: the six payloads of the store and `NewComponent`, `WishSession`, `GuideTopic`. No persisted schema changes: a definition file and `state.json` keep their form. The storage subsystem writes more files (D8).

```mermaid
classDiagram
  class ToolServer { url; openSession(wish); close() }
  class WishSession { wish: wish-UUID; url; token; close() }
  class Port { id = wish ID; kind: input }
  class RecordedInput { seq; source = wish ID; type; payload }
  class Store { definitions; entities }
  class GuideTopic { name; title; summary }
  ToolServer "1" *-- "*" WishSession : open sessions
  WishSession "1" --> "1" Port : sends inputs through
  Port "1" --> "*" RecordedInput : is the source of
  RecordedInput "*" --> "1" Store : changes
  ToolServer "1" --> "*" GuideTopic : reads at each call
```

```mermaid
stateDiagram-v2
  [*] --> Open : openSession(wish), new token, port attached
  Open --> Open : a tool call (a token check, at most one input)
  Open --> Closed : close() of the session, or close() of the server
  Closed --> [*] : token removed, port closed, a call gives "The wish session is closed."
```

## The path of a tool call

```mermaid
sequenceDiagram
  participant C as MCP client (agent of #876, or call-tools.ts)
  participant T as Tool server
  participant P as Port of the session (wish-…)
  participant H as Hub of the workbench
  participant S as Storage subsystem of product
  participant M as Construct manager
  C->>T: POST /mcp tools/call addField (Bearer token)
  T->>T: Host, Origin, and token checks
  alt a check fails
    T-->>C: 401 or 403, no input
  end
  T->>T: Zod check of the arguments, new field ID
  T->>P: submit product/add-field
  P->>H: input with the source wish-…
  alt the store refuses
    H-->>P: { ok: false, problems }
    P-->>T: problems
    T-->>C: isError: true, "The store refused the change." and the problems
  else the store accepts
    H-->>P: { ok: true, seq }
    T-->>C: { ok: true, seq, field }
    H->>S: applied
    S->>S: writes definitions/<file>.json, then state.json when the entities changed
    H->>M: applied
    M->>M: productChanges gives replace-model to each running product construct
  end
```

## The C4 container level after the change

This change adds no container. The workbench process gets the tool server, a new part with its own port. The client of the tool server in this change is `call-tools.ts`, which runs in a workbench process. The agent of #876 is a later container. The text and the table row of the workbench process change, and the workbench process gets one new relationship: it reads the product scripts folder, because `query` and `readScript` read the script files and their sidecars. The relationships from the workbench process to the two model folders keep their labels ("Reads, watches, and writes"), which now also cover the definition files (D8). The elements of #843 (the reapers, the check process, the product scripts folder, and the construct process of a product build) do not change. The diagram below shows the elements of `render.mjs` on `main` (commit `95ac7504`) and the changes of this change. It leaves out the Godot export, the Godot runner, and the PixiJS and React sample containers, which do not change.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  subgraph wishem [Wishem]
    page[Page: React, web browser]
    wbp[Workbench process: Node.js. Runs the constructs, serves the page, and serves the tool server of the agent on 127.0.0.1]
    pcp[Product construct process: Node.js]
    reaper[Reaper: Node.js]
    check[Check process: Node.js]
    cmd[Wishem command process: Node.js]
    model[(Model folder)]
    pmodel[(Product model folder)]
    pscripts[(Product scripts folder)]
    build[(Product build)]
    ppage[Product page: React, web browser]
    cproc[Construct process: Node.js]
    breaper[Reaper of a build: Node.js]
    pproc[Product process: Node.js]
    writer[Archive writer: Node.js]
    archive[(Workbench archive)]
  end
  designer -->|Starts and stops| wbp
  designer -->|Edits files| model
  designer -->|Edits files| pmodel
  designer -->|Looks at| page
  page -->|Gets page code, connects to the hub and to each product construct| wbp
  wbp -->|Reads, watches, and writes| model
  wbp -->|Reads, watches, and writes| pmodel
  wbp -->|Reads: new, the tool server| pscripts
  wbp -->|Starts, stops, and reaches the hub: child process, link over IPC| pcp
  wbp -->|Starts: child process, detached| reaper
  wbp -->|Starts: child process| check
  reaper -->|Kills| pcp
  reaper -->|Kills| check
  pcp -->|Reads| pscripts
  check -->|Reads| pscripts
  cmd -->|Starts| pcp
  cmd -->|Starts| check
  cmd -->|Reads| pscripts
  enduser -->|Runs| pproc
  pproc -->|Starts| cproc
  pproc -->|Starts| breaper
  breaper -->|Kills| cproc
  cproc -->|Reads| build
  ppage -->|Page code, link| cproc
  writer -->|Writes| archive
```

The relationship from the workbench process to the product scripts folder is the only new relationship. Task 7 adds it to `render.mjs` with the label "Reads [file system]", and checks that no relationship line crosses a label that the base (`origin/main`) does not cross.

## Examples

A call of `addComponentType` (MCP revision 2026-07-28, after the change):

```http
POST /mcp HTTP/1.1
Host: 127.0.0.1:40123
Authorization: Bearer 3q2-7wEAAZ…(43 characters)
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/call
Mcp-Name: addComponentType

{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"addComponentType","arguments":{"target":"product","label":"Flicker","fields":[{"label":"rate","type":"number"},{"label":"on","type":"boolean"}]},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"wishem-call-tools","version":"0.0.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}
```

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\"ok\":true,\"seq\":12,\"componentType\":\"ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80\",\"fields\":[\"fld_7a1e2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b\",\"fld_9b8c7d6e-5f4a-4b3c-9d2e-1f0a9b8c7d6e\"]}"
      }
    ],
    "structuredContent": {
      "ok": true,
      "seq": 12,
      "componentType": "ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80",
      "fields": ["fld_7a1e2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b", "fld_9b8c7d6e-5f4a-4b3c-9d2e-1f0a9b8c7d6e"]
    }
  }
}
```

A call of `setField` that the store refuses (the text of the problem comes from `validateModel` of `main`):

```json
{
  "content": [
    {
      "type": "text",
      "text": "The store refused the change.\n- Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the value \"ten\" for the field \"count\" of \"Counter\", but the type of the field is \"number\" (at entities.0.components.0.fields.fld_ef085a2e-22ef-4409-bac4-9cd5648d0705)"
    }
  ],
  "structuredContent": {
    "ok": false,
    "reason": "invalid",
    "problems": [
      {
        "message": "Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the value \"ten\" for the field \"count\" of \"Counter\", but the type of the field is \"number\"",
        "path": ["entities", 0, "components", 0, "fields", "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705"]
      }
    ]
  },
  "isError": true
}
```

The implementer of Task 5 copies the exact text of the problem from a run, because the prefix of the message (`Entity …`) comes from `validateModel` and this example gives its form, not a run.

A request with no token (after the change):

```text
$ curl -s -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:40123/mcp -H 'Content-Type: application/json' -d '{}'
401
$ curl -s -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:40123/mcp -H 'Origin: http://example.com' -H "Authorization: Bearer $TOKEN" -d '{}'
403
```

A session of `call-tools.ts` (after the change):

```text
$ pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/call-tools.ts --product /tmp/try/model --product-views /tmp/try/views/react --product-scripts /tmp/try/scripts --calls tests/fixtures/guide-calls.json
wishem: model /…/workbench/model
wishem: product /tmp/try/model
wishem: product scripts /tmp/try/scripts
wishem: product views /tmp/try/views/react
wishem: product: 2 component types, 1 entity
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:40123/mcp
wishem: workbench at http://127.0.0.1:5173/
wishem: call 1 guide: ok {"topics":[{"name":"model-contract",…}]}
wishem: call 2 addComponentType: ok {"ok":true,"seq":3,"componentType":"ct_…","fields":["fld_…"]}
wishem: call 3 setField: error: The store refused the change.
- … has the value "ten" for the field "count" of "Counter", but the type of the field is "number" (at …)
wishem: the calls are done
```

The exact counts line comes from `describeCounts` of `main`. The lines of the product scripts and the product views come from `startWorkbench` of `main`; the check process of the product scripts prints a line `wishem: check: …` only for an output line of the check. Task 7 copies the real lines into the README of `workbench-app`.

## UI

This change adds no user interface. The page does not change. The product panel shows a new component type and a new entity that a tool adds, as it shows a change of the store now.

## Failure Modes

| Failure                                                     | Behavior                                                                                                                                                                       | Recovery                                                                               |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| The tool server cannot listen                               | `startWorkbench` prints `wishem: the tool server cannot start: <reason>`, stops each part that it started, and fails                                                           | The person corrects the cause and starts again                                         |
| A request with no token, a wrong token, or a closed session | `401`, no input                                                                                                                                                                | The client of #876 gets a new session for a new wish                                   |
| A request with `Origin`, or a `Host` that is not loopback   | `403`, no input                                                                                                                                                                | None. It is an attack or a wrong client                                                |
| Arguments that the schema refuses                           | Error result that names the argument, no input                                                                                                                                 | The agent corrects the call                                                            |
| The store refuses the input                                 | Error result with each problem, no input in the record                                                                                                                         | The agent corrects the change                                                          |
| No product is mounted                                       | `The workbench has no product.`                                                                                                                                                | The agent uses `workbench`, or says that no product is open                            |
| The hub stops during a call                                 | `The workbench is stopping, so the change was not made.`                                                                                                                       | None                                                                                   |
| The session closes during a call                            | A call that did not submit gives `The wish session is closed.`; an input that the hub accepted stays                                                                           | #876 decides what a stopped wish keeps (#870: the changes that were made stay)         |
| Two calls of one session at the same time                   | The hub queue gives each input its own sequence number, in the order of the submits. Each call sees the result of its own input                                                | None needed                                                                            |
| A retried call (the client sends the same call again)       | An add call is not idempotent: a second call adds a second thing with new IDs. A set call with the same value gives the same part. A remove call of a removed thing is refused | The agent reads `query` before a retry. The result of the first call gives the new IDs |
| A file of a folder cannot be read                           | Error result that names the file                                                                                                                                               | The person corrects the file                                                           |
| A sidecar that does not parse                               | `query` skips it and gives a warning that names the file                                                                                                                       | The person corrects the sidecar                                                        |
| A write of a definition file fails                          | The storage subsystem prints a line that names the file, holds `state.json`, and prints the hold line                                                                          | The next change of the definitions or the entities writes again                        |
| A rewind before a hand edit of a definition file            | The storage subsystem writes the definition of the store to the file                                                                                                           | A person edits the file again                                                          |

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                          |
| -------------------------------------- | -------------------- | ----- | -------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | Private              | Minor | Six new store inputs and their payload types                                                 |
| `@thrashplay/wishem-host-nodejs`       | Private              | Minor | The storage subsystem writes the definition files and compares the definitions with no order |
| `@thrashplay/wishem-agent` (new)       | Private              | Minor | The tool server, the guide, and the system prompt                                            |
| `@thrashplay/wishem-workbench-app`     | Private              | Minor | `startWorkbench` serves the tool server; the dev script `call-tools.ts`                      |
| `@thrashplay/wishem-workbench-archive` | Private              | Patch | The archive holds `guide/` and `prompt/` of `agent`                                          |
| `@thrashplay/wishem-docs-check`        | Private              | Patch | `agent` in its `devDependencies`, so the check of the architecture document covers it        |
| `@thrashplay/wishem-command`           | Private              | Patch | `wishem start` runs the storage subsystem, which now writes the definition files             |

No package is published. No breaking change: each new input and each new option is an addition. The removed requirement "The storage subsystem writes no definition file" changes a behavior of `host-nodejs` that no package depends on.

The changesets (one for each distinct change, `~/.claude/rules/changesets.md`):

- The plan: an empty changeset (this commit).
- `core`: the inputs that add and remove a component type; the inputs that add and remove a field; the inputs that add and remove a component (three changesets).
- `host-nodejs`: the storage subsystem writes the definition files (one changeset).
- `agent`: the new package with the tool server and its access rules; the read tools; the change tools; the field types `bytes` and `asset` with `accept` and `requires` in `addField` and `addComponentType` (#895); the guide and its first topics; the system prompt (six changesets).
- `workbench-app`: the `start` script serves the tool server; the dev script `call-tools.ts` (two changesets).
- `workbench-archive`: the archive holds the guide and the system prompt (one changeset).
- `docs-check`: the check covers the package `agent` (one changeset).
- `command`: a consumer bump (patch) for the change of the behavior of the storage subsystem in `wishem start` (one changeset).

## Issues of the same files

No open issue of the type `Bug` with the label `app:wishem` exists (checked again on 2026-11-29 with `gh api repos/twin-digital/opus/issues?labels=app:wishem`). These open issues touch the same files or behavior:

- #896 (the byte storage): see "What this change shares with #896".
- #906 (the asset support of four inputs of this change): blocked by this change. See "What this change takes from #895".
- #901 (the tools of the agent for assets): it adds the assets to `query` and the tools for the assets, and a guide topic `assets`.
- #886 (the Minor findings of the review of #841): its items are in `core/src/validate-model.ts` and `core/src/store.ts`. An implementer of this change does not fix them.

- #577 (the model folder writes the definition files): this change does it (D8). The pull request closes #577.
- #713 (add and remove an entity or a component in the product panel): this change adds the inputs `add-component` and `remove-component`. #713 keeps the controls of the panel. The finisher writes a comment on #713.
- #711 (the provenance of a change in the authored state): the record gives the wish as the source of each change. #711 stays open; it is about the authored state.
- #876 (the agent subsystem and the Claude adapter): it uses `startToolServer`, `openSession`, `SYSTEM_PROMPT_FILE`, and the tool functions of D11.
- #875 (code as state): it moves the source of `readScript` and `readView` into the state, and adds the tools that write code.

## The test guide

Each expected result is the result after the change, because the tool server, the new inputs, and the write of the definition files do not exist on `main`. The text of the problem of the store in step 2 comes from `validateModel` of `main`, read in the code and not in a run. The line of the hold in step 8 comes from `model-folder-storage.ts` of `main`, read in the code.

Prepare: copy `nodejs/wishem/sample-product/model`, `views/react`, and `scripts` to a new folder, for example `/tmp/try/`.

1. Run `cd nodejs/wishem/workbench-app`. Then run `node scripts/call-tools.ts --product /tmp/try/model --product-views /tmp/try/views/react --product-scripts /tmp/try/scripts --calls tests/fixtures/guide-calls.json`. Expected: the line `wishem: tool server at http://127.0.0.1:<port>/mcp` before `wishem: workbench at …`, then one line for each call, then `wishem: the calls are done`. No line holds a token.
2. The calls of `guide-calls.json`, in order: `guide`; `guide` with `script-api`; `query` for `product`; `readScript` `Color`; `addComponentType` `Flicker` with `rate` (`number`); `addEntity` with a `Flicker` component and `rate` 2 (the arguments name the IDs that call 5 made, with the references `"$5.componentType"` for the type and `"$5.fields.0"` for the key of the field, D17); `addField` `alpha` (`number`) to `Color`; `setField` of the count with `"ten"`; `setEnabled` of the `Counter` component with `false`; `readScript` `../secret`; `guide` `physics`. Expected: calls 1 to 7 and 9 are `ok`; call 8 is `error: The store refused the change.` with the problem of `validateModel`; call 10 is an error that names the form of a name; call 11 is `error: No guide topic has the name "physics". The topics are: model-contract, renderers, script-api, sidecars, view-api, workbench-and-product.`
3. Open the address of the page. Expected: the product panel shows the entity with `Flicker`, and the `Counter` component with its `Enabled` checkbox clear. The stage shows the color that the script `Color` sets, and no count, because the `Counter` component is disabled.
4. Look at `/tmp/try/model/definitions/`. Expected: a new file `ct_<UUID>.json` for `Flicker`; the file of `Color` holds the fields `color` and `alpha`. `state.json` holds the new entity. The terminal shows no line that names `definitions` and `state.json`.
5. In a second terminal, send `curl -s -o /dev/null -w '%{http_code}\n' -X POST <address> -H 'Content-Type: application/json' -d '{}'`. Expected: `401`.
6. Add the file `nodejs/wishem/agent/guide/try.md` with the first line `# Try`. Run step 1 again with a calls file that holds only `guide`. Expected: the list names `try`, between `sidecars` and `view-api`. Remove the file.
7. Stop with Ctrl+C. Expected: the `node` process ends with exit code 0 (`echo $?` in the terminal, when `node` runs in the foreground), and `curl` to the address of the tool server gives a refused connection. In the same folder, run `node scripts/start.ts --product /tmp/try/model`, and stop it with Ctrl+C. Expected: the line `wishem: product: 3 component types, 2 entities`, the model holds `Flicker` and `alpha`, the start has no problem, and the exit code is 0. Do not start the scripts with `pnpm exec`: `pnpm` reports exit code 130 after an interrupt.
8. Make `/tmp/try/model/definitions` read-only (`chmod a-w`), run `call-tools.ts` with a calls file that holds one `addField`. Expected: a line that names the definition file and the reason, and the line `wishem: product: the definitions of the store differ from the files in definitions, so state.json is not written`. Make the folder writable again.

The automated test of the guide is `workbench-app/src/call-tools.guide.test.ts` (Task 7). It runs steps 1, 2, 4, 5, and 7 with a real child process of `call-tools.ts`, ports 0 for the page, the hub, and the tool server, and a folder of `mkdtemp`. Its margins: the test timeout is 140 seconds. The wait for `wishem: the calls are done` has a limit of 45 seconds. The wait for the `401` of the test process has a limit of 5 seconds. The wait for the exit after `SIGTERM` has a limit of 15 seconds. The test then starts the `start` script again. That start has a wait of 45 seconds for `wishem: workbench at`, and its exit after `SIGTERM` has a limit of 15 seconds. The sum of the waits (125 seconds) is below the test timeout. Each limit is far above the measured time (the file takes about 3 seconds). The file has only this test, so the file ends in less than 150 seconds. The test starts the child in its own process group, and `afterEach` kills the group with `SIGKILL` when it still runs, and removes the folder, on a pass and on a failure. The reaper of the check process of #843 is a detached process in its own group: it checks its child about each 500 ms and ends by itself when its child ends (D18 of #843), so the kill of the group leaves no process. The test waits for printed lines, not for a delay or a poll. The test sends no signal during the start, so it needs no hold point; the existing `WISHEM_TEST_HOLD_START=1` stays the hold point of each test of a signal during the start. The rewind tests of Task 1 and Task 2 use restored values that differ from the current values (a field `color` with `#1d4ed8` before and no value after, a label `Color` before and `Tint` after).

## Risks / Trade-offs

- [The definitions change their order after a new start] → No part of Wishem gives a meaning to the order of the definitions (D8). Task 2 checks the uses. A later change that needs an order of the definitions adds it to the model.
- [A rewind writes over a hand edit of a definition file] → This is the rule of `state.json` now. The terminal shows no line. A person who edits files and rewinds the construct gets the state of the record, as the record is the source of the state.
- [An add call is not idempotent] → The result gives the new IDs, and the system prompt tells the agent to read `query` before a retry.
- [`@modelcontextprotocol/node` brings `hono` and `@hono/node-server`] → Two more third-party packages in the workbench archive and its notices. The alternative is a hand-written conversion of a Node.js request to a web `Request`, which is code that the SDK already tests.
- [The token is in the memory of the workbench process and of the agent process] → A program of the same user can read it. That program can also edit the model folder (D2).
- [The link server accepts each local client with no token] → The token protects only the tool server (D2). The follow-up issue adds a token to the link.
- [The revision of the MCP client of the Claude command is not known] → The handler serves both eras (D16). #876 verifies the command.
- [#896 or #906 merges first and changes the same files] → "What this change shares with #896" and "What this change takes from #895" name each shared file and requirement. The change that merges second reconciles.
- [An input of this change meets an asset] → The store refuses the input with the problems of `validateModel` (D6), so no model with an asset becomes incorrect. #906 adds the asset support.

## Migration Plan

No data migration. A model folder of `main` works as before: the storage subsystem now also writes the definition files after a change through the hub. A person who wants no write of the definitions sends no input that changes them; a hand edit is read as before. Rollback: revert the pull request. The definition files that the change wrote stay correct for `main`.

## Blueprint changes

- `docs/glossary.md`: the terms **Wish** (a request of the designer that the agent makes into changes; #870 uses the word, but it has no **Agreed** text that defines it), **Tool (of the agent)** (one operation of the tool server; it is not a tool of a view (`ViewTools`) and not a panel tool of `workbench-app` (`src/tools/`), and the entry of the glossary names these other uses), **Wish session** (the connection of one wish to the tool server, with its token and its input port), **Tool server** (the MCP server of the workbench, through which the agent reads and changes the project), and **Guide topic** (one Markdown file of the guide).
- `docs/architecture/README.md`: see Task 3 and Task 7.
- The README of `core`, `host-nodejs`, `agent`, `workbench-app`, and `workbench-archive`, and `nodejs/wishem/CLAUDE.md` (the list of packages).

## Open Questions

None. No decision of this plan changes an **Agreed** item of #870.

Decision of the lead agent: a `replace-model` that changes the type of a field and the values of that field in one input has no write order that keeps each folder correct (D8). No tool of this change sends it, because no tool changes the type of a field. This change accepts the window between the two writes for that input. The change that adds a tool that changes the type of a field decides how to close the window (for example, a hold of the file watch for that input). Reason: a user does not see the window in this change, and the decision is easy to change later.

## Follow-up

- A comment on #713: the inputs `add-component` and `remove-component` exist; #713 needs only the controls of the product panel.
- #876: verify the MCP revision of the Claude command, and that `claude -p` sends the header `Authorization` of an HTTP server of `--mcp-config`. #876 must not give the token on the command line of `claude -p`, because other users of the computer can read the arguments of a process in `/proc`. #876 must also verify that the client sends no `Origin` header.
- A new issue (`app:wishem`, type `Task`): a token on the link server, so that the link is not weaker than the tool server. The finisher creates it.
