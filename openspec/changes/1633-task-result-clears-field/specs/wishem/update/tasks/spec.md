# Spec Delta

## ADDED Requirements

### Requirement: A task result clears a field with undefined

A value `undefined` of an own prop, or of a name of `through.<prop>`, in the result of a task SHALL clear that field, as in the result of a pure handler. The task runner SHALL send each such value as `null` in the payload `tasks/result`. The update subsystem SHALL apply a `null` at these two places as a `clear-field` write. A field with no value SHALL get no write. A `null` at another place of the payload SHALL keep its current meaning.

#### Scenario: An own prop of undefined

- **WHEN** the field `image` of `C` holds `H`, and the task of `C` returns `{ image: undefined }`
- **THEN** the payload `tasks/result` holds `{ image: null }`, the field `image` of `C` has no value, `writes` of the part `update` has one `clear-field` with the script of `C`, and the entry of `C` is `idle` with `error` `null`

#### Scenario: A field of a target of undefined

- **WHEN** `target` of `C` refers to a valid target whose field `prompt` holds `a small red fox`, and the task of `C` returns `{ through: { target: { bytes: H, prompt: undefined } } }`
- **THEN** the payload holds `{ through: { target: { bytes: H, prompt: null } } }`, the target holds `H` in `bytes` and no value in `prompt`

#### Scenario: A clear of a field with no value

- **WHEN** the field `image` of `C` has no value, and the task of `C` returns `{ image: undefined }`
- **THEN** no write applies, and the entry of `C` is `idle`

#### Scenario: Made from

- **WHEN** a successful task result clears the own prop `image`
- **THEN** `made` of the entry does not hold the field of `image`, as for a prop that the result sets

#### Scenario: A rewind and a replay

- **WHEN** a hub rewinds to the input before a task result that cleared a field, and a new hub replays the record
- **THEN** after the rewind the field holds its value before the clear, and after the replay the field has no value, and no task runs again

### Requirement: A task result with null where a prop value goes fails the task

A script value `null` of an own prop, or of a name of `through.<prop>`, SHALL fail the task with no write. The error of an own prop SHALL be `The value of the prop "<name>" is not a prop value.` The error of a name of `through` SHALL be `The value of "through.<prop>.<name>" is not a prop value.` The handler of a script clears a field only with `undefined`.

#### Scenario: An own prop of null

- **WHEN** the task of `C` returns `{ image: null }`
- **THEN** the entry of `C` is `failed` with `The value of the prop "image" is not a prop value.`, and no field changes

#### Scenario: A field of a target of null

- **WHEN** the task of `C` returns `{ through: { target: { prompt: null } } }`
- **THEN** the entry of `C` is `failed` with `The value of "through.target.prompt" is not a prop value.`, and no field changes

#### Scenario: undefined at another place

- **WHEN** the task of `C` returns `{ newAssets: [{ id: A, product: undefined, components: [] }] }`, or a list item with the value `undefined`
- **THEN** the entry of `C` is `failed` with `The task gives a value that is not JSON data.`
