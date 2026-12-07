## Purpose

Defines the secrets of a task and the secret guard: the declared names in the mark of a task, the read of the values from the secret store at each run, the secrets in the context of a task, and the guard in the parent of the task process that keeps each value out of the record, the joined state, the lines of the terminal, and the files of the project.

## ADDED Requirements

### Requirement: The mark of a task holds the declared names

When the update subsystem marks a task whose script declares secrets, the mark SHALL hold `secrets` with the declared names in the order of the sidecar. The mark of a task whose script declares no secret SHALL hold no `secrets`. No mark, entry of the part `tasks`, or input SHALL hold a value.

#### Scenario: A script with one secret

- **WHEN** the sidecar of `Generator` holds `"secrets": ["fake-image"]`, and a view sends `update/send` with `generate` to a component `C` of its type
- **THEN** the mark and the entry of `C` hold `secrets` `["fake-image"]`, and no value

#### Scenario: A script with no secret

- **WHEN** the sidecar of `Shot` declares no secret, and a task of `Shot` is marked
- **THEN** the mark and the entry have no key `secrets`

### Requirement: The context of a task gives the declared secrets

The context of a task SHALL hold `secrets`: a frozen object with one key for each declared name of its script, whose value is the value of that secret in the store. The context of a task of a script with no declared secret SHALL hold an empty frozen object. The context of a pure handler SHALL hold no `secrets`.

#### Scenario: A task reads its secret

- **WHEN** the store holds `fake-image` with `fake-key-5f2c` and `other` with `other-key-1b7e`, and a task of a script that declares only `fake-image` reads `Object.keys(context.secrets)` and `context.secrets['fake-image']`
- **THEN** it gets `['fake-image']` and `fake-key-5f2c`

#### Scenario: A task with no secret

- **WHEN** a task of a script that declares no secret reads `context.secrets`
- **THEN** it gets a frozen object with no key

### Requirement: The parent reads the store at each run

Before it sends a task to the task process, the parent of the task process SHALL read the values of the declared names from the secret store of its place. It SHALL read the store again at each run, so a value that changes between two runs goes to the second run. A task with no declared secret SHALL not read the store.

#### Scenario: A replaced value

- **WHEN** a task used `fake-key-5f2c`, the person replaces `fake-image` with `fake-key-7a91` in the panel `Settings`, and the person sends the event again
- **THEN** the second run gets `fake-key-7a91`, and the workbench did not restart

### Requirement: A missing secret fails the task

When the store does not hold a declared name, the parent SHALL end the task with the error `The secret "<name>" is not in the secret store.` for the first missing name in the order of the sidecar, and SHALL send no run to the task process. When the store cannot be read or is not correct, the task SHALL fail with the text of the error of the store, which holds no value.

#### Scenario: No key

- **WHEN** the store holds no `fake-image`, and a person sends `generate` to a component of `Generator`
- **THEN** the entry is `failed` with `The secret "fake-image" is not in the secret store.`, the service gets no request, and the terminal shows `... failed: The secret "fake-image" is not in the secret store.`

#### Scenario: A store that is not correct

- **WHEN** the file of the store holds `not json fake-key-9b03`, and a task that declares `fake-image` starts
- **THEN** the entry is `failed` with `The secret store <file> is not correct: the text is not valid JSON.`, and no text holds `fake-key`

### Requirement: Only the task process gets a value

The parent SHALL send a value only in the message `run` to the task process. No message to a product construct process or to the construct process of a build, no input, no part of the joined state, no answer of a link, and no line of the terminal SHALL hold a value that the parent read.

#### Scenario: A task of a product construct

- **WHEN** a task of a product script in the stage of the workbench declares `fake-image` and runs
- **THEN** the task gets the value, and the messages of the launcher to the product construct process and the record of the product construct hold no value

### Requirement: The guard refuses a task result that holds a value

Before a result becomes an input, the parent SHALL check each key, each string, and the decimal text of each number of the result, also under `through`, for the exact text of each value that the task process got. A result that holds one SHALL become the error `The task result holds the value of the secret "<name>". The result is refused.` with no writes.

#### Scenario: A task writes its key into a field

- **WHEN** a task returns `{ note: context.secrets['fake-image'] }`
- **THEN** the record holds `tasks/result` with the error `The task result holds the value of the secret "fake-image". The result is refused.` and no `result`, the entry is `failed` with that error, and `note` keeps its value

#### Scenario: A value inside a longer text, a key, or a write through a reference

- **WHEN** a task returns `{ note: 'key=fake-key-5f2c;' }`, or `{ through: { next: { 'fake-key-5f2c': 1 } } }`, or `{ through: { next: { note: 'fake-key-5f2c' } } }`
- **THEN** each result is refused with the same error

