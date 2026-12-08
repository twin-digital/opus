## MODIFIED Requirements

### Requirement: The topic pixellab gives the API of PixelLab

The guide SHALL hold the topic `pixellab`. It SHALL give the endpoint `POST https://api.pixellab.ai/v2/create-image-pixen`, the header `Authorization: Bearer <key>`, the request keys with their limits, the form of the response with the PNG as a `data:` URL in `image.base64`, the statuses 401, 402, 422, 429, and 529 (a 422 gives `detail` as a list), the time of a call (from some seconds to some minutes, so a time limit of some minutes), and the price of one image.

#### Scenario: The parts of the API

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names the endpoint, `Authorization: Bearer`, `description`, `image_size`, `width`, `height`, `no_background`, `seed`, `image.base64`, `data:image/png;base64,`, `usage`, and each of the five statuses

#### Scenario: The topic says where the call runs

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic says that a handler of a script has no secret, and on Node.js 26 has no network; that the call is in a task, a handler that `task()` of `@thrashplay/wishem-scripts` marks; that the sidecar declares the secret in `secrets`, and the task reads the API token in `context.secrets`; and the topic gives no `ts` example of a call

### Requirement: The topic tasks gives the network behavior and the declared secrets

The topic `tasks` SHALL say that a task uses the network and the web globals that the check knows, that a task can read the clock and use `Math.random` because its result is recorded, and that a sidecar declares secrets with `sidecar.secrets` of `writeScript`. It SHALL say that the workbench shows `Needs a key` for a declared secret that the store does not hold.

#### Scenario: The secrets in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `secrets`, `writeScript`, `Needs a key`, and the field `Key of <name>`, and holds no value of a secret

## ADDED Requirements

### Requirement: The topic tasks says how a task reads a secret

The topic `tasks` SHALL say that a task reads a declared secret in `context.secrets`, with the names in the generated type `Handlers`. It SHALL give the texts of a missing value and of a value that is not usable, the path of the store file in a store error, and the store of each place.

#### Scenario: A task reads a secret

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `context.secrets['fake-image']`, `Handlers`, `The secret "<name>" is not in the secret store.`, `The secret "<name>" has no usable value.`, the path of the store file, and the stores of the workbench, of `wishem start`, and of a product build, and its `ts` example reads a declared secret and passes the type check

### Requirement: The topic tasks gives the secret guard and its limits

The topic `tasks` SHALL give the refusal texts and the mask of the secret guard, and the forms of a value that the guard finds. It SHALL say that a task can send a value away on the network, and that code of a designer can read each value of the store.

#### Scenario: The secret guard in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic holds the texts of a refused result, put, and get, `[secret <name>]`, the exact text, the URL-encoded text, and the JSON-escaped text with no other form, the network of Node.js 24, `--allow-net`, each name of the store, the raw `run` message, and `#1356`
