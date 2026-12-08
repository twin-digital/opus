## ADDED Requirements

### Requirement: The topic tasks gives the new assets of a task result

The topic `tasks` SHALL give the key `newAssets` of a task result: its form, `product: true`, the order of the writes, `newId` in the context, a reference to a new asset in the same result, no write after a refusal, the refusal texts, and the IDs in a replay. It SHALL hold one `ts` example of a task that adds a candidate and a product asset, after the first `ts` example of the topic.

#### Scenario: The text of the new assets

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `newAssets`, `product: true`, `newId`, and the text `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`

#### Scenario: The example of the new assets

- **WHEN** a test gives the `ts` example of the new assets to the check, with a sidecar and definitions with the fields `prompt`, `service`, `target` (requires `bytes` of the type `bytes` that accepts `image/*`), `outputs`, and `picked`
- **THEN** the check gives no problem, and the example returns `newAssets`, `outputs`, `picked`, `target`, and `through`

### Requirement: The topic script-api names the reserved key newAssets

The topic `script-api` SHALL say that `newAssets` is a reserved name of a prop map, as `through` is, and that only the result of a task can hold it, with the fault `The key "newAssets" is only for the result of a task.` and a pointer to the topic `tasks`.

#### Scenario: The reserved key

- **WHEN** an agent reads `script-api`
- **THEN** the item of the reserved name names `through` and `newAssets`, and the text names the topic `tasks`

## MODIFIED Requirements

### Requirement: The topic tasks gives a task handler and its context

The guide SHALL hold the topic `tasks`. It SHALL give `task(handler, options?)` with the value import, `timeLimit` (1 to 3600 seconds, default 120), the props as they were at the event, the context (`event`, `self`, the lookups, `ref`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, and `newId`), and the rule that a task returns its writes in the form of a handler result and `newAssets`, which apply as one recorded input.

#### Scenario: The context and the writes

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `task`, `timeLimit`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, `newId`, `through`, and `newAssets`, and says that a task has no other way to change the model

#### Scenario: The example of a task

- **WHEN** a test gives the first `ts` example of `tasks` to the check, with the script name `Picture`, a sidecar that declares the secret `pixellab` and a definition with the fields `description`, `service`, and `image`
- **THEN** the check gives no problem, and the example calls the `fetch` of the context with the header `Authorization: Bearer` and the value of `secrets.pixellab`, decodes `image.base64` with `atob`, and returns a write of `image`

### Requirement: The topic tasks gives a chain of tasks

The topic `tasks` SHALL give the chain of tasks of the spec `wishem/update/tasks`: `changed` from a task result, the path, the refusal of a cycle, the cycle in the views, the pending marks, two paths to one component, and the warning of the validation. It SHALL give the differences of the writes of a task result from the writes of a pure handler as one list. The list SHALL hold the new assets of `newAssets`.

#### Scenario: The chain in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `changed`, `path`, `cycle`, the text `The write through the reference "<prop>" enters a cycle: <cycle>.`, pending marks, and the warning of the validation, and holds no text that says that the chain text comes later

#### Scenario: The rules of a chain

- **WHEN** an agent reads `tasks`
- **THEN** the topic says that the component of the task gets no `changed` from its own result, that a write `through` of a pure handler sends no `changed`, that only a write that changes a field of a component on the path enters a cycle, that a pending mark starts when the task ends with a result, an error, a write problem, or a cycle, that a promotion keeps `cycle`, that a stop, an interrupt, a rewind that ends the run, and a held fault drop the pending marks, that a fault that a handler of a target makes in the same input empties `pending` and leaves the entry `idle`, not `failed`, that two paths run a component two times, and that a chain has no depth limit

#### Scenario: The new assets in the differences

- **WHEN** an agent reads `tasks`
- **THEN** the list of the differences names `newAssets`

### Requirement: The example of the topic tasks runs in the workbench

The code of the first `ts` example of the topic `tasks` SHALL be the code that the test guide of the topic writes with `writeScript`. A test SHALL compare the two texts. With a workbench, the fake image service, and the key of the secret `pixellab` in the secret store, the task of that code SHALL write the PNG of the service into the field `image`.

#### Scenario: The fixture is the example

- **WHEN** a test reads the first `ts` example of `tasks` with `readGuideTopic` and the code of the call `writeScript` of the fixture `task-wish`
- **THEN** the two texts are equal

#### Scenario: The example makes a picture

- **WHEN** the scripted agent writes the component type `Picture`, the example as its script, a view, and an entity, the designer adds the key, and sends `generate`
- **THEN** the fake image service logs one request with `auth` `ok` and the status 200, and the field `image` holds the hash of the fake PNG