#### Scenario: A changed copy of a value

- **WHEN** a task returns `{ note: context.secrets['fake-image'].toUpperCase() }`
- **THEN** the result applies, and `note` is `FAKE-KEY-5F2C`

### Requirement: The guard checks against each value of the task process

The guard SHALL check a result, an error, a progress message, a put, a get, and a line against each value that the task process got since it started, also a value of a different task and a value that the store no longer holds. When it finds more than one value, it SHALL name the secret that comes first in the order of the names.

#### Scenario: A value of an earlier task

- **WHEN** a task of `Generator` got `fake-key-5f2c`, and a later task of a script with no secret returns `{ note: 'fake-key-5f2c' }` from a global of the task process
- **THEN** the later result is refused with the name `fake-image`

### Requirement: The guard replaces a value in the error and the progress of a task

The parent SHALL make the text of the error of a task outcome and of each progress message, and SHALL replace each value in that text with `[secret <name>]` before it passes the text on. A longer value SHALL be replaced before a shorter value.

#### Scenario: An error that holds the key

- **WHEN** a task throws `new Error('The service refused fake-key-5f2c.')`
- **THEN** the entry is `failed` with `The service refused [secret fake-image].`, and the record and the terminal hold no `fake-key-5f2c`

#### Scenario: A progress message that holds the key

- **WHEN** a task calls `progress('Using fake-key-5f2c')`
- **THEN** the record holds `tasks/progress` with `Using [secret fake-image]`

### Requirement: The guard replaces a value in the output lines of a task process

The parent SHALL replace each value in each line that the task process writes on its standard output or its standard error with `[secret <name>]`, before the line goes to the terminal.

#### Scenario: A task logs its key

- **WHEN** a task calls `console.log('key', context.secrets['fake-image'])`, and later an asynchronous error of the task prints a stack whose message holds the key
- **THEN** the terminal shows `key [secret fake-image]` and the stack with `[secret fake-image]`, and no line holds `fake-key-5f2c`

### Requirement: The guard refuses a put or a get of bytes that holds a value

The parent SHALL refuse a put whose bytes or media type hold the UTF-8 bytes of a value, with `The put holds the value of the secret "<name>". The put is refused.`, and a get whose hash holds a value, with `The get holds the value of the secret "<name>". The get is refused.` A refused put SHALL write no file and send no input.

#### Scenario: A put of the key

- **WHEN** a task calls `bytes.put(new TextEncoder().encode('fake-key-5f2c'), 'text/plain')`
- **THEN** the put rejects with `The put holds the value of the secret "fake-image". The put is refused.`, no file is written under `.wishem/blobs/`, and the record holds no `bytes/add` of the task

### Requirement: The record, the joined state, and the project hold no value

After each task of the workbench and of a product construct of the workbench, no input of the record, no part of the joined state, no file under the project folder, and no line of the terminal SHALL hold a value of a secret.

#### Scenario: A full run

- **WHEN** the tasks of the test guide ran: a task that used its key, a refused result, a masked error, a masked progress message, a masked line, a refused put, and a task of a product construct
- **THEN** `hub.record()`, `hub.read()`, the record of the product construct, each file under the project folder, and the terminal output hold no value of the store

### Requirement: Each place reads the store of its process

The workbench SHALL use its own secret store for the tasks of the script host and of the launcher. `wishem start` and `run.mjs` of a product build SHALL use the store of the user who runs them, at the place of `secretStoreFile`, found at the first task that declares a secret. An error of that place SHALL fail that task with its text.

#### Scenario: A product build on the computer of the designer

- **WHEN** `WISHEM_SECRETS_FILE` names a store with `fake-image`, and an end user runs `node run.mjs` of a build whose task declares `fake-image`
- **THEN** the task gets the value, and no file of the build holds it

#### Scenario: A product build on another computer

- **WHEN** the store of the user holds no `fake-image`, and the task runs
- **THEN** the task fails with `The secret "fake-image" is not in the secret store.`

### Requirement: A refused result replays the same

A refused result SHALL be in the record as `tasks/result` with the error. A rewind and a replay SHALL give the same `failed` entry and SHALL not read the store.

#### Scenario: A rewind and a replay after a refusal

- **WHEN** a first task wrote `note` from `none` to `FAKE-KEY-5F2C`, a second task was refused, a new hub replays the full record, and then the person rewinds the first hub to the input before the mark of the first task
- **THEN** the replayed entry is `failed` with the refusal text and `note` is `FAKE-KEY-5F2C`, `note` is `none` after the rewind, no task starts, and the store is not read again
