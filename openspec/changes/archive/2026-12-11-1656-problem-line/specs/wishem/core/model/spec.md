# Spec Delta

## ADDED Requirements

### Requirement: The problem of two owners with one ID names the second owner

When two entities, or two assets, have the same ID, the path of the problem SHALL name the second entity or the second asset as a whole: the list and the index, with no `id` after them. The message SHALL stay as it is.

#### Scenario: Two entities with one ID

- **WHEN** the entities at the index 0 and the index 1 have the same ID
- **THEN** the model is not correct, and the problem has the path `['entities', 1]` and the message that names the entity and the ID

#### Scenario: Two assets with one ID

- **WHEN** the assets at the index 0 and the index 2 have the same ID
- **THEN** the problem has the path `['assets', 2]`

#### Scenario: The thing of the problem

- **WHEN** two entities have the same ID
- **THEN** the thing of the problem has the kind `entity` and the label of the second entity
