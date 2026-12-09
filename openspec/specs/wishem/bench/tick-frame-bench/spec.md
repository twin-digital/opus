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

The frame case SHALL draw the model with the React renderer in the pinned browser of `@thrashplay/wishem-browser-server`: the view of the shown room with 800 tiles, and a view for each of the 9 movers. The construct SHALL run its clock at the step, with the script `Mover` and its option `frame`. The check of the tick commit SHALL use the field `frame` of a first mover, which jumps and changes at each tick of the run.

#### Scenario: The commit holds the tick

- **WHEN** the page measures the end of the commit of a tick
- **THEN** the element of the first mover shows the `frame` of that tick, and the check catches a probe commit that is earlier than the commit that draws the tick, and one that is later
- **AND** the page counts each tick that the check does not accept as not valid

#### Scenario: A sample that is not valid

- **WHEN** one tick or more of a run has no commit of its own, or a commit that does not show its `frame`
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

The report of `bench:report` SHALL hold one line for each limit with the limit, the measured value, and `pass` or `fail`. The limit 1 (tick) SHALL pass when the 95th percentile of the tick time with one link client is below 4 ms at each step. The limit 2 (frame) SHALL pass when, at each step, the sum of the 95th percentile of the tick commits and the 95th percentile of the frame commits of the production page is below 8 ms.

#### Scenario: Each step passes

- **WHEN** the tick time is 2 ms, the tick commit is 3 ms, the frame commit is 1 ms, and the motion is 1.2 logical pixels at each step
- **THEN** the three limits have `pass`, and the line of the limit 3 gives `1.20 logical pixels`

#### Scenario: The step of 16 ms fails the frame limit

- **WHEN** the tick commit is 3 ms and the frame commit is 1 ms at 50 ms and 33 ms, and the tick commit is 6 ms and the frame commit is 3 ms at 16 ms
- **THEN** the limit 2 has `fail` with `9.00 ms at 16 ms (tick commit 6.00 ms, frame commit 3.00 ms)`, and the limit 3 is decided by the motion only

#### Scenario: No step passes

- **WHEN** the tick time is 12 ms at each step, and the motion is 1.2 logical pixels at each step
- **THEN** the limit 1 has `fail`, and the limit 3 has `pass`

#### Scenario: A value at the limit

- **WHEN** the tick time is exactly 4 ms at one step
- **THEN** the limit 1 has `fail`

#### Scenario: A case is missing

- **WHEN** the folder of the results has no file for the frame time at 33 ms
- **THEN** `bench:report` writes no report, names the missing case, and ends with exit code 1

### Requirement: The report holds the numbers of each step

The report SHALL hold, for each step, the median, the 95th percentile, and the maximum of the tick time (with one link client, and with no client), and for each step and each page (production, and development) the same three numbers of the tick commit, of the frame commit, and of the motion, the load average of each case, and the number of ticks that are not valid.

#### Scenario: The tables

- **WHEN** `bench:report` reads the 9 result files
- **THEN** the report has a table of the tick time with 3 rows and a table of the frame time with 6 rows, and each row of the frame table has the three numbers of the tick commit, of the frame commit, and of the motion

### Requirement: The report says which held work is needed

