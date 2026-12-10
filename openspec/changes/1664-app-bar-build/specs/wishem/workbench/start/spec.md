## ADDED Requirements

### Requirement: The option --project names the project root

The start script SHALL take the option `--project <folder>` (`project: { root }` of `WorkbenchOptions`). The option SHALL need `--product`. With it, the start script SHALL add the part `build` with the name of the folder, and SHALL attach the build runner. Without it, the start script SHALL add no part `build` and no build runner.

#### Scenario: A project

- **WHEN** the start script runs with `--product my-game/product/model --project my-game`
- **THEN** the part `build` has the project `my-game`

#### Scenario: A project with no product

- **WHEN** the start script runs with `--project my-game` and no `--product`
- **THEN** it prints `wishem: --project needs --product`, serves no page, and stops with a non-zero exit code
