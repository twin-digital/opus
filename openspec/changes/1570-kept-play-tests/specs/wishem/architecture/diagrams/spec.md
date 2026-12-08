# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the kept play-tests folder

The container diagram SHALL show the kept play-tests folder (`product/tests/`) as a store of persisted data. The designer edits it, the workbench process reads and writes it, and the Wishem command process reads it. The component diagram of the workbench process SHALL show a relationship from the tool server to the folder.

#### Scenario: The container diagram

- **WHEN** the tool server keeps a play-test, and `wishem test` runs the kept play-tests
- **THEN** the container diagram shows the kept play-tests folder, a relationship from the workbench process with the label "Reads and writes the kept play-tests [file system]", and a relationship from the Wishem command process with the label "Reads the kept play-tests [file system]"

#### Scenario: The component diagram

- **WHEN** the workbench runs with a folder of kept play-tests
- **THEN** the component diagram of the workbench process shows a relationship from the tool server to the kept play-tests folder with the label "Reads and writes the kept play-tests [file system]"

### Requirement: The entity diagram of the kept play-tests

The architecture document SHALL have an entity diagram of the kept play-tests folder: `KeptPlayTest` (key `name`, and `rule`), `Step`, and `Expectation` (`step`, `component`, `field`, `value`), with the relationships to `Component` and `Field` of the model folder.

#### Scenario: The entities

- **WHEN** a kept play-test names a component and a field in an item of `expect`
- **THEN** the entity diagram shows `KeptPlayTest` with "Has" relationships to `Step` and `Expectation`, and relationships from `Expectation` to `Component` and `Field` with the label "Names"

### Requirement: The package dependency view shows the package of the play-tests

The layer "Model and subsystems" SHALL hold `play-test`. The package dependency view SHALL show that `agent` and `command` use it, and that it uses `core` and `hub`.

#### Scenario: The view

- **WHEN** a person runs `node nodejs/wishem/docs/architecture/render.mjs --check`
- **THEN** the check passes, and the package dependency view shows the card of `play-test`
