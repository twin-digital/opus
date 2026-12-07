## MODIFIED Requirements

### Requirement: The topic tasks gives a task handler and its context

The guide SHALL hold the topic `tasks`. It SHALL give `task(handler, options?)` with the value import, `timeLimit` (1 to 3600 seconds, default 120), the props as they were at the event, the context (`event`, `self`, the lookups, `ref`, `bytes.put`, `bytes.get`, `fetch`, `signal`, and `progress`), and the rule that a task returns its writes in the form of a handler result, which apply as one recorded input.

#### Scenario: The context and the writes

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `task`, `timeLimit`, `bytes.put`, `bytes.get`, `fetch`, `signal`, `progress`, and `through`, and says that a task has no other way to change the model

#### Scenario: The example of a task

- **WHEN** a test gives the `ts` example of `tasks` to the check, with a sidecar and a definition with the fields `service` and `image`
- **THEN** the check gives no problem, and the example calls the `fetch` of the context and returns a write of `image`

### Requirement: The topic tasks gives the network behavior and the declared secrets

The topic `tasks` SHALL say that a task uses the network only with the `fetch` of its context and the web globals that the check knows, that a task can read the clock and use `Math.random` because its result is recorded, and that a sidecar declares secrets with `sidecar.secrets` of `writeScript`. It SHALL say that the workbench shows `Needs a key` for a declared secret that the store does not hold, and that the text of how a task reads a secret comes with #1272 and #1358.

#### Scenario: The secrets in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `secrets`, `writeScript`, `Needs a key`, and the field `Key of <name>`, says that the text of how a task reads a secret comes with #1272 and #1358, does not say whether the context has a group `secrets`, and holds no example value of a secret

### Requirement: The topic tasks gives the behavior of fetch outside a task

The topics `tasks` and `script-api` SHALL say that a script has no global `fetch`, that the check refuses it with its problem text, and that a helper gets the `fetch` of the task as an argument of the type `TaskFetch`. The topic `tasks` SHALL say, for each host, what a global `fetch` of a script on the disk does, as the reason of the rule.

#### Scenario: Code that is not a task calls fetch

- **WHEN** an agent reads `tasks` and the paragraph of the synchronous handler in `script-api`
- **THEN** the text says that the check refuses a global `fetch`, names `TaskFetch`, and says that in the workbench on Node.js 26 the call fails with `ERR_ACCESS_DENIED`, that in a product construct on Node.js 25 or later and in each process on Node.js 24 the request goes out, the record does not hold it, and a replay sends it again, and that top-level code runs at each load
