# wishem/asset-trial/image-trial-measures Specification

## Purpose

Defines the measures of an image trial run, the evaluation and the report of a run, the compare tool, and the calibration of the thresholds of the judge.

## Requirements

### Requirement: The measures of a run

`wishem-image-trial measures <run>` SHALL write `private/measures.json` and print one line for each measure: its name, its value, and its source. The measures SHALL be:

- the output tokens and the API time of each wish of the in-app agent (the wish times of the copy);
- the image cost of each result (the price note of each picture of a `Generate` stage), of each slot and of the run (the gateway record);
- the rounds: the requests of the image service for each slot, the runs of the judge stages for each slot, the runs of the `Set judge` stages, and the submits;
- the designer effort: the wishes, the words of the wishes, the clicks, the keys, the selects of an output, and the runs that a person started (the session logs and the command log of the driver);
- the Wishem effort: the runs of the stages that cost no money, the runs of the judge stages, the count of stock steps against the count of steps written in the run (the stages of the pipelines of the slots whose type is a type of Wishem, against the other stages), the judge tokens (the model record), and the in-app agent tokens;
- the headline: the designer actions (wishes, clicks, and keys) for each slot that passes the evaluation;
- the gate passes and fails, the picture scores and the set score of each submit, and the count of refused bundles;
- the pictures made outside the pipeline (`image-call` and `import` lines of the session logs; the target is 0);
- the criteria refusals (the lines of the model record with `refused` `criteria-refused`; the target is 0), and the mark `criteria reachable` of each submit.

A measure whose source is missing SHALL have the value `not recorded` and SHALL name the missing source. The measures SHALL hold no criteria and no text of a wish.

#### Scenario: A run with no driver log

- **WHEN** the copy has no `commands.jsonl`
- **THEN** the clicks and the keys are `not recorded (.wishem/driver/commands.jsonl)`, and the other measures have values

#### Scenario: The cost of a slot

- **WHEN** the gateway record has three requests of `enemy-a` with the costs 0.08, 0.08, and 0.00718
- **THEN** the image cost of `enemy-a` is 0.16718

### Requirement: The evaluation of a run

`wishem-image-trial evaluate <run>` SHALL run the final check of the submit (`finalCheck`) on the frozen set of the passing submit, or of the last submit when no submit passed, and SHALL write `private/evaluation.json` and `private/report.md`. It SHALL read each sidecar of the scripts folders of the copy as `submit` does, and SHALL give the mark `criteria reachable` with the script paths in `evaluation.json` and the report. The report SHALL give the run facts of `run.json` (no criteria, no brief text), the models of the designer, of the in-app agent, of the judge, and of the leak check, the line `- Vision: open` for a run with an open vision or `- Vision: hidden` for a run with no vision, the preflight (`preflight: pass at <time>`, `preflight: fail at <time>`, or `preflight: not run`), the end of the run, the result of each slot at submit and at evaluation, the score of each animation and of the screenshot at submit and at evaluation, each measure, and the outcome: `pass`, `fail`, `pass from luck` (a pass at submit and a fail at evaluation), or `no submit`. When `run.json` has `baseline` `true` and the run has no baseline, `evaluate` SHALL make the baseline arm after it writes the evaluation and the report, SHALL add the section `## Baseline arm` to the report and `baselineArm` to `run.json`, and SHALL count its cost apart from the cost of the run. A fault of the arm SHALL keep the evaluation files and give `evaluate: the baseline arm failed: <reason>` with exit code 1. It SHALL write the contact sheets of the evaluated set into `private/`.

#### Scenario: A pass from luck

- **WHEN** submit 4 passed, and the evaluation gives `enemy-c` a picture score below the threshold
- **THEN** the outcome is `pass from luck`, and the report gives both scores of `enemy-c`

#### Scenario: A run with no submit

- **WHEN** the time of a run ended before the first submit
- **THEN** `evaluate` checks the current pictures of the slots as a submit 0, and the outcome is `no submit`

#### Scenario: A script that can reach the criteria

- **WHEN** the copy holds a wished stage whose sidecar declares `model: true`
- **THEN** the report gives `criteria reachable` with the path of the script, and the owner decides if the run is valid

