# wishem/bench/wish-time-bench Specification

## Purpose

Times the parts of a wish and a hand save on a fixture game of the size of the hands-on test, with no real model, so that a change can show its gain with numbers.

## Requirements

### Requirement: The bench case builds a fixture game of the test size

The bench case SHALL build, in a new temporary folder for each run, a project with a product of 6 component types, 6 product scripts of about 1,100 lines in total, and 6 product views. Each script and each view SHALL pass the code check. The fixture SHALL be the same at each run.

#### Scenario: The fixture passes the check

- **WHEN** the case builds the fixture, and the tool server checks each script and each view
- **THEN** each check passes, and the scripts hold 1,000 to 1,200 lines in total

### Requirement: The bench case replays the tool calls of the 446 s wish

The bench case SHALL start the workbench with the scripted adapter, send one wish, and replay 12 reads (`readScript` for each script, `readView` for each view) and then 22 writes: 14 calls of `writeScript` on 5 scripts and 8 calls of `writeView` on 3 views. Each write SHALL change the code and pass the check. The case SHALL read the time record of the wish from `.wishem/wish-times/<wish>.json`.

#### Scenario: One run of the replay

- **WHEN** the case runs one replay
- **THEN** the wish ends with the status `done` and 22 changes, its time record has 34 call rows, and the case prints the median and the maximum of the duration and of the check time of `readScript`, `readView`, `writeScript`, and `writeView`, and the totals of the record

### Requirement: The bench case times a hand save

The bench case SHALL start the construct `play` and save a new version of one product script to its file 5 times. For each save, it SHALL time the write of the file to the new code in the part `product-code`, and to the first state of `play` that the new handler made. A save with no result in 30 s SHALL count as a timeout.

#### Scenario: Five hand saves

- **WHEN** the case saves the script 5 times
- **THEN** it prints the median and the maximum of the time to the code part and of the time to the first state of `play` with the new handler, and the number of timeouts

### Requirement: The bench case gives a result file

The bench case SHALL write one JSON result file to the folder of `--out` (default `.results` of the package) with the date, the commit, the rows of each run, and the hand-save times, and SHALL take `--runs <n>` (default 3) and `--keep` (keep the fixture folder and print its path). A wrong option SHALL give exit code 2, and a failed run SHALL give exit code 1.

#### Scenario: A wrong option

- **WHEN** a person runs `pnpm bench:wish --runs zero`
- **THEN** the case prints `bench-wish: the number of runs zero is not a whole number of 1 or more` and ends with exit code 2
