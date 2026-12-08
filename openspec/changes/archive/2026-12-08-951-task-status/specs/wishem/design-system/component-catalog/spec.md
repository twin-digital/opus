## MODIFIED Requirements

### Requirement: The toolkit package

The general components of the catalog SHALL be in the package `@thrashplay/wishem-ui`, with the token values and the CSS of the workbench. Its one module entry SHALL export only these components, `TaskStatus`, and the types of their props. The page and the style guide SHALL import them from the package. A component that is a part of the page SHALL stay in the page package.

#### Scenario: The entry of the package

- **WHEN** a test reads the value exports of `@thrashplay/wishem-ui`
- **THEN** they are `Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `TaskStatus`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`, and no other

#### Scenario: The style guide after the move

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** each screenshot that `main` has matches its baseline with no update, and the axe check of each group finds no violation

#### Scenario: The task status from the package

- **WHEN** a view of a project imports `TaskStatus` from `@thrashplay/wishem-ui`
- **THEN** the code check passes, and the page draws the component with the classes of the package

## ADDED Requirements

### Requirement: The task status

The package `@thrashplay/wishem-ui` SHALL have `TaskStatus`, which shows one `TaskView`. It SHALL show a badge for the status (Idle `neutral`, Working `info` with the spinner, Failed `danger`, Interrupted `warning`), the badge `Out of date` (`warning`) when `outOfDate` is `true`, the event when the status is not `idle`, the progress while it works, the error, and `Stop` while it works and `onStop` exists. It SHALL use only the tokens and the components of the catalog, and add no token.

#### Scenario: A working task

- **WHEN** `TaskStatus` gets a working task of `generate` with the progress `Asking the service` and an `onStop`
- **THEN** it shows the badge `Working` with the spinner, `generate · Asking the service`, and the button `Stop`

#### Scenario: A stopped task

- **WHEN** it gets a failed task with the error `The task was stopped.`
- **THEN** it shows the badge `Failed` and the text `The task was stopped.`, and no button `Stop`

#### Scenario: A stop that is refused

- **WHEN** the person presses `Stop`, and `onStop` gives a rejection
- **THEN** `Stop` shows the loading state until the outcome, and then the text `The task is not stopped.` with the text of the outcome, in the element with `role="status"`

#### Scenario: The refusal text goes

- **WHEN** the refusal text shows, and the status of the task changes or the person presses `Stop` again
- **THEN** the refusal text goes

#### Scenario: Reduced motion

- **WHEN** the browser has `prefers-reduced-motion: reduce`
- **THEN** the spinner of the badge `Working` does not turn

### Requirement: The task status with a keyboard and a screen reader

The badges, the error, and the outcome text of a refused stop of `TaskStatus` SHALL be in one element with `role="status"`. The progress and `Stop` SHALL be outside it. `Stop` SHALL have the accessible name `Stop the task <event>`, or `Stop the task` with no event, and SHALL work with Enter and Space. When the status stops being `working` while `Stop` has the focus, the focus SHALL move to the root element of `TaskStatus`.

#### Scenario: A stop with the keyboard

- **WHEN** the person moves the focus to `Stop` with Tab, presses Enter, and the status becomes `failed`
- **THEN** the focus is on the root element of `TaskStatus`, and the live region holds `Failed` and `The task was stopped.`

#### Scenario: A narrow column

- **WHEN** `TaskStatus` of a working task with a long progress is shown in a container 320 pixels wide
- **THEN** the text wraps, `Stop` stays in view, and no part needs a horizontal scroll

### Requirement: The style guide shows the task status and a view of a task

The components section SHALL have the group `tasks` with the specimens "Task status, idle", "Task status, working", "Task status, working with progress", "Task status, stopping", "Task status, stop refused", "Task status, failed", "Task status, stopped", "Task status, interrupted", "Task status, out of date", "Task status, out of date and failed", "Task status, no stop", "Task view, working", "Task view, failed", "Task view, out of date", and "Task view, narrow", in light mode and in dark mode.

#### Scenario: The view of a task

- **WHEN** a person opens the specimen "Task view, working"
- **THEN** it shows a React view drawn with `stubViewTools`, with a prompt, a thumbnail, the button `Generate`, and `TaskStatus` of a working task

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-tasks-light.png` and `components-tasks-dark.png` match the baselines, and the axe check of the group finds no violation
