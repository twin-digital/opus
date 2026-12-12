# wishem/flow/ui-run-metrics Specification

## Purpose

The data of the Metrics tab about the periodic UI runs of main: the runs and their failure rate, the cost of each bug fix, the rework that a red main causes in other changes, and the tile that tells if main is red now.

## Requirements

### Requirement: The runs series has one entry for each sweep run

The data SHALL have one entry for each row of `<state>/ui-sweep.csv` in the last 14 days, oldest first. Each entry SHALL give the time, the SHA, the result (`pass`, `fail`, or `error`), the bug cell, and the count of distinct failing spec files. A missing or empty log SHALL give an empty series.

#### Scenario: A failed run with three spec files

- **WHEN** the log has one `fail` row with `failing_specs` `a.spec.ts;b.spec.ts;c.spec.ts`
- **THEN** the runs series has one entry with the result `fail` and the spec count 3

#### Scenario: No log file

- **WHEN** `ui-sweep.csv` does not exist
- **THEN** the runs series is empty, and the other series are empty

#### Scenario: A row older than 14 days

- **WHEN** the log has a row 15 days old
- **THEN** the runs series does not hold it

### Requirement: The failure rate is for each UTC day

The data SHALL have one entry for each UTC day that has a run in the last 14 days. Each entry SHALL give the count of runs, of `fail` runs, and of `error` runs, and the failure rate: the `fail` runs divided by the `pass` and `fail` runs. A day with only `error` runs SHALL have the rate `null`.

#### Scenario: One fail and three pass runs on one day

- **WHEN** one day has one `fail` row and three `pass` rows
- **THEN** the entry of the day has the rate 0.25

#### Scenario: Only error runs

- **WHEN** one day has only `error` rows
- **THEN** the entry of the day has the rate `null`

### Requirement: The fix cost of each bug

For each bug number of a `fail` row, the data SHALL give the time of the bug, the merged fix pull request, the hours from the bug to the merge, and the weighted units of `token-log.mjs --by change` for that bug number. The merged fix SHALL be the latest merged pull request that closes the bug with a closing keyword (Closes, Fixes, or Resolves). With no such pull request, a bug closed as completed SHALL have the latest merged pull request that refers to the bug and merged at or before the close. An open bug with no such pull request SHALL have no fix, and the hours up to now.

#### Scenario: A fixed bug

- **WHEN** bug #2200 was opened at 10:00 and the pull request that refers to it merged at 13:30
- **THEN** the fix entry of #2200 has that pull request and 3.5 hours

#### Scenario: An open bug

- **WHEN** bug #2201 has no merged pull request
- **THEN** its fix entry has no pull request, no fix hours, and the hours from the bug to now

#### Scenario: A bug that was not filed

- **WHEN** a `fail` row has the bug cell `not-filed`
- **THEN** no fix entry is made for it

### Requirement: The red window of each bug

Each bug SHALL have one red window. It SHALL start at the time of the first `fail` row of the bug and end at the merge of its fix, at the close of the bug when no fix merged, or now when the bug is open. The spec files of the window SHALL be the failing spec file paths of each row of the bug. A part id in the cell is not a spec file and SHALL not count, in the window or in a part.

#### Scenario: A window that ends at the fix

- **WHEN** the first fail row of bug #2200 is at 10:00 and its fix merged at 13:30
- **THEN** the window of #2200 is from 10:00 to 13:30

### Requirement: The rework of other changes in a red window

The rework SHALL hold each other change that has a failed UI part of a receipt in the window of a bug, on a spec file of that window. For each such change, it SHALL give the count and the minutes of those parts, and its gate runner and fixer agents active in the window with their minutes and units. The change of the bug itself and the sweep SHALL not count. Each part and each agent SHALL count one time, in the window with the earliest start that holds it.

#### Scenario: A gate of another change fails on the same spec

- **WHEN** a receipt of the worktree `2150-x` has a failed UI part at 11:00 whose log names `a.spec.ts`, and the window of #2200 (10:00 to 13:30) holds `a.spec.ts`
- **THEN** the rework of #2200 holds change 2150 with that part, its minutes, and the gate runner and fixer agents of #2150 active in the window

#### Scenario: A failure on another spec

- **WHEN** the failed UI part of change 2150 names only `z.spec.ts`, which is not a spec of the window
- **THEN** the rework of #2200 does not hold change 2150

#### Scenario: A failure outside the window

- **WHEN** the failed UI part starts at 14:00, after the window of #2200 ends
- **THEN** the rework of #2200 does not hold it

#### Scenario: Two open windows hold the same part

- **WHEN** the windows of #2200 (10:00 to now) and #2201 (12:00 to now) both hold a failed UI part of change 2150 at 12:30 on `a.spec.ts`
- **THEN** the rework of #2200 holds the part, and the rework of #2201 does not

### Requirement: The rework total for each UTC day

The data SHALL give, for each UTC day, the total minutes and units of the rework, apart from the fix cost.

#### Scenario: Two rework entries on one day

- **WHEN** two rework entries of one day have 20 and 10 agent minutes and 3 and 2 units
- **THEN** the entry of the day has 30 minutes and 5 units

### Requirement: The main-red tile

The tile SHALL take the newest `pass` or `fail` row. It SHALL be `green` for a `pass` row, `red` for a `fail` row whose bug has no merged fix, `fix-merged` for a `fail` row whose bug has a merged fix, and `unknown` with no such row. A `red` tile SHALL give the time of the first `fail` row after the last `pass` row, and the bug of the newest `fail` row.

#### Scenario: Main is red

- **WHEN** the rows are `pass` at 08:00, `fail` (#2200) at 10:00, and `fail` (#2201) at 12:00, and #2201 has no merged fix
- **THEN** the tile is `red`, since 10:00, with the bug #2201

#### Scenario: Error rows do not change the tile

- **WHEN** the newest row is `error` and the row before it is `pass`
- **THEN** the tile is `green`

#### Scenario: No row

- **WHEN** the log has no `pass` or `fail` row
- **THEN** the tile is `unknown`

### Requirement: One read gives all the data

The command `node ui-run-metrics.mjs` SHALL print the data as one JSON object and end with exit code 0, also when GitHub or the token log cannot be read. Each source that cannot be read SHALL add one line to the list `errors`, and its values SHALL be empty, `null`, or 0 units. The data SHALL read GitHub only with REST, and SHALL read each open bug at most one time in 10 minutes.

#### Scenario: No GitHub

- **WHEN** the command runs with `WISHEM_NO_GITHUB=1`
- **THEN** it prints the JSON object with exit code 0, each fix has no pull request, and `errors` names GitHub

#### Scenario: A second read within 10 minutes

- **WHEN** one process reads the data two times within 10 minutes and a bug is open
- **THEN** GitHub gets one read of that bug
