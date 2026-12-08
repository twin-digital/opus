# wishem/bench/tick-frame-bench Specification

## Purpose

Defines the bench that measures the tick time of a product construct and the frame time of a React page with the model of the full size, the limits that the results are compared with, and the report. The model belongs to `wishem/bench/full-size-model`.

## Requirements

### Requirement: One command runs the bench with no window

The package `@thrashplay/wishem-bench` SHALL have the script `bench`. With no option it SHALL run each case (the tick time and the frame time, at the steps 50 ms, 33 ms, and 16 ms), SHALL open no window, and SHALL write one result file for each case. The options `--kind`, `--step`, and `--mode` SHALL select one case, so that one command can end in less than 150 seconds. Each result file SHALL hold the counts of entities, tiles, and moved components of its run.

#### Scenario: Two runs

- **WHEN** a person runs the tick case of 50 ms two times
- **THEN** the two result files hold the same counts: 95 entities, the same number of tiles (from 6,500 to 6,700), and 9 moved components

#### Scenario: One case

- **WHEN** a person runs `bench --kind tick --step 16`
- **THEN** the command writes one result file for the tick time at 16 ms and ends with exit code 0

#### Scenario: A step that is not known

- **WHEN** a person runs `bench --kind tick --step 20`
- **THEN** the command writes no file, prints `bench: the step 20 is not 50, 33, or 16`, and ends with exit code 2

### Requirement: The tick time is the time of one time/advance in a product construct

The tick case SHALL start a product construct of `@thrashplay/wishem-construct-manager` in the Node.js process of the bench, with the model of the full size, the script `Mover`, a stopped clock, and one client of the link. It SHALL send `time/advance` with the step as `ms`, one after the other, and SHALL measure for each the time from the send of the input to its result. The result SHALL also hold the same measurement with no client of the link.

#### Scenario: A run

- **WHEN** the tick case of 33 ms ends
- **THEN** its result holds 1,000 samples for the construct with one link client and 1,000 samples for the construct with no client, and each sample is a time in milliseconds greater than 0

#### Scenario: The construct is the product construct

- **WHEN** the tick case runs
- **THEN** each tick writes exactly 18 fields of the store, and the record of the construct holds `update/start` and then 1,100 inputs `time/advance`

### Requirement: The frame time is the time from a link message to the end of the commit

The frame case SHALL draw the model with the React renderer in the pinned browser of `@thrashplay/wishem-browser-server`: the view of the shown room with 800 tiles, and a view for each of the 9 movers. The construct SHALL run its clock at the step. For each tick, the page SHALL measure the time from the arrival of the `applied` message of the tick to the end of the React commit that draws that tick. The check of the commit SHALL use a first mover whose `x` changes at each tick of the run.

#### Scenario: The commit holds the tick

- **WHEN** the page measures the end of the commit of a tick
- **THEN** the element of the first mover shows the position of that tick, and the check catches a probe commit that is earlier than the commit that draws the tick, and one that is later
- **AND** the page counts each tick that the check does not accept as not valid

#### Scenario: A sample that is not valid

- **WHEN** one tick or more of a run has no commit of its own, or a commit that does not show its position
- **THEN** the result holds the number of these ticks, the report shows the number, and the limit 2 has the result `not valid` in place of `pass`

#### Scenario: What the page draws

- **WHEN** the page drew the first tick
- **THEN** the document holds 800 tile elements and 9 mover elements

### Requirement: The frame case has two modes

The frame case SHALL run with a production build of the page (the mode `production`) and with the development page (the mode `development`), and SHALL write one result file for each mode.

#### Scenario: The two modes

- **WHEN** the frame cases of 50 ms end
- **THEN** one result file holds 1,000 samples of the mode `production`, and one holds 1,000 samples of the mode `development`

### Requirement: A case measures 1,000 ticks after 100 discarded ticks

Each case SHALL discard the samples of the first 100 ticks and SHALL then measure 1,000 ticks. The options `--ticks` and `--discard` SHALL change the two numbers for a test.

#### Scenario: The default numbers

- **WHEN** a case runs with no option for the numbers
- **THEN** the construct applies 1,100 ticks or more, and the result holds 1,000 samples

#### Scenario: A short run of a test

- **WHEN** a case runs with `--ticks 20 --discard 5`
- **THEN** the result holds 20 samples

### Requirement: Each result gives the median, the 95th percentile, and the maximum

