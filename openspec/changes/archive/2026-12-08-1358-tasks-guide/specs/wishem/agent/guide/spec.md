## MODIFIED Requirements

### Requirement: The topic pixellab gives the API of PixelLab

The guide SHALL hold the topic `pixellab`. It SHALL give the endpoint `POST https://api.pixellab.ai/v2/create-image-pixen`, the header `Authorization: Bearer <key>`, the request keys with their limits, the form of the response with the PNG as a `data:` URL in `image.base64`, the statuses 401, 402, 422, 429, and 529 (a 422 gives `detail` as a list), the time of a call (from some seconds to some minutes, so a time limit of some minutes), and the price of one image.

#### Scenario: The parts of the API

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names the endpoint, `Authorization: Bearer`, `description`, `image_size`, `width`, `height`, `no_background`, `seed`, `image.base64`, `data:image/png;base64,`, `usage`, and each of the five statuses

#### Scenario: The statuses, the time, and the price

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the PNG is a `data:` URL in `image.base64`, a 422 gives `detail` as a list, the time of a call is from some seconds to some minutes (so a time limit of some minutes), and the topic gives the price of one image

#### Scenario: The topic says where the call runs

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic says that a handler of a script has no secret, and on Node.js 26 has no network; that the call is in a task, a handler that `task()` of `@thrashplay/wishem-scripts` marks; that only a task calls the service, with the `fetch` of its context and the key in `context.secrets`; that the sidecar of the script declares the secret `pixellab` in `secrets`, and the task reads the API token in `context.secrets`; and that the example of the topic `tasks` is a call of this endpoint; the topic gives no `ts` example of a call and no example value of a key

### Requirement: The topic tasks gives a task handler and its context

The guide SHALL hold the topic `tasks`. It SHALL give `task(handler, options?)` with the value import, `timeLimit` (1 to 3600 seconds, default 120), the props as they were at the event, the context (`event`, `self`, the lookups, `ref`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, and `progress`), and the rule that a task returns its writes in the form of a handler result, which apply as one recorded input.

#### Scenario: The context and the writes

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `task`, `timeLimit`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, and `through`, and says that a task has no other way to change the model

#### Scenario: The example of a task

- **WHEN** a test gives the `ts` example of `tasks` to the check, with the script name `Picture`, a sidecar that declares the secret `pixellab` and a definition with the fields `description`, `service`, and `image`
- **THEN** the check gives no problem, and the example calls the `fetch` of the context with the header `Authorization: Bearer` and the value of `secrets.pixellab`, decodes `image.base64` with `atob`, and returns a write of `image`

### Requirement: The topic tasks gives the network behavior and the declared secrets

The topic `tasks` SHALL say that a task uses the network only with the `fetch` of its context and the web globals that the check knows, that a task can read the clock and use `Math.random` because its result is recorded, and that a sidecar declares secrets with `sidecar.secrets` of `writeScript`. It SHALL say that the workbench shows `Needs a key` for a declared secret that the store does not hold. It SHALL give `context.secrets` (exactly the declared names, as values; the `Secrets` type of the generated `Handlers`), the error `The secret "<name>" is not in the secret store.`, that the error of a store shows the path of the store file, the refusal `The task result holds the value of the secret "<name>". The result is refused.`, the mask `[secret <name>]` of an error, a progress message, and a line, the refused put and get, the forms that the guard finds (the exact, the URL-encoded, and the JSON-escaped text, and no other form), that the record and the files of the project hold no value, and the store that each place reads (the workbench, `wishem start`, and a product build).

#### Scenario: The secrets in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `secrets`, `writeScript`, `Needs a key`, the field `Key of <name>`, `context.secrets`, `Handlers`, the texts of a missing secret and of a refused result, `[secret <name>]`, `WISHEM_SECRETS_FILE`, and `README.txt`, holds no example value of a secret, and holds no text that says the use of a secret comes later

### Requirement: The system prompt gives the rules of a task and a secret

The system prompt SHALL tell the agent to read the topic `tasks` before it writes a task, to declare each secret of a task in `sidecar.secrets`, to read a key only from `context.secrets`, to tell the designer to add the key in the panel of the component type, and never to ask for the value of a secret or write one into code, a field, a sidecar, or a reply.

#### Scenario: The rules in the prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names the topic `tasks`, `sidecar.secrets`, `context.secrets`, and `Key of <name>`, holds a rule that the agent never asks for the value of a secret and never writes one, and holds no rule that tells the agent to say that the use of a key is not documented

## ADDED Requirements

### Requirement: The topic pixellab places the call in a task

The topic `pixellab` SHALL say that the call runs in a task whose script declares the secret `pixellab`.

#### Scenario: The task and the secret

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names a task and the secret `pixellab`

### Requirement: The topic tasks gives the status of a task in a view

The topic `tasks` SHALL give the members of a view that read and stop a task, the component `TaskStatus`, and "out of date". It SHALL point to the topic `view-api` for the fields of a `TaskView` and for the code of a view.

#### Scenario: The status in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `wishem.task`, `wishem.stopTask()`, `wishem.taskOf`, `TaskStatus` of `@thrashplay/wishem-ui`, `outOfDate`, `.wishem/tasks.json`, and the topic `view-api`, and holds no code block of a view

#### Scenario: Out of date in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic says that a successful result records the props that it was made from, that a change of one of these props makes the component out of date until the next successful result, that a failed run keeps the mark, that the workbench keeps the fact across a restart, and that a product construct starts with no status

### Requirement: The topic tasks gives a chain of tasks

The topic `tasks` SHALL give the chain of tasks of the spec `wishem/update/tasks`: `changed` from a task result, the path, the refusal of a cycle, the cycle in the views, the pending marks, two paths to one component, and the warning of the validation. It SHALL give the differences of the writes of a task result from the writes of a pure handler as one list.

#### Scenario: The chain in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `changed`, `path`, `cycle`, the text `The write through the reference "<prop>" enters a cycle: <cycle>.`, pending marks, and the warning of the validation, and holds no text that says that the chain text comes later

#### Scenario: The rules of a chain

- **WHEN** an agent reads `tasks`
- **THEN** the topic says that the component of the task gets no `changed` from its own result, that a write `through` of a pure handler sends no `changed`, that only a write that changes a field of a component on the path enters a cycle, that a pending mark starts when the task ends with a result, an error, a write problem, or a cycle, that a promotion keeps `cycle`, that a stop, an interrupt, a rewind that ends the run, and a held fault drop the pending marks, that a fault that a handler of a target makes in the same input empties `pending` and leaves the entry `idle`, not `failed`, that two paths run a component two times, and that a chain has no depth limit

### Requirement: The example of the topic tasks runs in the workbench

The code of the `ts` example of the topic `tasks` SHALL be the code that the test guide of the topic writes with `writeScript`. A test SHALL compare the two texts. With a workbench, the fake image service, and the key of the secret `pixellab` in the secret store, the task of that code SHALL write the PNG of the service into the field `image`.

#### Scenario: The fixture is the example

- **WHEN** a test reads the `ts` example of `tasks` with `readGuideTopic` and the code of the call `writeScript` of the fixture `task-wish`
- **THEN** the two texts are equal

#### Scenario: The example makes a picture

- **WHEN** the scripted agent writes the component type `Picture`, the example as its script, a view, and an entity, the designer adds the key, and sends `generate`
- **THEN** the fake image service logs one request with `auth` `ok` and the status 200, and the field `image` holds the hash of the fake PNG
