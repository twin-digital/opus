## ADDED Requirements

### Requirement: The entry holds the time totals of the wish

A wish report MAY hold `times`: whole numbers of 0 or more for `totalMs`, `modelMs`, `toolMs`, `checkMs`, `calls`, and `turns`, and the optional `apiMs` and `outputTokens`. The part SHALL refuse a report whose `times` does not have that form. A report SHALL set or remove `times` of the entry, like each other field of the full state.

#### Scenario: A report with totals

- **WHEN** the agent subsystem reports the status `done` with `times` `{ totalMs: 446000, modelMs: 301200, toolMs: 144800, checkMs: 92300, calls: 22, turns: 31 }`
- **THEN** the entry holds that `times`

#### Scenario: A report with totals that are not correct

- **WHEN** the agent subsystem reports `times` with `totalMs` -1
- **THEN** the part refuses the report, and the entry does not change

#### Scenario: An undo keeps the totals

- **WHEN** an undo of a wish with `times` is done
- **THEN** the entry of the wish still holds the same `times`
