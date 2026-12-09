## ADDED Requirements

### Requirement: The position of a mover is smooth

The fields `x` and `y` of the type `Mover` SHALL have `smooth: true`. No other field of the model of the full size SHALL have the key `smooth`. The key SHALL NOT change the values that the script `Mover` writes.

#### Scenario: The definitions

- **WHEN** a test reads the definition of `Mover` of `fullSizeModel()`
- **THEN** `x` and `y` have `smooth: true`, and `frame`, the fields of `Room`, and the fields of `Thing` have no key `smooth`

#### Scenario: The same writes

- **WHEN** a construct with the model and the script applies `time/advance` with 50 ms
- **THEN** the part `update` holds 18 writes, and `x` of each mover changes by 3.5
