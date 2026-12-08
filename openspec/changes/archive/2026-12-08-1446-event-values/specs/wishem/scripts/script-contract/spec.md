## ADDED Requirements

### Requirement: A custom event carries values

The payload of `update/send` (`SendPayload`) SHALL have the optional key `values`. `values` SHALL be an object whose keys are names and whose values are numbers, texts, or booleans. The event of a handler of a custom name (`CustomEvent`) SHALL have the key `values` with these values. When the payload has no `values`, the event SHALL hold an empty object. The object SHALL be frozen.

#### Scenario: A handler reads a value

- **WHEN** the handler `move` of a script is `(props, context) => { const { x } = context.event.values; return typeof x === 'number' ? { moveX: x } : undefined }`, and the event is `{ type: 'move', values: { x: 1, y: 0 } }`
- **THEN** the handler returns `{ moveX: 1 }`

#### Scenario: An event with no values

- **WHEN** a handler of a custom name runs for an input with the payload `{ component, name }`
- **THEN** `context.event.values` is an empty object

#### Scenario: The type of a value

- **WHEN** a script reads `context.event.values.x` in a handler of a custom name, and the type check runs
- **THEN** the type of the value is `string | number | boolean | undefined`, and the script narrows it before it uses it as a number

### Requirement: The values of a custom event have a fixed form

`values` SHALL be a plain object with at most 16 keys. A key SHALL match `^[A-Za-z][A-Za-z0-9]*$` and have at most 32 characters. A value SHALL be a finite number, a boolean, or a text with a `text.length` (UTF-16 code units) of at most 256. The UTF-8 bytes of `JSON.stringify(values)` SHALL be at most 2,048. `eventValuesProblem(values)` of `@thrashplay/wishem-scripts` SHALL give no value for correct values, else a problem. `EVENT_VALUE_LIMITS` SHALL hold the four numbers.

#### Scenario: Correct values

- **WHEN** `eventValuesProblem` gets `{ x: 1, y: -0.5 }`, `{ name: 'left', held: true }`, and `{}`
- **THEN** it gives no value for each one

#### Scenario: A value that is an object

- **WHEN** `eventValuesProblem` gets `{ position: { x: 1 } }`
- **THEN** it gives a problem with the path `['values', 'position']` and the message `The value "position" of the event is not a number, a text, or a boolean.`

#### Scenario: Values that are not an object

- **WHEN** `eventValuesProblem` gets `null`, a list, a text, and a number
- **THEN** it gives for each one a problem with the path `['values']` and the message `The values of the event are not an object.`

#### Scenario: A number that is not finite

- **WHEN** `eventValuesProblem` gets `{ x: NaN }` or `{ x: Infinity }`
- **THEN** it gives a problem with the path `['values', 'x']`

#### Scenario: The limits

- **WHEN** `eventValuesProblem` gets an object with 17 keys, an object with a key of 33 characters, an object with the key `move-x`, and an object with a text of 257 characters
- **THEN** it gives a problem for each one, and the message names the limit or the key

#### Scenario: At the limits

- **WHEN** `eventValuesProblem` gets an object with 16 keys of 32 characters, each with a text of 89 characters (2,033 bytes), and an object with one text of 256 characters
- **THEN** it gives no value for each one

#### Scenario: A value that is null

- **WHEN** `eventValuesProblem` gets `{ x: null }`
- **THEN** it gives a problem with the path `['values', 'x']`

#### Scenario: Values of 2,048 bytes

- **WHEN** `eventValuesProblem` gets the keys `a` to `h`, where `a` to `g` each hold 256 ASCII characters and `h` holds 199, so `JSON.stringify(values)` has 2,048 bytes of UTF-8
- **THEN** it gives no value

#### Scenario: Values of 2,049 bytes

- **WHEN** the same object has 200 characters in `h`
- **THEN** it gives a problem with the path `['values']` and the message `The values of the event have 2049 bytes. The limit is 2048.`

#### Scenario: An astral character

- **WHEN** `eventValuesProblem` gets `{ t: '😀'.repeat(128) }` and `{ t: '😀'.repeat(129) }`
- **THEN** it gives no value for the first (256 code units), and a problem for the second (258 code units)

#### Scenario: Multi-byte text

- **WHEN** `eventValuesProblem` gets `{ a: s, b: s, c: s }`, where `s` is `'漢'.repeat(256)`
- **THEN** each text passes the limit of 256, and the function gives the problem of the limit of 2048 bytes

#### Scenario: An object that throws

- **WHEN** `eventValuesProblem` gets a `Proxy` whose `getPrototypeOf` throws
- **THEN** it does not throw, and gives a problem with the path `['values']` and the message `The values of the event cannot be read.`
