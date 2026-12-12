## ADDED Requirements

### Requirement: The result records the pin of a trial run

The commands `measure` and `judge` SHALL take the option `--pin <folder>`, the folder of a trial pin. When the pin check passes, `result.json` SHALL hold the key `pin` with the trial, the tag, the commit, and the sha256 of `trial-pin.json`. With no `--pin`, the value of `pin` SHALL be `null`. The pin SHALL NOT change the judge version.

#### Scenario: A set with a pin that agrees

- **WHEN** `measure` runs with `--pin` on a pin folder that `trial-pin check` accepts
- **THEN** `pin.commit` of `result.json` is the commit of `trial-pin.json`, and `pin.sha256` is the sha256 of `trial-pin.json`

#### Scenario: A set with no pin

- **WHEN** `measure` runs with no `--pin`
- **THEN** `pin` of `result.json` is `null`, and the judge version is the same as with a pin

### Requirement: A pin that does not agree gives no result

When the pin check refuses the pin folder, the judge SHALL print each fault line on stderr, write no `result.json` and no `sheet.png`, start no model run, and end with exit code 1.

#### Scenario: A changed archive

- **WHEN** `judge` runs with `--pin` on a pin folder whose archive has a changed byte
- **THEN** stderr has the line with `has sha256`, the out folder has no `result.json`, and the exit code is 1
