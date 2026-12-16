## MODIFIED Requirements

### Requirement: A failed restart of a product construct reports an earlier process that ended

When the earlier process ended before or during the restart, the construct manager SHALL print the line of the failed restart with `The earlier process ended.` The construct SHALL be `failed`.

#### Scenario: The earlier process ends during a restart

- **WHEN** a test kills the earlier process after a new process fails
- **THEN** the terminal shows the line with `The earlier process ended.`, and the construct is `failed`

#### Scenario: The thaw start limit kills the earlier process

- **WHEN** the earlier process does not serve again in the start limit after `thaw`, the construct manager kills it, and a `serving` message of the earlier process arrives before its end
- **THEN** the result of the restart has `ended`, the terminal shows the line with `The earlier process ended.`, and the construct is `failed`

#### Scenario: The earlier process answers thaw with failed

- **WHEN** the earlier process answers `thaw` with `failed` after a new process fails, and the construct manager kills it
- **THEN** the result of the restart has `ended`, the terminal shows the line with `The earlier process ended.`, and the construct is `failed`