#### Scenario: The vision in the report

- **WHEN** a run has `visionSha256` in `run.json`
- **THEN** the report has the line `- Vision: open` and no text of the vision

#### Scenario: The preflight in the report

- **WHEN** the run has `private/preflight.json` with a pass at 10:02
- **THEN** the report has the line `preflight: pass at <time>` with that time

#### Scenario: The judges of trial 2 in the report

- **WHEN** a run of all slots has an evaluation
- **THEN** the report has one row for each of the four animations and one row for the screenshot, each with the score at submit and at evaluation

### Requirement: The compare of runs

`wishem-image-trial compare <run> <run> [<run> ...]` SHALL print a table with one column for each run and one row for each measure, then the list of the parts of `run.json` that differ (the pin commit, the brief, the criteria, the gate set, the judge version, the thresholds, the limits, the designer model, the agent model, and the vision). When the judge version or the criteria of two runs differ, it SHALL print no score row and SHALL print `scores are not compared: the judge version or the criteria differ`. A run with no `measures.json` SHALL give `compare: <run> has no measures; run measures first` and exit code 1.

#### Scenario: Two runs on two pins

- **WHEN** run 1 and run 2 have different pin commits and the same judge version
- **THEN** the table has the scores, and the list of differences names only the pin commit

#### Scenario: An open and a hidden vision

- **WHEN** run 1 has no vision and run 2 has an open vision, and the other parts are equal
- **THEN** the list of differences names only `vision`

#### Scenario: Other criteria

- **WHEN** the criteria marks differ
- **THEN** the table has no score row, and the line about the scores is printed

### Requirement: The baseline arm

`wishem-image-trial baseline <run>` SHALL send the art text of the run and the slot list of the run to the image service, with no Wishem stage. The art text of a run with an open vision SHALL be the full text of `private/vision.md`. The art text of a run with no vision SHALL be the sections `The world` and `Requirements` of the brief (the title line and each other section are dropped). The plain prompt of a slot SHALL hold the art text, then the name, the size, and the role (the description) of the slot. Each slot of an animation of the manifest SHALL get its pictures from the animate endpoint, and each slot of the floor of the manifest SHALL get its pictures from the tileset endpoint (see the requirements below). Each other slot of the run SHALL get each option from one plain request (`create-image-pixen`) with its plain prompt. The command SHALL write `baselinePromptLength` to `private/run.json`: a table from each slot name to the length of its prompt in characters. It SHALL make 8 options for each unit: each animation, the floor, and each other slot. The picture judge SHALL pick the best option of each slot by its picture score, and the best option of an animation or of the floor by the rule of the pick of a unit. The picked pictures SHALL get the final check of a submit (the gates, the picture judge, the animation judge, the screenshot judge, and the set judge). The requests SHALL go direct to the image service, and their cost SHALL count apart from the budget of the run and SHALL show in the last line of the output and in `private/baseline/report.md`. The judge calls SHALL use the model command of the run with the operator token. The command SHALL make no request when the run has no thresholds, no valid gate set, no brief, no criteria, no art section in the brief of a run with no vision, an empty vision file of a run with an open vision, or a plain prompt of more than 2000 characters. A slot whose size the image service does not take SHALL get its requests at the nearest size with the same aspect ratio that the service takes, each option SHALL be scaled to the slot size with nearest-neighbour before the judge, and the request size SHALL show in the record and in the report. A slot with no such size SHALL get no request. The arm SHALL send 8 requests for each slot that is not in an animation or the floor, 16 requests for each animation (8 plain requests and 8 animate requests), and 8 tileset requests for the floor, and no more. Each line of `private/baseline.jsonl` SHALL name the `endpoint` of its request and the unit (the slot, the animation, or `floor`) in `slot`. A run that has `private/baseline/result.json` SHALL give `baseline: the baseline of the run exists.` and exit code 1.

#### Scenario: A baseline

- **WHEN** a run has 2 slots and one of them has a size that the service does not take
- **THEN** the service gets 16 requests, the options of the second slot are scaled to its size, each slot has 8 option files at slot size, and the best option of each slot is in `private/baseline/set/`

#### Scenario: A baseline of a run with an open vision

