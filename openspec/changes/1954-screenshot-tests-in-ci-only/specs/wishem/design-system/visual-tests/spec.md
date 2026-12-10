# Spec Delta

## ADDED Requirements

### Requirement: Only the pull request checks compare screenshots

A run of the UI tests with the `CI` variable set SHALL compare each screenshot with its baseline. A run with no `CI` variable SHALL compare no screenshot with a baseline, SHALL skip each test whose only check is a screenshot, and SHALL run each other test.

#### Scenario: A local run of the workbench application

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide` with no `CI` variable
- **THEN** each test whose title ends with `: screenshot` is not run, each accessibility test runs, and no file in `tests/__screenshots__/` changes

#### Scenario: A local run with a changed component

- **WHEN** a person changes the height of the app bar and runs the tests with no `CI` variable
- **THEN** no test fails because of a screenshot

#### Scenario: The pull request checks

- **WHEN** the pull request checks run the UI tests
- **THEN** each screenshot test runs and compares its screenshot with its baseline

### Requirement: The baselines come from a run of the checks

Each baseline image SHALL come from an image that a run of the pull request checks took in the pinned web browser. A baseline that a run of the pull request checks took SHALL pass in the next run of the pull request checks with no other change.

#### Scenario: A baseline from a run of the checks

- **WHEN** a person copies the images of a failed run of the pull request checks into the baselines and pushes them with no other change
- **THEN** the screenshot tests pass in the pull request checks

## MODIFIED Requirements

### Requirement: Screenshot tests of the style guide

A test SHALL take a screenshot of each section of the style guide in light mode and in dark mode, and compare it with a baseline image. The baseline images SHALL be files in the repository. In a run with the `CI` variable set, the test SHALL fail when a screenshot is different from its baseline.

#### Scenario: Nothing changed

- **WHEN** the tests run and no source file of the style guide changed after the baselines were made
- **THEN** each screenshot agrees with its baseline and the tests pass

#### Scenario: The look of a component changed

- **WHEN** a person changes the height of the app bar and the pull request checks run the tests
- **THEN** the test of the components section fails for each theme and gives an image of the difference

### Requirement: A command updates the baselines

One command SHALL take the run ID of the pull request checks, get the images of the screenshots that were different from their baseline or had no baseline in that run, and write them as the baseline images. The command SHALL change only those baselines.

#### Scenario: Update after an intended change

- **WHEN** a person changes the height of the app bar, pushes, the checks fail, the person runs the command with the ID of that run, and pushes the new baselines
- **THEN** the baselines of the components section are new files, the other baselines are the same, and the checks pass

#### Scenario: A run with no failed screenshot

- **WHEN** a person runs the command with the ID of a run that has no report artifact
- **THEN** the command changes no file and says that the run has no images

## REMOVED Requirements

### Requirement: The same result on each computer

**Reason**: A local run compares no screenshot, so a baseline from a development computer is not a source of baselines.
**Migration**: Take each baseline from the images of a run of the pull request checks (requirement "The baselines come from a run of the checks").
