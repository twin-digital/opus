# Spec Delta

## ADDED Requirements

### Requirement: One row for a syntax error that two sources report

The panel and the counts of the tab SHALL NOT show a row of the key `scripts` whose message holds `ERR_INVALID_TYPESCRIPT_SYNTAX` when the key `check` holds an `error` row of the source `script` with the same file and a line. They SHALL NOT show an `error` row of the key `views` with a line when the key `check` holds an `error` row of the source `view` with the same file, a line, and a message that starts with `TS1`.

#### Scenario: A syntax error in a script

- **WHEN** `Count.ts` has a syntax error at line 2, so the key `scripts` holds the row of the loader and the key `check` holds the row `TS1005 ...` at line 2
- **THEN** the panel shows one row for `Count.ts`: the row of the check, with `2:<column>`, and the tab counts one error

#### Scenario: A syntax error in a script and Run

- **WHEN** `Count.ts` has a syntax error and the person presses Run, and play fails to load `Count.ts`
- **THEN** the panel shows one row for the syntax error (the row of the check), and the tab counts one error

#### Scenario: A syntax error in a view

- **WHEN** `Count.tsx` has a syntax error, so the key `views` holds the row of the page server with a line and the key `check` holds a row `TS1...` with a line
- **THEN** the panel shows only the row of the check for `Count.tsx`

#### Scenario: A load fault that is not a syntax error

- **WHEN** the key `scripts` holds the row `the code file cannot be loaded: Cannot find package 'png'` of `Cross.ts`, and the key `check` holds the row `TS2307 ...` of `Cross.ts`
- **THEN** the panel shows the two rows
