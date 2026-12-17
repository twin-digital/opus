# Spec Delta

## ADDED Requirements

### Requirement: A new project has the guide

`wishem new` SHALL write `GUIDE.md` (the guide of `wishem/distribution/project-guide`) into the root of the new project, with the bytes of the guide of the installed workbench. `README.txt` SHALL name `GUIDE.md` and the command `wishem id <kind>`. A failure of the write of the guide SHALL leave no part of a project at the folder.

#### Scenario: The guide of a new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/GUIDE.md` has the same bytes as the guide of the installed workbench

#### Scenario: The README names the guide

- **WHEN** the designer reads `README.txt` of a new project
- **THEN** it names `GUIDE.md` and the command `wishem id <kind>`

#### Scenario: The guide cannot be written

- **WHEN** the copy of the guide fails during `wishem new my-game`
- **THEN** no folder `my-game` exists after the command

### Requirement: wishem id prints a new ID

The launcher command `wishem id <kind>` SHALL print one new ID and end with exit code 0. The kinds and their prefixes SHALL be `entity` (`e`), `component` (`c`), `component-type` (`ct`), `field` (`fld`), and `asset` (`a`). An ID SHALL be the prefix, an underscore, and a random UUID in lowercase. The command SHALL read and write no file.

#### Scenario: An ID of an entity

- **WHEN** a person runs `wishem id entity`
- **THEN** the command prints one line `e_<uuid>`, and a model with an entity of that ID passes the validation of the model

#### Scenario: Each call gives a new ID

- **WHEN** a person runs `wishem id field` two times
- **THEN** the two lines are different, and each starts with `fld_`

### Requirement: wishem id refuses a kind that it does not know

A kind that is not in the list of "wishem id prints a new ID", no kind, or more than one argument SHALL make `wishem id` print `wishem: the kind of an ID is one of entity, component, component-type, field, asset`, then the usage lines, and end with exit code 2.

#### Scenario: A kind that is not known

- **WHEN** a person runs `wishem id player`
- **THEN** the command prints the line of the kinds and the usage lines, and ends with exit code 2

#### Scenario: No kind

- **WHEN** a person runs `wishem id`
- **THEN** the command prints the line of the kinds and the usage lines, and ends with exit code 2

### Requirement: The usage lines name wishem id

The usage lines of the launcher SHALL hold the line `wishem id <entity|component|component-type|field|asset>`.

#### Scenario: The usage

- **WHEN** a person runs `wishem` with no argument
- **THEN** the usage lines hold the line of `wishem id`
