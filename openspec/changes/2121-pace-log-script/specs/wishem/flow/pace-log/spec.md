# Spec Delta

## Purpose

A script measures the token pace of the last 60 minutes and writes one row of `pace-log.csv`, so that no agent writes the pace row by hand.

## ADDED Requirements

### Requirement: The script measures the units of the last 60 minutes

`pace-log.mjs` SHALL get the weighted units from `token-log.mjs` for the 60 minutes before the time of the run. `units_per_hour` SHALL be those units divided by 1 (the hours of the window), rounded to one decimal. `window_hours` SHALL be 1.

#### Scenario: The units of the window

- **WHEN** `token-log.mjs` gives 22.24 weighted units for the window that ends at 2026-12-12T03:46Z
- **THEN** the row has `units_per_hour` 22.2 and `window_hours` 1, and `token-log.mjs` got `--since 2026-12-12T02:46:00.000Z` and `--until 2026-12-12T03:46:00.000Z`

### Requirement: units_per_hour never holds the minutes of the clock

The column `units_per_hour` SHALL hold only the value of the measure. It SHALL not depend on the minute of the time of the run.

#### Scenario: Two runs at different minutes with the same units

- **WHEN** the script runs at 03:46Z and at 03:27Z, and `token-log.mjs` gives 8.0 weighted units each time
- **THEN** each row has `units_per_hour` 8

### Requirement: The script writes one row with the nine columns

The script SHALL append one line to `<state>/pace-log.csv` with the columns `time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note`. `time` SHALL have the form `YYYY-MM-DDTHH:MMZ`. `target` SHALL be `pace.targetUnitsPerHour`, and `cap_implementers` and `cap_total` SHALL be `caps.implementers` and `caps.total` of `control/limits.json`. The script SHALL write the header first when the file does not exist, and SHALL print the row.

#### Scenario: The first row of a new file

- **WHEN** `pace-log.csv` does not exist and the script runs
- **THEN** the file has the header line and one row, and the output of the script is that row

#### Scenario: A row after earlier rows

- **WHEN** `pace-log.csv` has a header and two rows and the script runs
- **THEN** the file has the same three lines and one new row at the end

### Requirement: The script sets the soft caps by the step

The script SHALL take the soft caps of the last row of `pace-log.csv`, or the hard caps when no row has two numbers there. Above `pace.slotDownAbove` it SHALL lower each soft cap by one (step `down`). Below `pace.slotUpBelow` it SHALL raise each by one (step `up`). Else the step is `none`. A soft cap SHALL be at least 1 and at most its hard cap.

#### Scenario: A pace above slotDownAbove

- **WHEN** the last row has soft caps 18 and 18, the hard caps are 20 and 20, `slotDownAbove` is 38, and the pace is 54.2
- **THEN** the new row has soft caps 17 and 17 and its note starts with `down`

#### Scenario: A pace below slotUpBelow at the hard cap

- **WHEN** the last row has soft caps 20 and 20, the hard caps are 20 and 20, `slotUpBelow` is 24, and the pace is 8
- **THEN** the new row has soft caps 20 and 20 and its note starts with `up`

#### Scenario: A lower hard cap

- **WHEN** the last row has soft caps 20 and 20, the hard caps are 3 and 9, and the step is `none`
- **THEN** the new row has soft caps 3 and 9

### Requirement: The note gives the step and the text of the caller

The column `note` SHALL start with the step (`down`, `up`, or `none`) and the units of the window. With `--note <text>`, the note SHALL end with `; <text>`. The script SHALL replace each comma and each line break of the note with `;` and a space.

#### Scenario: A note with a comma

- **WHEN** the script runs with `--note "gates started, planners started"` and the step is `none`
- **THEN** the note is `none: 60 min 30.7 u; gates started; planners started`, and the row has nine columns

### Requirement: The script writes no row when an input fails

The script SHALL end with exit code 1, print one line that names the input, and write no row when `token-log.mjs` fails or gives no total, or when `control/limits.json` gives no number for `pace.targetUnitsPerHour`, `pace.slotDownAbove`, or `pace.slotUpBelow`. An unknown argument SHALL give exit code 2 and the usage line.

#### Scenario: token-log fails

- **WHEN** `token-log.mjs` ends with exit code 1
- **THEN** the script ends with exit code 1, its output names `token-log`, and `pace-log.csv` does not change

#### Scenario: limits.json has no pace

- **WHEN** `control/limits.json` has no `pace` object
- **THEN** the script ends with exit code 1, its output names `pace.targetUnitsPerHour`, and `pace-log.csv` does not change
