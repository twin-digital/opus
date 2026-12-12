## MODIFIED Requirements

### Requirement: The guard refuses a task result that holds a value

Before a result becomes an input, the parent SHALL check each key, each string, and the decimal text of each number of the result, also under `through`, for each form of each value that the task process got (see "The guard finds four forms of a value"). The check SHALL walk the result without recursion. A result that holds one SHALL become the error `The task result holds the value of the secret "<name>". The result is refused.` with no writes.

#### Scenario: A task writes its key into a field

- **WHEN** a task returns `{ note: context.secrets['fake-image'] }`
- **THEN** the record holds `tasks/result` with the error `The task result holds the value of the secret "fake-image". The result is refused.` and no `result`, the entry is `failed` with that error, and `note` keeps its value

#### Scenario: A value inside a longer text, a key, or a write through a reference

- **WHEN** a task returns `{ note: 'key=fake-key-5f2c;' }`, or `{ through: { next: { 'fake-key-5f2c': 1 } } }`, or `{ through: { next: { note: 'fake-key-5f2c' } } }`
- **THEN** each result is refused with the same error

#### Scenario: A URL-encoded or JSON-escaped copy of a value

- **WHEN** the value of `fake-image` is `fake-key/5f2c+9b=` and a task returns `{ note: 'GET /v1?key=' + encodeURIComponent(value) }`, or the value is a text with a double quote and a backslash and a task returns `{ note: JSON.stringify({ key: value }) }`
- **THEN** each result is refused with the name `fake-image`

#### Scenario: An inspect copy of a value

- **WHEN** the value of `fake-image` is ``fake-'key"5f2c`9b`` and a task returns `{ note: inspect({ key: value }) }`
- **THEN** the result is refused with the name `fake-image`

#### Scenario: A changed copy of a value

- **WHEN** a task returns `{ note: context.secrets['fake-image'].toUpperCase() }`
- **THEN** the result applies, and `note` is `FAKE-KEY-5F2C`

### Requirement: The guard replaces a value in the error and the progress of a task

The parent SHALL make the text of the error of a task outcome and of each progress message, and SHALL replace each value in that text with `[secret <name>]` before it passes the text on. The parent SHALL replace each form of a value. A longer text SHALL be replaced before a shorter text.

#### Scenario: An error that holds the key

- **WHEN** a task throws `new Error('The service refused fake-key-5f2c.')`
- **THEN** the entry is `failed` with `The service refused [secret fake-image].`, and the record and the terminal hold no `fake-key-5f2c`

#### Scenario: An error that holds the URL-encoded key

- **WHEN** the value of `fake-image` is `fake-key/5f2c+9b=` and a task throws `new Error('fetch failed: /v1?key=fake-key%2F5f2c%2B9b%3D')`
- **THEN** the entry is `failed` with `fetch failed: /v1?key=[secret fake-image]`

#### Scenario: A progress message that holds the key

- **WHEN** a task calls `progress('Using fake-key-5f2c')`
- **THEN** the record holds `tasks/progress` with `Using [secret fake-image]`

## ADDED Requirements

### Requirement: The guard finds four forms of a value

Each check and each mask of the guard SHALL use four forms of each value: the exact text, `encodeURIComponent(value)`, `JSON.stringify(value).slice(1, -1)`, and `inspect(value, { maxStringLength: Infinity }).slice(1, -1)` of `node:util`. The parent SHALL replace each form in each line of the task process with `[secret <name>]`. The task process SHALL replace each form in the text of an asynchronous error before it cuts the text.

#### Scenario: A task logs an object that holds a value with three quote characters

- **WHEN** the value of `fake-image` is ``fake-'key"5f2c`9b`` and a task calls `console.log({ key: context.secrets['fake-image'] })`
- **THEN** the terminal shows `{ key: '[secret fake-image]' }`, and no line holds ``fake-\'key"5f2c`9b`` or the value

#### Scenario: A task logs an object that holds a value with a double quote and a backslash

- **WHEN** the value of `fake-image` is `fake-"key\5f2c` and a task calls `console.log({ key: context.secrets['fake-image'] })`
- **THEN** the terminal shows `{ key: '[secret fake-image]' }`, and no line holds `fake-"key\\5f2c` or the value