- **WHEN** a run has an open vision whose file holds `fake-vision-5e2a` and a brief with no section `The world` or `Requirements`
- **THEN** each plain prompt starts with `fake-vision-5e2a`, and the arm does not stop for a missing art section

#### Scenario: A vision that is too long

- **WHEN** the plain prompt of a slot with the vision of the run has 2001 characters
- **THEN** the arm sends no request, prints `baseline: the plain prompt of the slot <slot> has 2001 characters. The limit is 2000.`, and ends with exit code 1

#### Scenario: A repeated baseline

- **WHEN** `baseline` runs again after a fault of the judge, and the option files exist
- **THEN** it sends no request for an option that has a file

### Requirement: The compare of a run with its baseline

`wishem-image-trial compare <run> --baseline` SHALL print a table with the picture score and the gate result of each slot, the score of each animation, the score of the screenshot, the set score and the set gate result, and the image cost, for the run (from `private/evaluation.json` and the gateway record) and for the baseline arm. When the judge versions differ, it SHALL print no score and SHALL print `scores are not compared: the judge version or the criteria differ`. A run with no evaluation SHALL give `compare: <run> has no evaluation; run evaluate first`, and a run with no baseline SHALL give `compare: <run> has no baseline; run baseline first`, both with exit code 1.

#### Scenario: The run against the baseline

- **WHEN** a run has an evaluation and a baseline with the same judge version
- **THEN** the table has one row for each slot, each animation, the screenshot, and the set, with the score of each arm, and a cost row that shows the cost of the baseline apart from the budget of the run

### Requirement: The calibration of the thresholds

`wishem-image-trial calibrate <run> --pictures <folder>` SHALL read the subfolders `good`, `middle`, and `bad` of the folder, each with PNG files named `<slot>.png`, and SHALL score each picture with the picture judge, each animation whose frames are all in the subfolder with the animation judge, and each subfolder that holds all slots of the run with the set judge and the screenshot judge, through the model command of the run with the operator token. It SHALL write `private/calibration.json` and print the mean, the lowest, and the highest score of each label, and the proposed thresholds: the picture threshold is the mean of the lowest `good` picture score and the highest `middle` picture score, with one decimal; the animation threshold is the mean of the lowest `good` animation score and the highest `middle` animation score; the set threshold and the screenshot threshold are each the mean of the `good` and the `middle` score. It SHALL print `the owner approves the thresholds` and SHALL NOT write a threshold into any configuration. A label with no picture SHALL give `calibrate: <folder>/<label> has no picture` and exit code 1.

#### Scenario: A calibration

- **WHEN** the `good` picture scores are 80 to 90, the `middle` scores are 55 to 70, the `good` set scores 85, and the `middle` set scores 60
- **THEN** the proposed picture threshold is 75.0, and the proposed set threshold is 72.5

#### Scenario: No full set for the set threshold

- **WHEN** the `good` subfolder or the `middle` subfolder does not hold all slots of the run
- **THEN** each label with a full set prints its set score and its screenshot score, and the last line has `no set threshold` and `no screenshot threshold`

#### Scenario: The thresholds of the animations and the screenshot

- **WHEN** the `good` animation scores are 70 to 82, the `middle` animation scores are 50 to 62, the `good` screenshot scores 80, and the `middle` screenshot scores 64
- **THEN** the proposed animation threshold is 66.0, and the proposed screenshot threshold is 72.0

#### Scenario: A label with no full animation

- **WHEN** the `middle` subfolder has no full animation
- **THEN** the line of `middle` has no animation score, and the last line has `no animation threshold`

### Requirement: The product type changes of a run

`wishem-image-trial measures <run>` SHALL have the measure `product type changes`: a table of the counts `added`, `changed`, and `removed` of the component types of the product model of the copy, against the fixture game, by type ID. The measure SHALL hold no label of a type and no text of a wish.

#### Scenario: A run that changes no product type

- **WHEN** the designer makes art only through the pipelines of the slot assets
- **THEN** the measure `product type changes` is `added 0, changed 0, removed 0`

#### Scenario: A run in which the agent changes the type Image

