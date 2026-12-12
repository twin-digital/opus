# Spec Delta

## MODIFIED Requirements

### Requirement: The bench case builds a fixture game of the test size

With the fixture `test` (the default), the bench case SHALL build, in a new temporary folder for each run, a project with a product of 6 component types, 6 product scripts of about 1,100 lines in total, and 6 product views. Each script and each view SHALL pass the code check. The fixture SHALL be the same at each run.

#### Scenario: The fixture passes the check

- **WHEN** the case builds the fixture, and the tool server checks each script and each view
- **THEN** each check passes, and the scripts hold 1,000 to 1,200 lines in total

### Requirement: The bench case replays the tool calls of the 446 s wish

With the fixture `test` (the default) and the scripted adapter (the default), the bench case SHALL start the workbench with the scripted adapter, send one wish, and replay 12 reads (`readScript` for each script, `readView` for each view) and then 22 writes: 14 calls of `writeScript` on 5 scripts and 8 calls of `writeView` on 3 views. Each write SHALL change the code and pass the check. The case SHALL read the time record of the wish from `.wishem/wish-times/<wish>.json`.

#### Scenario: One run of the replay

- **WHEN** the case runs one replay
- **THEN** the wish ends with the status `done` and 22 changes, its time record has 34 call rows, and the case prints the median and the maximum of the duration and of the check time of `readScript`, `readView`, `writeScript`, and `writeView`, and the totals of the record

### Requirement: The bench case times a hand save

With the scripted adapter, the bench case SHALL start the construct `play` and save a new version of one product script to its file 5 times (the script `Score` with the fixture `test`, the script `Trap` with the fixture `large`). For each save, it SHALL time the write of the file to the new code in the part `product-code`, and to the first state of `play` that the new handler made. A save with no result in 30 s SHALL count as a timeout.

#### Scenario: Five hand saves

- **WHEN** the case saves the script 5 times
- **THEN** it prints the median and the maximum of the time to the code part and of the time to the first state of `play` with the new handler, and the number of timeouts

### Requirement: The bench case gives a result file

The bench case SHALL write one JSON result file to the folder of `--out` (default `.results` of the package) with the date, the commit, the fixture, the adapter, the rows of each run, and the hand-save times, and SHALL take `--runs <n>` (default 3) and `--keep` (keep the fixture folder and print its path). A wrong option SHALL give exit code 2, and a failed run SHALL give exit code 1.

#### Scenario: A wrong option

- **WHEN** a person runs `pnpm bench:wish --runs zero`
- **THEN** the case prints `bench-wish: the number of runs zero is not a whole number of 1 or more` and ends with exit code 2

#### Scenario: A wrong fixture

- **WHEN** a person runs `pnpm bench:wish --fixture huge`
- **THEN** the case prints `bench-wish: the fixture huge is not test or large` and ends with exit code 2

## ADDED Requirements

### Requirement: The bench case builds a large fixture game

With `--fixture large`, the bench case SHALL build a product of 20 component types, 20 scripts and 20 views of 140 to 160 lines each, 2 helper files (one script helper and one view helper, each imported by its code), and 1 input map. Each file SHALL pass the code check, and the fixture SHALL be the same at each run. Other packages SHALL be able to import the generator.

#### Scenario: The size and the shape of the large fixture

- **WHEN** a test makes the large fixture
- **THEN** it has 20 definitions, 20 scripts and 20 views of 140 to 160 lines each with a sidecar each, 2 helper files, and 1 input map, and each script, view, helper, and input map passes the check

#### Scenario: Two builds

- **WHEN** a test makes the large fixture two times
- **THEN** the two sets of files are equal

### Requirement: The bench case replays a wish on the large fixture

With `--fixture large` and the scripted adapter, the bench case SHALL replay 20 calls of `readScript`, 20 calls of `readView`, and 1 call of `writeScript` that changes the handler `trap-reset` of the script `Trap`. The option `--small` SHALL work only with the fixture `test`. The hand saves of the large fixture SHALL change the script `Trap`.

#### Scenario: One scripted run on the large fixture

- **WHEN** a person runs `pnpm bench:wish --fixture large --runs 1`
- **THEN** the wish ends with the status `done` and 1 change, its time record has 41 call rows, the case prints a line of 5 hand saves, and the case ends with exit code 0

#### Scenario: Small and large together

- **WHEN** a person runs `pnpm bench:wish --fixture large --small`
- **THEN** the case prints `bench-wish: --small works only with the fixture test` and ends with exit code 2

### Requirement: The bench case runs one real-model wish

With `--adapter claude`, the bench case SHALL start the workbench with the Claude adapter, send the fixed wish `When a trap is reset, set its damage to 5, not 0.`, and wait at most 30 minutes for its end. A run SHALL fail when the wish does not end with the status `done` and at least 1 change. The default adapter SHALL be `scripted`.

#### Scenario: A wrong adapter

- **WHEN** a person runs `pnpm bench:wish --adapter gpt`
- **THEN** the case prints `bench-wish: the adapter gpt is not scripted or claude` and ends with exit code 2

#### Scenario: A real-model wish times no hand save

- **WHEN** a person runs `pnpm bench:wish --fixture large --adapter claude --runs 1 --keep` and the wish ends `done`
- **THEN** the case prints no hand-save line, and the `Trap` script of the kept folder is the one that the model wrote

#### Scenario: A real-model wish that fails

- **WHEN** the Claude command is not logged in, and a person runs `pnpm bench:wish --fixture large --adapter claude --runs 1`
- **THEN** the case prints `bench-wish: run 1 of 1: failed, the wish ended with the status failed: <message>` and ends with exit code 1

### Requirement: The bench case gives the share of the reads

For each run, the bench case SHALL compute the share of the reads: the model time and the input tokens of the turns that call `readScript` or `readView`, divided by the model time and the input tokens of all turns of the wish. It SHALL also give the code bytes of the read results and the code bytes of the scripts, views, and helper files of the product. It SHALL print the median shares and write them to the result file.

#### Scenario: Two turns, one of which reads

- **WHEN** a record has a turn at 4000 ms that calls `readScript` with 10000 input tokens, a call from 4100 ms to 4200 ms, and a turn at 10200 ms with no tool and 30000 input tokens
- **THEN** the model time of the turns is 4000 ms and 6000 ms, the share of the model time is 40 %, and the share of the input tokens is 25 %

#### Scenario: A record with no turn

- **WHEN** a record of the scripted adapter has no turn row
- **THEN** the case prints `bench-wish: read share: no turns` and gives no share, and the code bytes are still given

### Requirement: The bench case gives the share of the turns after a read

For each run, the bench case SHALL give the after-read time share and the after-read token share. Turn k is an after-read turn when a `readScript` or `readView` call ends from the start of the previous turn up to the start of turn k. The case SHALL print the four median shares and write them to the result file. The stop rule SHALL be met only when both median time shares are under 20 %.

#### Scenario: The read text lands in the next turn

- **WHEN** the record of the scenario "Two turns, one of which reads" is given
- **THEN** the second turn is an after-read turn, the after-read time share is 60 % (6000 of 10000 ms), and the after-read token share is 50 % (20000 growth of 40000 input tokens)

#### Scenario: The decide share is under 20 % and the after-read share is not

- **WHEN** the median time share is 15 % and the median after-read time share is 45 %
- **THEN** the stop rule is not met
