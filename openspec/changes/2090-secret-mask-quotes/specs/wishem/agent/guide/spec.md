## MODIFIED Requirements

### Requirement: The topic tasks gives the network behavior and the declared secrets

The topic `tasks` SHALL say that a task uses the network only with the `fetch` of its context and web globals that the check knows, that a task can read the clock and use `Math.random` because its result is recorded, that a sidecar declares secrets in `sidecar.secrets` of `writeScript`, and that the workbench shows `Needs a key` for a declared secret with no value in the store. It SHALL give `context.secrets`: exactly the declared names, as values, typed by `Secrets` of the generated `Handlers`.

#### Scenario: The secrets in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `secrets`, `writeScript`, `Needs a key`, the field `Key of <name>`, `context.secrets`, `Handlers`, the texts of a missing secret and of a refused result, `[secret <name>]`, `WISHEM_SECRETS_FILE`, and `README.txt`, holds no example value of a secret, and holds no text that says the use of a secret comes later

### Requirement: The topic tasks gives the secret guard and its limits

The topic `tasks` SHALL give the refusal texts of a result, a put, and a get, and the mask `[secret <name>]` of an error, a progress message, and a line. It SHALL give the forms of a value that the guard finds: the exact, the URL-encoded, the JSON-escaped, and the inspect text, and no other form. It SHALL say that the record and the files of the project hold no value, that a task can send a value away on the network, and that code of a designer can read each value of the store.

#### Scenario: The secret guard in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic holds the texts of a refused result, put, and get, `[secret <name>]`, the exact text, the URL-encoded text, the JSON-escaped text, and the inspect text with no other form, the network of Node.js 24, `--allow-net`, each name of the store, the raw `run` message, and `#1356`

## ADDED Requirements

### Requirement: The topic tasks gives the errors of a secret and the store of each place

The topic `tasks` SHALL give the error `The secret "<name>" is not in the secret store.`, SHALL say that the error of a store shows the path of the store file, and SHALL give the store that each place reads (the workbench, `wishem start`, and a product build).

#### Scenario: The errors and the stores in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic holds `The secret "<name>" is not in the secret store.`, the path of the store file in the error of a store, and the store of the workbench, of `wishem start`, and of a product build