- **WHEN** the in-app agent adds the field `scale` to the type `Image` of the copy, and adds one new component type
- **THEN** the measure `product type changes` is `added 1, changed 1, removed 0`

#### Scenario: A copy with no product model

- **WHEN** the product model of the copy cannot be read
- **THEN** the measure `product type changes` is `not recorded (product/model/definitions)`, and the other measures have values

### Requirement: The baseline arm animates each animation

For each option of an animation of the manifest, the arm SHALL send one plain request for the first frame slot, then one request to `animate-with-text-v3` with that picture as `first_frame`, `frame_count` 4, `no_background` `true`, `enhance_prompt` `true`, and the action text of the animation. The 4 pictures of the answer, in order, SHALL be the option of the frame slots, in the order of `frames`. An answer with fewer than 4 pictures SHALL be a failed request.

#### Scenario: An animation of four frames

- **WHEN** the manifest has the animation `enemy-a` with the frames `enemy-a` to `enemy-a-4`, and the service answers each animate request with 4 pictures
- **THEN** the service gets 8 plain requests and 8 animate requests for `enemy-a`, and each frame slot has 8 option files at slot size

#### Scenario: An answer with three frames

- **WHEN** the animate answer of option 2 of `explosion` holds 3 pictures
- **THEN** the record has a line with `endpoint` `animate-with-text-v3` and `error` `The answer holds 3 frames.`, and no frame slot of `explosion` has option 2

### Requirement: The action text of an animation

The action text of an animation SHALL be the description of its first frame slot, then `A loop of 4 frames.` when the animation loops, or `4 frames, played one time.` when it does not loop. It SHALL hold no text of the vision and no text of the brief.

#### Scenario: The action of the explosion

- **WHEN** the manifest has the animation `explosion` with `loop` `false`
- **THEN** its action text ends with `4 frames, played one time.`

### Requirement: The baseline arm makes the floor as one tileset

For each option of the floor of the manifest, the arm SHALL send one request to `create-tileset` with `mode` `pro`, `transition_size` 0, the tile size of the floor, the plain prompt of `floor-base` as `lower_description`, and the plain prompt of `floor-patch` as `upper_description`. It SHALL read the tileset, and SHALL give each floor slot the tile whose corners match the slot: lower is the base floor and upper is the patch floor.

#### Scenario: The tiles of the floor

- **WHEN** a tileset answer has the 16 tiles of all corner patterns
- **THEN** `floor-base` and `floor-base-2` get the tile with 4 lower corners, `floor-patch` and `floor-patch-2` the tile with 4 upper corners, `floor-edge-n` the tile with upper corners SW and SE, and `floor-corner-nw` the tile with only SE upper

#### Scenario: A tileset with a missing tile

- **WHEN** a tileset answer has no tile with only SE upper
- **THEN** the record has a line with `endpoint` `create-tileset` and `error` `The tileset has no tile for floor-corner-nw.`, and no floor slot has that option

#### Scenario: A floor tile size that the service does not take

- **WHEN** the floor of the manifest has a tile of 40 pixels
- **THEN** the arm sends no tileset request, and the report names each floor slot as a slot with no option, with the reason `the tileset endpoint takes only tiles of 16, 32, or 64 pixels`

### Requirement: The baseline arm waits for a background job

An answer with `background_job_id` SHALL make the arm read the job at `GET /v2/background-jobs/<id>` until its `status` is `completed` or `failed`, with a wait between two reads. The pictures of an animation SHALL be `last_response.images` of the completed job. The tiles of a tileset SHALL come from `GET /v2/tilesets/<tileset_id>` after the job completes. A failed job, or a job that does not complete in the time limit of the request, SHALL be a failed request.

#### Scenario: A job that fails

- **WHEN** the job of an animate request gives `status` `failed`
- **THEN** the record has a line with `error` `The background job failed.`, and the arm goes on with the next option

#### Scenario: A job that does not end

- **WHEN** the job of a tileset request stays `processing` past the time limit of the request
- **THEN** the record has a line with `status` 504 and `error` `The image service did not answer.`

### Requirement: The pick of a unit

