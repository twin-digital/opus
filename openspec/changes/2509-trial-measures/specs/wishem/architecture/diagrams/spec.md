# Spec Delta

## MODIFIED Requirements

### Requirement: The entity diagram of the image trial run folder

The architecture document SHALL hold an entity diagram of the image trial run folder, in `nodejs/wishem/docs/architecture/entities-trial-run-light.svg` and `entities-trial-run-dark.svg`. It SHALL show `Run` with the key `trial` and `run`, `GatewayCall` and `ModelCall`, each with the keys `Run` and its line number, `Submit` with the keys `Run` and its number `n`, and `Evaluation` with the key `Run`, with the relationship "Records" from `Run` ("exactly one") to `GatewayCall` and to `ModelCall` (each "zero or more"), the relationship "Has" from `Run` ("exactly one") to `Submit` ("zero or more"), and the relationship "Checks again" from `Evaluation` ("zero or one") to `Submit` ("exactly one").

#### Scenario: A change adds an entity to the run folder

- **WHEN** a change adds a kind of record to the run folder
- **THEN** the entity diagram of the run folder shows the new entity, its keys, and its relationships

#### Scenario: The submits

- **WHEN** a person reads the entity diagram of the run folder
- **THEN** it shows `Submit` with its keys and the relationship "Has"

#### Scenario: The evaluation

- **WHEN** a person reads the entity diagram of the run folder
- **THEN** it shows `Evaluation` and the relationship "Checks again" to the submit that it checks
