## ADDED Requirements

### Requirement: The task status shows a cycle

When `cycle` of the `TaskView` has one or more IDs, `TaskStatus` SHALL show the badge `Cycle` (`warning`) after the other badges, in its element with `role="status"`. When `error` is `null`, the same element SHALL also hold the line `A chain of tasks makes a cycle: <ids>`, with the text of `describeComponentCycle` of `@thrashplay/wishem-core`. When `error` has a value, `TaskStatus` SHALL show the error and no cycle line. It SHALL add no token.

#### Scenario: The target of a refused write

- **WHEN** `TaskStatus` gets an idle task with `error` `null` and `cycle` `["c_a1", "c_b2", "c_a1"]`
- **THEN** the live region holds the badges `Idle` and `Cycle`, and the text `A chain of tasks makes a cycle: c_a1 -> c_b2 -> c_a1`

#### Scenario: The task whose write was refused

- **WHEN** `TaskStatus` gets a failed task of `changed` with `cycle` `["c_a1", "c_b2", "c_a1"]` and the error `The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.`
- **THEN** the live region holds the badges `Failed` and `Cycle` and the error text one time, and no text `A chain of tasks makes a cycle`

#### Scenario: No cycle

- **WHEN** `TaskStatus` gets a task with `cycle` `null`, or with an empty `cycle`
- **THEN** it shows no badge `Cycle` and no cycle line

#### Scenario: A cycle and out of date

- **WHEN** `TaskStatus` gets an idle task with `outOfDate` `true` and a `cycle`
- **THEN** the badges are `Idle`, `Out of date`, and `Cycle`, in this order

#### Scenario: A long cycle in a narrow column

- **WHEN** `TaskStatus` of a task with a cycle of three full component IDs is shown in a container 320 pixels wide
- **THEN** the cycle line wraps, and no part needs a horizontal scroll

### Requirement: The style guide shows a cycle of tasks

The group `tasks` of the components section SHALL also have the specimens "Task status, cycle", "Task status, cycle and failed", and "Task status, cycle, narrow", in light mode and in dark mode. Each specimen SHALL import `TaskStatus` from `@thrashplay/wishem-ui`.

#### Scenario: The cycle specimens

- **WHEN** a person opens the specimen "Task status, cycle"
- **THEN** it shows the badges `Idle` and `Cycle` and the cycle line of three component IDs

#### Scenario: The screenshot and the axe check after the cycle specimens

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-tasks-light.png` and `components-tasks-dark.png` match the baselines, and the axe check of the group finds no violation