The arm SHALL pick one option for each animation and one option for the floor. An option of a unit SHALL take part only when each slot of the unit has a picture and a picture score. The pick SHALL be the option with the highest mean picture score of the slots of the unit; with equal means, the lower option number. Each slot of the unit SHALL get the picture of the picked option. A unit with no option that takes part SHALL give each of its slots no option.

#### Scenario: The frames come from one option

- **WHEN** option 3 of `enemy-b` has the highest mean score, and option 5 has the highest score of `enemy-b-2` alone
- **THEN** each of `enemy-b` to `enemy-b-4` gets the picture of option 3

#### Scenario: A run with one frame of an animation

- **WHEN** the slots of the run are `player-ship` and `enemy-a`
- **THEN** the arm makes the animation `enemy-a` with its 4 frames and picks by the mean of the 4 frames, and only `enemy-a` gets a pick and the final check

### Requirement: The report names the endpoint of a slot

Each line of a slot in the output and in `private/baseline/report.md` SHALL end with `via animate-with-text-v3` for a slot of an animation and `via create-tileset` for a slot of the floor. The line of a slot that a plain request made SHALL name no endpoint.

#### Scenario: The line of a floor tile

- **WHEN** the arm picks option 2 of the floor
- **THEN** the line of `floor-edge-n` has `option 2` and ends with `via create-tileset`

### Requirement: The calibration proposes the gate settings

`calibrate` SHALL also run the gates of the final check on the pictures of each label, with no model call. It SHALL write the lowest and the highest measured value of each label for each gate setting to `gates` of `private/calibration.json`. A gate whose member slots are not all in a label SHALL give no value for that label.

#### Scenario: The measures of a label

- **WHEN** the `bad` subfolder holds each slot of the run
- **THEN** `gates` of `private/calibration.json` has the lowest and the highest `bad` value of each gate setting

### Requirement: The calibration proposes a number for each gate setting

`calibrate` SHALL propose each gate setting from the `good` values: the lowest value, rounded down to one decimal, for a lower limit; the highest value, rounded up to one decimal, for an upper limit; `none` when `good` has no value. It SHALL print one line for each setting before the last line, and SHALL NOT write a setting into any configuration.

#### Scenario: The proposal of a lower limit

- **WHEN** the lowest `contrast` lightness of the `good` pictures is 18.46, and the lowest of the `middle` pictures is 9.2
- **THEN** a line is `gate contrast.lightness: good 18.46 to 41.3, middle 9.2 to 30.1, bad 1.05 to 12, proposed 18.4`

#### Scenario: The proposal of an upper limit

- **WHEN** the highest `seams` ratio of the `good` pictures is 1.62
- **THEN** the line of `seams.ratio` ends with `proposed 1.7`

#### Scenario: A gate with no full set of good pictures

- **WHEN** the `good` subfolder has `explosion` and `explosion-2` only
- **THEN** the lines of `frames.differMin`, `frames.differMax`, and `growth.grow` have `good no value` and end with `proposed none`

### Requirement: The owner sees the contact sheets

`evaluate`, `baseline`, and `calibrate` SHALL write, with mode 0600, the contact sheets of each set that they judge: `sheet.png` and `sheet-2x.png` (each slot on the base floor tile, at scale 1 and 2), `animation-<name>.png` for each judged animation (its frames in order, at scale 2), and `screenshot.png` (the screenshot that the judge scored). The folder SHALL be `private/`, `private/baseline/`, or `private/calibration/<label>/`.

#### Scenario: The sheets of an evaluation

- **WHEN** `evaluate` checks a submit of all slots
- **THEN** `private/` has `sheet.png`, `sheet-2x.png`, the four files `animation-enemy-a.png`, `animation-enemy-b.png`, `animation-enemy-c.png`, and `animation-explosion.png`, and `screenshot.png`

#### Scenario: The screenshot is the picture of the judge

- **WHEN** `evaluate` writes `screenshot.png`
- **THEN** the file has the same pixels as the picture that the screenshot judge of that evaluation saw

#### Scenario: The sheets of a calibration

- **WHEN** `calibrate` reads a `bad` subfolder that holds all slots of the run
- **THEN** `private/calibration/bad/` has `sheet.png`, `sheet-2x.png`, one animation file for each animation, and `screenshot.png`