For each case and each mode, the result SHALL give the median, the 95th percentile, and the maximum of the measured samples, in milliseconds. The 95th percentile SHALL be the sample at the position `ceil(0.95 × n)` of the sorted samples.

#### Scenario: A known list

- **WHEN** the function gets the samples 1 to 100
- **THEN** the median is 50.5, the 95th percentile is 95, and the maximum is 100

### Requirement: The report compares the results with three limits

The report of `bench:report` SHALL hold one line for each limit with the limit, the measured value, and `pass` or `fail`. The limit 1 (tick) SHALL pass when the 95th percentile of the tick time with one link client is below 4 ms at each step. The limit 2 (frame) SHALL pass when the 95th percentile of the frame time of the production page is below 8 ms at each step. The limit 3 (motion) SHALL pass when the step of 16 ms passes the limits 1 and 2.

#### Scenario: Each step passes

- **WHEN** the tick time is 2 ms and the frame time is 5 ms at each step
- **THEN** the three limits have `pass`, and the line of the limit 3 says that a sprite at 70 logical pixels each second moves 1.12 logical pixels in a tick of 16 ms

#### Scenario: The step of 16 ms fails the frame limit

- **WHEN** the frame time is 5 ms at 50 ms and 33 ms, and 9 ms at 16 ms
- **THEN** the limit 2 has `fail`, and the limit 3 has `fail` with the smallest step that passes (33 ms) and its motion (2.31 logical pixels)

#### Scenario: No step passes

- **WHEN** the tick time is 12 ms at each step
- **THEN** the limit 1 has `fail`, and the limit 3 has `fail` with the text `no step passes the limits 1 and 2`

#### Scenario: A value at the limit

- **WHEN** the tick time is exactly 4 ms at one step
- **THEN** the limit 1 has `fail`

#### Scenario: A case is missing

- **WHEN** the folder of the results has no file for the frame time at 33 ms
- **THEN** `bench:report` writes no report, names the missing case, and ends with exit code 1

### Requirement: The report holds the numbers of each step

The report SHALL hold, for each step, the median, the 95th percentile, and the maximum of the tick time (with one link client, and with no client) and of the frame time (production, and development), the load average of each case, and the number of ticks that are not valid. It SHALL give, for each step, the link part of a tick: the 95th percentile with one link client minus the 95th percentile with no client.

#### Scenario: The tables

- **WHEN** `bench:report` reads the 9 result files
- **THEN** the report has a table of the tick time with 3 rows and a table of the frame time with 6 rows, and each row has the three numbers

### Requirement: The report says which held work is needed

The report SHALL hold one line for each of these items, with `needed` or `not needed` and the limit that decides it: the batch write of a tick (#676) is needed when the limit 1 fails; the milestone for a PixiJS stage (#832, #945) is needed when the limit 2 fails; "the React renderer draws between two ticks" is needed when the limit 3 fails. The bench and the report SHALL create no issue and no milestone.

#### Scenario: The tick limit fails

- **WHEN** the limit 1 fails and the limit 2 passes
- **THEN** the report has `needed` for #676, `not needed` for the PixiJS stage, and `needed` for the draw between two ticks, because the limit 3 fails when the limit 1 fails at 16 ms

#### Scenario: The limit 2 is not valid

- **WHEN** the limit 2 is `not valid`
- **THEN** the line of the PixiJS stage, the line of the limit 3, and the line of the draw between two ticks say `not decided (limit 2 not valid)`, and `bench:report` ends with exit code 1

#### Scenario: The step of 16 ms is not valid

- **WHEN** the limit 2 is `fail`, the tick time at 16 ms passes the limit 1, and the production case of 16 ms has a tick that is not valid and a 95th percentile below 8 ms
- **THEN** the line of the limit 3 and the line of the draw between two ticks say `not decided (the step of 16 ms is not valid)`, and `bench:report` ends with exit code 1

### Requirement: The report names the computer and holds no private text

The report SHALL name the model of the processor, the number of cores, the Node.js version, the browser version, the date, and the commit of the run. It SHALL hold no host name and no path of a computer. The views, the page, and the report SHALL hold no file and no text of a game of the owner.

#### Scenario: The text of the report

- **WHEN** a test writes a report from fixture results on a computer with the host name `devbox-7` and the home folder `/home/person`
- **THEN** the report holds the processor model and the versions, and it holds neither `devbox-7` nor `/home/person`
