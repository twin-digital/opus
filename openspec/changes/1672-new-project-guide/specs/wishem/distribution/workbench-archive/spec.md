# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The installed wishem command has five subcommands`
- TO: `### Requirement: The installed wishem command has its subcommands`

## MODIFIED Requirements

### Requirement: The installed wishem command has its subcommands

The installed `wishem` command SHALL have the subcommands `new`, `workbench`, `start`, `build`, `export`, `test`, `actions`, and `id`, and one usage line for each. `start` and `build` SHALL behave as `wishem/host-nodejs/cli` and `wishem/distribution/product-build` give. `wishem/distribution/project` gives `new`, `workbench`, `test`, and `id`. No subcommand, or an unknown subcommand, SHALL print the usage lines and end with exit code 2.

#### Scenario: No subcommand

- **WHEN** the designer runs `wishem` with no argument
- **THEN** the command prints eight usage lines that start with `wishem new`, `wishem workbench`, `wishem start`, `wishem build`, `wishem export`, `wishem test`, `wishem actions`, and `wishem id`, and ends with exit code 2

#### Scenario: A subcommand that is not known

- **WHEN** the designer runs `wishem open`
- **THEN** the command prints the usage lines and ends with exit code 2

#### Scenario: The start of a construct

- **WHEN** the designer runs `wishem start workbench/model --port 0` in a new project
- **THEN** the command prints the address of the link, as the `wishem` command of a checkout does
