## ADDED Requirements

### Requirement: A number field can be smooth

A field of the type `number` MAY have the key `smooth` with the value `true` or `false`. A field with `smooth: true` is a smooth field: a renderer MAY draw its value between two ticks. A field with no key `smooth`, or with `smooth: false`, jumps: a renderer draws each new value at once. The validated model SHALL hold `smooth: true` for a smooth field, and SHALL hold no key `smooth` for each other field.

#### Scenario: A smooth number field

- **WHEN** the `number` field `x` of the type `Ball` has `smooth: true`, and the model is otherwise correct
- **THEN** the model is correct, and the field `x` of the validated model holds `smooth: true`

#### Scenario: A field that is not smooth

- **WHEN** the `number` field `x` has `smooth: false`
- **THEN** the model is correct, and the field `x` of the validated model has no key `smooth`

### Requirement: The key smooth is correct only on a number field

A field of a different type with the key `smooth`, and a key `smooth` whose value is not `true` or `false`, SHALL make the model incorrect. The key SHALL NOT change which values the field can hold.

#### Scenario: A string field with smooth

- **WHEN** a `string` field `name` has `smooth: true`
- **THEN** the model is not correct, and the problem names the field `name`, `smooth`, and the type `number`

#### Scenario: A value that is not true or false

- **WHEN** a `number` field `x` has `smooth: "yes"`
- **THEN** the model is not correct, and the problem names the field `x`, `smooth`, and the value `"yes"`

#### Scenario: The values of a smooth field

- **WHEN** the field `x` has `smooth: true`, and a component holds `12.5` for `x`
- **THEN** the model is correct, and a component that holds the text `"12"` for `x` makes the model incorrect, as for each `number` field
