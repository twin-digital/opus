# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The installed wishem command has four subcommands`
- TO: `### Requirement: The installed wishem command has five subcommands`

## MODIFIED Requirements

### Requirement: The installed wishem command has five subcommands

The `wishem` command of an installed workbench SHALL have the subcommands `new`, `workbench`, `start`, `build`, and `test`. The usage lines SHALL name all five. `start` and `build` SHALL behave as the specifications `wishem/host-nodejs/cli` and `wishem/distribution/product-build` give. The specification `wishem/distribution/project` gives `new`, `workbench`, and `test`. No subcommand, or a different subcommand, SHALL print the usage lines and end with exit code 2.

#### Scenario: No subcommand

- **WHEN** the designer runs `wishem` with no argument
- **THEN** the command prints five usage lines that start with `wishem new`, `wishem workbench`, `wishem start`, `wishem build`, and `wishem test`, and ends with exit code 2

#### Scenario: A subcommand that is not known

- **WHEN** the designer runs `wishem open`
- **THEN** the command prints the five usage lines and ends with exit code 2

#### Scenario: The start of a construct

- **WHEN** the designer runs `wishem start workbench/model --port 0` in a new project
- **THEN** the command prints the address of the link, as the `wishem` command of a checkout does
