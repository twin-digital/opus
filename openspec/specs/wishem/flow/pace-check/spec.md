# wishem/flow/pace-check Specification

## Purpose

The pace check of the lead agent reads the token pace of a short window and the weekly pace, gives one step for the soft caps, and records both inputs and the result in `pace-log.csv`.

## Requirements

### Requirement: The pace check reads two inputs

The pace check SHALL read the window pace: the weighted units of `token-log.mjs` from the start of the window to now, divided by the hours of the window. The window is `pace.windowHours` of `control/limits.json` (default 2). The pace check SHALL read the weekly pace: the field `pace` of `usage-report.mjs status --json` (points against an even use of the week).

#### Scenario: The window pace is units per hour

- **WHEN** `token-log.mjs` gives 78.4 weighted units for the last 2 hours and `pace.windowHours` is 2
- **THEN** the window pace is 39.2 units per hour

#### Scenario: The weekly pace comes from the last report

- **WHEN** `usage-report.mjs status --json` gives `pace` -6.5 and `reportDue` false
- **THEN** the weekly pace is -6.5 points

### Requirement: Each input has one band

The window band SHALL be `high` above `pace.slotDownAbove`, `low` below `pace.slotUpBelow`, and `on` otherwise. The week band SHALL be `ahead` above `pace.weekBandPoints` (default 3), `behind` below the negative of that value, and `even` otherwise. The week band SHALL be `unknown` when the status gives no pace, gives `reportDue` true, or fails.

#### Scenario: A pace on a limit is in the middle band

- **WHEN** the window pace is equal to `pace.slotDownAbove` and the weekly pace is equal to `pace.weekBandPoints`
- **THEN** the window band is `on` and the week band is `even`

#### Scenario: An old report gives no week band

- **WHEN** the status gives `reportDue` true
- **THEN** the week band is `unknown`

### Requirement: Each mix of the bands gives one step

The step SHALL come from this table (rows: window band; columns: week band ahead, even, behind, unknown): high gives down, down, none, down; on gives down, none, up, none; low gives none, up, up, up.

#### Scenario: A high window with a week behind holds the caps

- **WHEN** the window band is `high` and the week band is `behind`
- **THEN** the step is `none`

#### Scenario: A low window with a week ahead holds the caps

- **WHEN** the window band is `low` and the week band is `ahead`
- **THEN** the step is `none`

#### Scenario: A week behind raises the caps at an on-target window

- **WHEN** the window band is `on` and the week band is `behind`
- **THEN** the step is `up`

#### Scenario: With no week band the window band decides

- **WHEN** the week band is `unknown`
- **THEN** the step is `down` for `high`, `none` for `on`, and `up` for `low`

### Requirement: The step moves each soft cap inside its hard cap

The step `down` SHALL lower each soft cap by one, and `up` SHALL raise each soft cap by one. A soft cap SHALL stay from 0 to its hard cap (`caps.implementers`, `caps.total`). The earlier soft caps are those of the last row of `pace-log.csv`. When the last row has no soft caps that are whole numbers of 0 or more, the earlier soft caps are the hard caps.

#### Scenario: A soft cap stays at its hard cap

- **WHEN** the earlier soft caps are equal to the hard caps and the step is `up`
- **THEN** the new soft caps are equal to the hard caps

#### Scenario: A soft cap is never below 0

- **WHEN** the earlier soft implementer cap is 0 and the step is `down`
- **THEN** the new soft implementer cap is 0

#### Scenario: A hold at 0 is kept

- **WHEN** the last row has soft caps 0 and 0, the hard caps are 20 and 20, and the step is `none`
- **THEN** the new soft caps are 0 and 0

### Requirement: Each pace check appends one row with both inputs and the result

The pace check SHALL append one row to `<state>/pace-log.csv` with the columns `time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,week_pace,window_band,week_band,step,note`. `week_pace` SHALL be empty when the week band is `unknown`. With `--dry-run`, the pace check SHALL print the row and write no file.

#### Scenario: A row records both inputs and the step

- **WHEN** the window pace is 41.2, the weekly pace is 5.1, and the step is `down`
- **THEN** the new row has `41.2` in `units_per_hour`, `5.1` in `week_pace`, `high` in `window_band`, `ahead` in `week_band`, and `down` in `step`

#### Scenario: A dry run writes nothing

- **WHEN** the pace check runs with `--dry-run`
- **THEN** it prints the row and `pace-log.csv` does not change

### Requirement: A file with the earlier header keeps its rows

When `pace-log.csv` has the header `time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note`, the pace check SHALL write the new header and keep each earlier row, with empty values in the four new columns before `note`. When the file has a different header, the pace check SHALL write nothing and end with exit code 2.

#### Scenario: An earlier row keeps its note

- **WHEN** the file has the earlier header and the row `2026-12-09T21:09Z,39.2,2,21,4,8,5,9,one less, opus reviews`
- **THEN** that row becomes `2026-12-09T21:09Z,39.2,2,21,4,8,5,9,,,,,one less, opus reviews`

#### Scenario: An unknown header stops the check

- **WHEN** the first line of the file is `a,b,c`
- **THEN** the pace check changes no file and ends with exit code 2
