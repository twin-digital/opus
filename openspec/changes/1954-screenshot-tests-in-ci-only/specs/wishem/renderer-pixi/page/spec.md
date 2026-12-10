# Spec Delta

## ADDED Requirements

### Requirement: A local run of the screenshot test of the PixiJS page checks the behavior

In a run with no `CI` variable, the screenshot test of the PixiJS page SHALL compare no screenshot with a baseline. It SHALL still check that the screenshots before and after one step are different, that the screenshot after the wait while paused is equal to the screenshot after the step, and that the picture changes after the space key. In the pull request checks, it SHALL also compare the screenshots with `tick-0.png` and `tick-1.png`.

#### Scenario: A local run

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-pixi-page test:ui` with no `CI` variable
- **THEN** the test starts the sample construct and the page server, compares no screenshot with a baseline, and passes

#### Scenario: The input does not go through the link in a local run

- **WHEN** the keys of the page do not submit the step through the link, and a person runs the test with no `CI` variable
- **THEN** the screenshot after one step is equal to the screenshot before it, and the test fails

#### Scenario: The pull request checks

- **WHEN** the pull request checks run the test with the `CI` variable set
- **THEN** the screenshots before and after one step agree with `tick-0.png` and `tick-1.png`, and the test passes
