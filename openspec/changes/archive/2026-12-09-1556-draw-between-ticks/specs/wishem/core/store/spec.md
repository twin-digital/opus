## ADDED Requirements

### Requirement: A change of the key smooth keeps the values

A replacement of the definitions that changes only the key `smooth` of a field SHALL keep each value of that field. The store SHALL refuse `smooth` on a field that is not of the type `number`, as for each problem of the validation.

#### Scenario: A field becomes smooth

- **WHEN** the `Ball` component holds `x` `30`, and the store gets `replace-definitions` in which the field `x` has `smooth: true`
- **THEN** the definition of `x` holds `smooth: true`, the `Ball` component holds `30`, and the list of the entities is the same object as before

#### Scenario: A field stops being smooth

- **WHEN** the field `x` has `smooth: true`, the `Ball` component holds `30`, and the store gets `replace-definitions` in which `x` has no key `smooth`
- **THEN** the definition of `x` has no key `smooth`, and the `Ball` component holds `30`

#### Scenario: A string field with smooth

- **WHEN** the store gets `add-field` with a `string` field that has `smooth: true`
- **THEN** the store refuses the input, the problem names `smooth` and the type `number`, and the part does not change
