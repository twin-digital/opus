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

## MODIFIED Requirements

### Requirement: A screenshot test proves that the picture follows the construct through the link

A screenshot test SHALL start the sample construct, paused, and the real command of the page server, and open the page in the pinned web browser with no window. It SHALL screenshot the canvas before a step, after one step, and after a wait while paused. The first two SHALL be different; with CI set, each SHALL agree with a committed baseline. The third SHALL equal the second. After the space key, a later screenshot SHALL differ from the second.

#### Scenario: The test runs on a computer with Docker

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-pixi-page test:ui`
- **THEN** the test starts the sample construct and the page server, opens the page in the Playwright image in Docker, and passes

#### Scenario: The renderer does not follow the store

- **WHEN** the renderer does not set a display object again after the part `store` changes
- **THEN** the screenshot after one step is equal to the screenshot before it, and the test fails

#### Scenario: The input does not go through the link

- **WHEN** the keys of the page do not submit the step through the link
- **THEN** the screenshot after one step is equal to the screenshot before it, and the test fails

#### Scenario: Docker is not available

- **WHEN** Docker is not available
- **THEN** the command stops with an error that says that the screenshot tests need Docker
