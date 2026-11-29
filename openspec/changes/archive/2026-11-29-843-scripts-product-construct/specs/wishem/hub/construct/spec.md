## MODIFIED Requirements

### Requirement: The hub gives an input to each model subsystem that declares its type

The hub SHALL give an accepted input to each model subsystem that declares the type of the input, in the order of the list, and to no other model subsystem. A model subsystem SHALL return the new value of its part. While a model subsystem applies an input, it SHALL be able to read the joined state, and that state SHALL hold the new parts of the model subsystems that are earlier in the order and the parts of the later model subsystems as they were before the input.

#### Scenario: Two subsystems declare one type

- **WHEN** the model subsystems `time` and `physics` are in that order, the two declare `time/advance`, and an input of that type arrives
- **THEN** `time` applies the input first, and `physics` reads the new part of `time` while it applies the input

#### Scenario: A subsystem that does not declare the type

- **WHEN** an input of the type `time/advance` arrives and the model subsystem `store` does not declare it
- **THEN** `store` does not get the input, and its part is the same object as before

#### Scenario: A later subsystem

- **WHEN** the model subsystems `update` and `store` are in that order, the two declare `store/set-field`, and an input of that type arrives
- **THEN** `update` reads the part of `store` from before the input while it applies the input, and then `store` applies the input
