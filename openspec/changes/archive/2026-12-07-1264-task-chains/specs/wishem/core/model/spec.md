# Spec Delta

## ADDED Requirements

### Requirement: A cycle of component references is a warning

The validation SHALL give one warning for each group of components whose `component` fields refer, in a cycle, to components of the same model, also a component that refers to itself. It SHALL NOT give an error. The model SHALL be correct. The warning SHALL name the field of the first component of the group in the model order, and the components of one cycle, in the format of `describeComponentCycle`.

#### Scenario: Two components refer to each other

- **WHEN** the field `next` of the component `A` holds `B`, and the field `next` of `B` holds `A`
- **THEN** the model is correct, and one warning says `Entity <entity of A> has the field "next" of "Stage", which refers to the component "B", and the component references make a cycle: A -> B -> A`

#### Scenario: A component refers to itself

- **WHEN** the field `next` of the component `A` holds `A`
- **THEN** the model is correct, and one warning ends with `make a cycle: A -> A`

#### Scenario: A chain with no cycle

- **WHEN** `A` refers to `B`, `B` refers to `C`, and `C` has no value in `next`
- **THEN** the validation gives no warning of a cycle

#### Scenario: Two cycles

- **WHEN** `A` and `B` refer to each other, and `C` and `D` refer to each other
- **THEN** the validation gives two warnings of a cycle

#### Scenario: A reference to a different model

- **WHEN** a component refers to a component of a model of the option `targets`
- **THEN** that reference is not part of a cycle

### Requirement: The text of a long cycle is short

`describeComponentCycle(ids)` SHALL join the IDs with `->` and one space on each side of it. For a list of more than 6 IDs, it SHALL give the first 5 IDs, then `... (<n> components) ->`, and the last ID, where `<n>` is the number of distinct components.

#### Scenario: A cycle of 20000 components

- **WHEN** a cycle has the components `c1` to `c20000`
- **THEN** the text is `c1 -> c2 -> c3 -> c4 -> c5 -> ... (20000 components) -> c1`

### Requirement: The cycle check of a large model is linear

The validation SHALL look up the target of each `component` reference in one map of the component IDs, SHALL visit each component and each `component` reference a fixed number of times for the reference check and the cycle check, and SHALL use no recursion that grows with the length of a chain.

#### Scenario: A ring of 20000 components

- **WHEN** a model has 20000 entities with one component each, and each `next` refers to the next component, and the last to the first
- **THEN** the validation gives one warning of a cycle, throws no `RangeError`, and ends in the time limit of the test

#### Scenario: The time grows with the size

- **WHEN** the validation runs for a ring of 5000 and for a ring of 20000 components
- **THEN** the time for 20000 is at most 12 times the time for 5000