The report SHALL hold one line for each of these items, with `needed` or `not needed` and the limit that decides it: the batch write of a tick (#676) is needed when the limit 1 fails; the milestone for a PixiJS stage (#832, #945) is needed when the limit 2 fails. The bench and the report SHALL create no issue and no milestone.

#### Scenario: The tick limit fails

- **WHEN** the limit 1 fails and the limit 2 passes
- **THEN** the report has `needed` for #676 and `not needed` for the PixiJS stage, and no other line of held work

#### Scenario: The limit 2 is not valid

- **WHEN** the limit 2 is `not valid`
- **THEN** the line of the PixiJS stage says `not decided (limit 2 not valid)`, and `bench:report` ends with exit code 1

#### Scenario: The step of 16 ms is not valid

- **WHEN** the production case of 16 ms has a tick that is not valid, and motion samples
- **THEN** the limit 2 and the line of the PixiJS stage say `not decided (limit 2 not valid)`, the limit 3 is decided by the motion, and `bench:report` ends with exit code 1

#### Scenario: The motion of a step is not measured

- **WHEN** the production case or the development case of 16 ms holds no motion sample
- **THEN** the line of the limit 3 says `not decided (no motion at 16 ms)`, and `bench:report` ends with exit code 1

### Requirement: The report names the computer and holds no private text

The report SHALL name the model of the processor, the number of cores, the Node.js version, the browser version, the date, and the commit of the run. It SHALL hold no host name and no path of a computer. The views, the page, and the report SHALL hold no file and no text of a game of the owner.

#### Scenario: The text of the report

- **WHEN** a test writes a report from fixture results on a computer with the host name `devbox-7` and the home folder `/home/person`
- **THEN** the report holds the processor model and the versions, and it holds neither `devbox-7` nor `/home/person`

### Requirement: The page measures the motion between two frames

During the measured ticks, the page SHALL read the drawn position (`data-x` and `data-y`) of the first mover at each frame of the browser, in its own frame loop. A motion sample SHALL be the distance between the positions of two frames in a sequence. The result file of a frame case SHALL hold the motion samples. The result SHALL give the median, the 95th percentile, and the maximum of the motion, with the rule of the 95th percentile of the other samples. The motion values are in logical pixels.

#### Scenario: The samples of a run

- **WHEN** the frame case of 50 ms ends with 1,000 measured ticks
- **THEN** the result holds one motion sample for each frame of the page between the first and the last measured tick, and more motion samples than ticks

#### Scenario: The renderer draws between two ticks

- **WHEN** the short frame case of `test:ui` ends
- **THEN** the drawn `x` of the first mover took more different values than the number of measured ticks

### Requirement: The page measures two kinds of commits

The page SHALL measure two kinds of commits:

- A tick commit: for each tick, the time from the arrival of the `applied` message of the tick to the end of the React commit that draws that tick.
- A frame commit: for each frame callback of the renderer, the time from the start of the callback to the end of the React commit that it causes.

#### Scenario: The frame commits

- **WHEN** the frame case of 50 ms ends with 1,000 measured ticks
- **THEN** the result holds one frame commit sample for each frame callback of the renderer between the first and the last measured tick, and each sample is a time in milliseconds of 0 or more

### Requirement: The limit 3 is the motion of the worse page

The value of the limit 3 (motion) at a step SHALL be the larger of the 95th percentile of the motion of the production page and of the development page. The limit 3 SHALL pass when this value is 2 logical pixels or less at each step.

#### Scenario: A motion at the limit

- **WHEN** the motion is exactly 2 logical pixels at one step, and below at the other steps
- **THEN** the limit 3 has `pass`

#### Scenario: A motion above the limit

- **WHEN** the motion is 2.4 logical pixels at 50 ms and below 2 at the other steps
- **THEN** the limit 3 has `fail` with `2.40 logical pixels at 50 ms`

#### Scenario: A motion above the limit on the development page only

- **WHEN** the motion at 50 ms is 2.4 logical pixels on the development page and 1.2 on the production page, and each other motion is below 2
- **THEN** the limit 3 has `fail` with `2.40 logical pixels at 50 ms`

### Requirement: The line of a limit gives its details

The line of a limit that fails SHALL give the worst step and its value. The line of the limit 2 SHALL also give the values of the development page, which decide no limit.

#### Scenario: The line of the limit 2 that fails

- **WHEN** the limit 2 fails
- **THEN** its line gives the worst step and its value, and the values of the development page

### Requirement: The report gives the link part of a tick

The report SHALL give, for each step, the link part of a tick: the 95th percentile with one link client minus the 95th percentile with no client.

#### Scenario: The link part

- **WHEN** `bench:report` reads the 9 result files
- **THEN** the report gives, for each step, the 95th percentile with one link client minus the 95th percentile with no client
