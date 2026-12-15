# wishem/workbench/build-control Specification

## Purpose

Defines the build from the workbench of a project: the part `build`, its inputs, and the build runner that builds the product of the project.

## Requirements

### Requirement: The part build

The workbench of a project SHALL have the model part `build`. The part SHALL hold the project name (the name of the project folder, with no path) and the state of the build: `idle`, `running`, `done` with the folder, or `failed` with the lines. The first state SHALL be `idle`. The workbench SHALL have no part `build` when it has no project.

#### Scenario: The first part

- **WHEN** the workbench starts for the project folder `/home/ana/games/my-game`
- **THEN** the part `build` is `{ project: 'my-game', state: { status: 'idle' } }`

#### Scenario: No project

- **WHEN** the workbench starts with no option `project`
- **THEN** the joined state has no part `build`

### Requirement: One build runs at a time

The input `build/start` SHALL set the state `running`. While the state is `running`, the part SHALL refuse `build/start`, and the state SHALL not change.

#### Scenario: A second start

- **WHEN** a build runs, and the page sends `build/start`
- **THEN** the input is refused, and the part does not change

### Requirement: Only the build runner reports a build

The part SHALL apply `build/report` only from the source `build-runner`, and only for the `startSeq` of the running build. A different report SHALL change nothing or be refused.

#### Scenario: A report from a different source

- **WHEN** the source `page` sends `build/report`
- **THEN** the input is refused

#### Scenario: A late report

- **WHEN** `build-runner` reports with a `startSeq` that is not the `startSeq` of the running build
- **THEN** the part does not change

### Requirement: The build runner builds the product of the project

When the state becomes `running`, the build runner SHALL run the build of `wishem build` in a child Node.js process that the workbench process starts with `NODE_ENV=production`, for the product model, the product scripts, and the React views of the project, with the project name as the name. At the end it SHALL report `done` with the folder relative to the project root, or `failed` with the lines of the failure. The build SHALL NOT stop or restart a running construct.

#### Scenario: A build that passes

- **WHEN** a person builds the project `my-game` from the page
- **THEN** the state becomes `done` with the folder `build/my-game`

#### Scenario: The product runs during the build

- **WHEN** the construct `play` runs and a build runs
- **THEN** the construct `play` keeps the same start and runs after the build

#### Scenario: The workbench stopped during a build

- **WHEN** the workbench starts and the part `build` has the state `running`
- **THEN** the build runner reports `failed` with `wishem: the workbench stopped during the build. Build again.`

### Requirement: The lines of a failure hold no absolute path

The lines of a failed build SHALL be the lines of the build error, each with its `wishem:` prefix, with the project root removed from each path. A failure that is not a build error SHALL give one line `wishem: <message>`, as the command.

#### Scenario: A product script that cannot be loaded

- **WHEN** a product script of `my-game` throws at load, and a person builds from the page
- **THEN** the state is `failed`, its lines are the lines that `wishem build` prints for the same project with `<root>/` removed, and no line holds the project root
