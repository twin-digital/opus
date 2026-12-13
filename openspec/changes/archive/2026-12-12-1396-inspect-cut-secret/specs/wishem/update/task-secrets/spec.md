## MODIFIED Requirements

### Requirement: A missing secret fails the task

When the store does not hold a declared name, the parent SHALL end the task with the error `The secret "<name>" is not in the secret store.` for the first missing name in the order of the sidecar, and SHALL send no run to the task process. When the store cannot be read or is not correct, the task SHALL fail with the text of the error of the store, which holds no value and holds the path of the store file.

#### Scenario: No key

- **WHEN** the store holds no `fake-image`, and a person sends `generate` to a component of `Generator`
- **THEN** the entry is `failed` with `The secret "fake-image" is not in the secret store.`, the service gets no request, and the terminal shows `... failed: The secret "fake-image" is not in the secret store.`

#### Scenario: A store that is not correct

- **WHEN** the file of the store holds `not json fake-key-9b03`, and a task that declares `fake-image` starts
- **THEN** the entry is `failed` with `The secret store <file> is not correct: the text is not valid JSON.`, and no text holds `fake-key`

#### Scenario: A name of Object.prototype

- **WHEN** a task declares `constructor`, and the reader gives an object that does not hold `constructor` as its own key
- **THEN** the entry is `failed` with `The secret "constructor" is not in the secret store.`, and no `run` is sent

### Requirement: A value that is not usable fails the task

When a value that the reader gives does not follow the rule of a value of `wishem/host-nodejs/secret-store` (a well-formed string of 8 to 4096 characters with no character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029), the parent SHALL end the task with `The secret "<name>" has no usable value.`, SHALL send no run, and SHALL keep that value out of the guard.

#### Scenario: A value that is empty or too short

- **WHEN** a reader gives the value `` (empty) or `short` for `fake-image`, and a task that declares `fake-image` starts
- **THEN** the entry is `failed` with `The secret "fake-image" has no usable value.`, no `run` is sent, and the guard masks no text of a later task

#### Scenario: A value with a line separator

- **WHEN** a reader gives `fake-key`, U+2028, and `5f2c` as one value for `fake-image`, and a task that declares `fake-image` starts
- **THEN** the entry is `failed` with `The secret "fake-image" has no usable value.`, no `run` is sent, and the guard masks no text of a later task

#### Scenario: A value that is too long

- **WHEN** a reader gives a value of 4097 characters for `fake-image`, and a task that declares `fake-image` starts
- **THEN** the entry is `failed` with `The secret "fake-image" has no usable value.`, and no `run` is sent

### Requirement: The guard replaces a value in the output lines of a task process

The parent SHALL replace each value in each line that the task process writes on its standard output or its standard error with `[secret <name>]`, before the line goes to the terminal. The task process SHALL NOT cut a string of the output of `util.inspect` (for example `console.log` of an object, `%o`, or an inspected error), so that no line holds a part of a value when a string crosses the cut of 10000 characters of `util.inspect`.

#### Scenario: A task logs its key

- **WHEN** a task calls `console.log('key', context.secrets['fake-image'])`, and later an asynchronous error of the task prints a stack whose message holds the key
- **THEN** the terminal shows `key [secret fake-image]` and the stack with `[secret fake-image]`, and no line holds `fake-key-5f2c`

#### Scenario: A long error text that the task process cuts

- **WHEN** an asynchronous error of a task has a message of 492 characters of `x` followed by `fake-key-5f2c`
- **THEN** no line of the terminal holds `fake-key-5f2c` or a part of it that is before `...`

#### Scenario: A logged object whose string crosses the inspect cut

- **WHEN** a task calls `console.log({ a: 'x'.repeat(9995) + context.secrets['fake-image'] })`
- **THEN** the terminal shows a line that holds `[secret fake-image]`, and no line holds `fake-` or a different prefix of `fake-key-5f2c` of 2 or more characters after the `x` characters

#### Scenario: An error with a long property

- **WHEN** a task calls `console.error` with an `Error` whose own property `detail` is `'x'.repeat(9995)` followed by the value of `fake-image`
- **THEN** the terminal shows a line that holds `[secret fake-image]`, and no line holds a prefix of `fake-key-5f2c` of 2 or more characters after the `x` characters

#### Scenario: The task process of a build

- **WHEN** `construct.mjs --tasks` of a build runs a task that calls `console.log({ a: 'x'.repeat(9995) + key })`
- **THEN** the line on the standard output of the task process holds the whole key, so the parent can replace it
