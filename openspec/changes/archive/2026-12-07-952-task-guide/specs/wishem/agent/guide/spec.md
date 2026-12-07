## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, model-contract, packages, pixellab, renderers, script-api, sidecars, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

### Requirement: The guide and the system prompt give the check

The topics `script-api`, `view-api`, and `sidecars` SHALL tell the agent to check code with `checkScript` or `checkView`, and SHALL give what the code can import. The topic `sidecars` SHALL say how the check makes a prop map for a sidecar with no `props`. The topic `workbench-and-product` SHALL say that each target can have a scripts folder. The system prompt SHALL tell the agent to correct each problem of a check before it says that code is correct.

#### Scenario: What a script can import

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a script imports only files of its folder, types of `@thrashplay/wishem-scripts`, the value `task` of `@thrashplay/wishem-scripts`, and the packages of the `package.json` of its side (`product/` or `workbench/`), that a package of `devDependencies` gives types only, and that a value import of a file of the folder has the `.ts` path

#### Scenario: What a view can import

- **WHEN** an agent reads `view-api`
- **THEN** the topic says that a view imports only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`, and that a view of the target `workbench` also imports the components of the toolkit from `@thrashplay/wishem-ui` and from no subpath of it

#### Scenario: The examples pass the check

- **WHEN** a test gives each `ts` example of `script-api` and `tasks` and each `tsx` example of `view-api` and `renderers` to the check, with a sidecar and definitions that fit the example
- **THEN** the check gives no problem

#### Scenario: A guide example imports the toolkit

- **WHEN** an agent reads `view-api`
- **THEN** the topic has a `tsx` example of a workbench view that imports `Badge` from `@thrashplay/wishem-ui`, and the check of the target `workbench` gives it no problem

#### Scenario: No tool that writes code

- **WHEN** an agent reads the topics and the system prompt
- **THEN** no topic and not the system prompt says that no tool writes a script or a view, and none of them names the issue #1015

## ADDED Requirements

### Requirement: The topic tasks gives a task handler and its context

The guide SHALL hold the topic `tasks`. It SHALL give `task(handler, options?)` with the value import, `timeLimit` (1 to 3600 seconds, default 120), the props as they were at the event, the context (`event`, `self`, the lookups, `ref`, `bytes.put`, `bytes.get`, `signal`, and `progress`), and the rule that a task returns its writes in the form of a handler result, which apply as one recorded input.

#### Scenario: The context and the writes

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `task`, `timeLimit`, `bytes.put`, `bytes.get`, `signal`, `progress`, and `through`, and says that a task has no other way to change the model

#### Scenario: The example of a task

- **WHEN** a test gives the `ts` example of `tasks` to the check, with a sidecar and a definition with the fields `service` and `image`
- **THEN** the check gives no problem, and the example calls `fetch` with the `signal` of the context and returns a write of `image`

### Requirement: The topic tasks gives the run of a task

The topic `tasks` SHALL give the statuses `working`, `idle`, `failed`, and `interrupted` of the part `tasks`, that an error, a stop, and the time limit end a task with no writes, that one task runs for each component at a time, that a task on `start` runs at each start of the workbench, the warning of a task on `time/advance`, and that a rewind and a replay run no task again.

#### Scenario: The rules of a run

- **WHEN** an agent reads `tasks`
- **THEN** the topic holds the four statuses, the texts `The task was stopped.` and `The task did not end in <n> seconds.`, `start`, `time/advance`, and the rule of a replay

### Requirement: The topic tasks gives the network behavior and the declared secrets

The topic `tasks` SHALL say that a task uses the network and the web globals that the check knows, that a task can read the clock and use `Math.random` because its result is recorded, and that a sidecar declares secrets with `sidecar.secrets` of `writeScript`. It SHALL say that the workbench shows `Needs a key` for a declared secret that the store does not hold, and that the text of how a task reads a secret comes with #1272 and #1358.

#### Scenario: The secrets in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `secrets`, `writeScript`, `Needs a key`, and the field `Key of <name>`, says that the text of how a task reads a secret comes with #1272 and #1358, does not say whether the context has a group `secrets`, and holds no example value of a secret

### Requirement: The topic tasks gives the behavior of fetch outside a task

The topics `tasks` and `script-api` SHALL say, for each host (the workbench, a product construct, the record and replay, and Node.js 24 and 26), what happens when code that is not a task calls `fetch`.

#### Scenario: Code that is not a task calls fetch

- **WHEN** an agent reads `tasks` and the paragraph of the synchronous handler in `script-api`
- **THEN** the text says that such code passes the check; that in the workbench on Node.js 26 the call fails with `ERR_ACCESS_DENIED` and the workbench shows only the line `the script <name> has an asynchronous error`; that in a product construct on Node.js 25 or later and in each process on Node.js 24 the request goes out, the record does not hold it, and a replay sends it again; and that top-level `await fetch(...)` runs at each load

### Requirement: The topic tasks decodes base64 with atob

The topic `tasks` SHALL decode base64 with `atob` in its example and SHALL say not to use `Uint8Array.fromBase64`, `toBase64`, or `Temporal` while Node.js 24 is supported.

#### Scenario: Base64 in a task

- **WHEN** an agent reads `tasks`
- **THEN** the example decodes base64 with `atob`, and the text says not to use `Uint8Array.fromBase64`, `toBase64`, or `Temporal`

### Requirement: script-api and sidecars point to the topic tasks

The topic `script-api` SHALL say that a task is the exception to the rule that a handler is synchronous, and SHALL point to the topic `tasks`. The topic `sidecars` SHALL say that the agent declares the secrets of a script with `sidecar.secrets` of `writeScript`, that `[]` removes them, and that a write with no `secrets` keeps them.

#### Scenario: The exception of a task

- **WHEN** an agent reads `script-api`
- **THEN** the paragraph of the synchronous handler names `task()` and the topic `tasks`

#### Scenario: The secrets of a sidecar

- **WHEN** an agent reads `sidecars`
- **THEN** the item `secrets` names `writeScript`, `[]`, and the rule to keep the names

### Requirement: The system prompt gives the rules of a task and a secret

The system prompt SHALL tell the agent to read the topic `tasks` before it writes a task, to declare each secret of a task in `sidecar.secrets`, to tell the designer to add the key in the panel of the component type, to say in its reply that the use of a key is not documented yet when the topic `tasks` does not say that a task can read a key, and never to ask for the value of a secret or write one into code, a field, a sidecar, or a reply.

#### Scenario: The rules in the prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names the topic `tasks`, `sidecar.secrets`, and `Key of <name>`, and holds the rule to tell the designer when the use of a key is not documented, and a rule that the agent never asks for the value of a secret and never writes one
