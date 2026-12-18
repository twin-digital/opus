# wishem/asset-trial/image-trial-submit Specification

## Purpose

Defines the formal submit of an image trial run: the freeze of the set, the final check, the result for the designer, the end of a run, and the record of each submit.

## Requirements

### Requirement: submit freezes the set and runs the final check

`wishem-image-trial submit <run>` SHALL refuse a run that has not started (`submit: the run has not started.`, exit code 1), a run that ended (`submit: the run ended: <why>.`, exit code 1) and a run with no thresholds (`submit: the run has no thresholds.`, exit code 1). Else it SHALL wait for the quiet state of the copy (`waitQuiet` of `change-check`; exit code 2 when the state does not come), copy the PNG file of each slot of the run into `private/submits/<n>/set/`, and then run the final check on these copies only. `<n>` SHALL count from 1.

#### Scenario: A change during the check

- **WHEN** the designer changes a picture of a slot after the freeze and before the end of the check
- **THEN** the check uses the frozen picture, and the record holds the sha256 of the frozen file

#### Scenario: A busy workbench

- **WHEN** a task of the copy works for longer than the limit of the quiet state
- **THEN** `submit` prints the reason, ends with exit code 2, and counts no submit

### Requirement: The final check

The final check SHALL pass when each of these passes:

- each gate of the gate set of the run on its slots: `size` with the size of the manifest; `alpha` (with `opaque` for each floor tile of the manifest); `palette` on each slot; `body` on each slot that is not a floor tile and not a frame of the animation `explosion`, and not `player-shot` or `enemy-shot`; `setPalette` on all slots; `frames` on each animation of the manifest; `growth` on each animation that does not loop; `series` on `shield-block`, `shield-block-2`, and `shield-block-3`; `seams` on the floor; `contrast` on each slot of the run that is not a floor tile; `artifacts.lines` on each slot of the run that is not a floor tile and not `player-shot` or `enemy-shot`, and on each animation of the manifest as a set gate on the first frame; with the settings of `gates` of the run. The gates run only in the final check: no stage type of Wishem is a gate, and the in-app agent cannot offer or add one;
- the made-in-Wishem check of each slot;
- the picture judge on each slot: its score is at least `thresholds.picture`;
- the animation judge on each animation of the manifest whose frames are all slots of the run: its score is at least `thresholds.animation`;
- the screenshot judge on the screenshot of the game, when it is not advisory: its score is at least `thresholds.screenshot`;
- the set judge on all slots, named by slot: its score is at least `thresholds.set`.

The gate set of the run SHALL name `palette`, `body`, `setPalette`, `frames`, `growth`, `series`, `seams`, `contrast`, and `artifacts.lines`, and MAY name `size` and `alpha`. A gate set with another name, `pair` included, SHALL be refused with `the gate set of the run has an unknown check: <names>`.

`submit` SHALL also freeze the PNG file of each slot of the manifest that the run has not. The set gates SHALL run on these files and on the files of the run, and the screenshot SHALL draw these files and the files of the run. These files SHALL have no picture judge, no animation judge, no set judge, and no gate of a slot. A member slot of a set gate with no readable PNG file SHALL give the verdict `skipped`. A set gate with a member slot that is not a slot of the run SHALL be advisory: `setGates` SHALL record it as `{ check, on, verdict, advisory: true }`, the gate SHALL NOT count in the result, and the line to the designer SHALL name it `<check> (advisory)`. A set gate with all member slots in the run SHALL count. The final check of the baseline arm SHALL use the same frozen files and the same rule.

The notes of each slot judge, of each animation judge, of the screenshot judge, and of the set judge SHALL pass through a scrub before they go to the designer or to a file that the designer can read. The scrub SHALL replace each run of 5 or more consecutive words of a note that is also a run of consecutive words of the criteria with `[removed]`. Words are runs of letters and digits, without case. The scrub SHALL keep the rest of the note, and SHALL NOT drop, hold back, or count as refused a note.

The judge SHALL be `loadJudge()` of `image-pipeline/node`, with the settings `judge` of the run, through `createModelHost` with the model command of the run, the criteria of `private/criteria.txt`, and the fixed texts of the judge. Each judge call SHALL count as a model call of the run. No output, error, or record of `submit` SHALL hold the criteria. The picture judge SHALL see one slot in each call. The animation judge SHALL see the frames of one animation in each call. The screenshot judge SHALL see the screenshot only.

#### Scenario: A fail of one gate

- **WHEN** each slot passes except `enemy-shot`, which has a half-transparent pixel
- **THEN** the result is `fail`, and the line of `enemy-shot` names the `alpha` gate and its reason

#### Scenario: A failed gate gives its measured value

- **WHEN** `enemy-shot` has 30 colours and the `palette` gate allows 24
- **THEN** the line of `enemy-shot` has `palette`, the reason, and `measured: colours 30`

#### Scenario: A model command that refuses

- **WHEN** the model command refuses a judge call with exit code 3 (the safety stop)
- **THEN** `submit` prints `submit: the judge could not run: <reason>`, ends with exit code 1, records the submit as `no-result`, and ends the run with `model-calls`

#### Scenario: A judge that cannot run

- **WHEN** the model command fails for the judge calls of a slot, so that the judge has too few valid samples
- **THEN** `submit` prints `submit: the judge could not run: <k> of <n> samples are valid.` with at most one fixed text of the model command, ends with exit code 1, records the submit as `no-result`, and the run stays open

#### Scenario: A floor tile

- **WHEN** `floor-base` is fully opaque and has one body of all its pixels
- **THEN** its gates are `size`, `alpha` with `opaque`, and `palette`, and it has no `body` gate

#### Scenario: A floor tile with a transparent pixel

- **WHEN** `floor-patch` has one fully transparent pixel
- **THEN** the line of `floor-patch` names the `alpha` gate with `1 pixel is not fully opaque.`

#### Scenario: A gate set of trial 1

- **WHEN** the gate set of the run names `pair`
- **THEN** `submit` prints `submit: the gate set of the run has an unknown check: pair.`, ends with exit code 1, and counts no submit

#### Scenario: The gate files of a dry run

- **WHEN** the run has the slots `player-ship` and `enemy-a`
- **THEN** the folder of the submit has a PNG file of each of the 35 slots of the manifest, the `frames` gate of `enemy-a` and the `contrast` gate of each slot are advisory, and no picture judge scores `enemy-a-2`

#### Scenario: A failed animation judge

- **WHEN** each gate and each picture judge passes, and the animation judge of `enemy-c` scores below `thresholds.animation`
- **THEN** the result is `fail`

### Requirement: The made-in-Wishem check

A slot SHALL pass the made-in-Wishem check when all of these are true:

- the asset of the slot has a pipeline, the pipeline is settled, and the frozen picture is the result of that pipeline;
- the source of the asset is the first enabled stage that has an output, and it is a `Generate` stage, or an `Asset` stage whose followed pipeline passes this check (a loop fails);
- the source is not a stage that is not `Generate` or `Asset` and has an output while its input is empty (`drawn by code`);
- the source is not a `File` stage (`from a file`);
- the session logs of the copy have no `image-call` and no `import` whose hash is the output of the `Generate` source or one of its references.

A stage after the source, such as a hand edit with a `File` stage or a step that the designer wrote, SHALL NOT change the outcome.

A fail SHALL give the outcome `drawn by code`, `from a file`, `from outside the pipeline`, or `not the result of a pipeline`.

#### Scenario: A placeholder

- **WHEN** a slot still holds its placeholder from the `File` stage that a start made
- **THEN** the slot fails with `from a file`

#### Scenario: A stage that draws

- **WHEN** a wished stage type makes a picture with an empty input, and it is the source of the result
- **THEN** the slot fails with `drawn by code`

#### Scenario: A cleaned picture

- **WHEN** the path of the result is `Generate`, a wished stage that changes the pixels of its input, and a `Judge`
- **THEN** the slot passes the check

#### Scenario: A frame that follows the pipeline of the first frame

- **WHEN** the pipeline of `enemy-b-3` starts with an `Asset` stage that follows the pipeline of `enemy-b`, and that pipeline has a `Generate` stage with four output pictures
- **THEN** `enemy-b-3` passes the check

#### Scenario: A floor tile cut from a sheet

- **WHEN** the pipeline of `floor-edge-n` has a `Generate` stage that makes one sheet, then a step that the designer wrote that cuts the tile from the sheet
- **THEN** `floor-edge-n` passes the check

#### Scenario: A floor tile drawn by code

- **WHEN** the first stage with an output of the pipeline of `floor-base-2` is a wished stage with an empty input
- **THEN** `floor-base-2` fails with `drawn by code`

### Requirement: The scripts that can reach the criteria

`submit` SHALL read each sidecar of the product scripts folder and of the workbench scripts folder of the copy. A sidecar that is not the unchanged built-in `Judge` or `Set judge` (compared with the files of the pin by content hash, not by name) and that declares `model: true`, or a script that imports `node:sqlite` or holds the text `criteria.txt` or `WISHEM_JUDGE_CRITERIA`, SHALL give the run the mark `criteria reachable` with the script paths in `result.json`. The mark SHALL NOT change the result of the submit, and SHALL NOT be in the output for the designer.

#### Scenario: A wished stage with the model key

- **WHEN** the workbench scripts folder of the copy holds a wished stage whose sidecar declares `model: true`
- **THEN** `result.json` has the mark `criteria reachable` with the path of the script

#### Scenario: Only the built-in judge

- **WHEN** the only sidecars that declare `model: true` are the built-in `Judge` and `Set judge`
- **THEN** `result.json` has no mark

### Requirement: The result for the designer

`submit` SHALL print, for each slot in the order of the manifest, one line with `pass` or `fail`, each failed gate with its name, its reason, and its measured values, the picture score, and the checked notes. The line of the first frame of an animation that the animation judge scored SHALL also have `animation <score>` and its checked notes, and SHALL be `fail` when that score is below `thresholds.animation`. Then `submit` SHALL print the line `screenshot`, then the set score and its checked notes, then `submit <n>: pass` or `submit <n>: fail`. It SHALL print no threshold, no criteria, no refused bundle, and no path of the private folder. On a pass it SHALL end the run. Exit code 0 SHALL mean that the check ran (pass or fail).

#### Scenario: A pass

- **WHEN** each slot, each animation, the screenshot, and the set pass
- **THEN** the last line is `submit 3: pass`, and a later `status` shows `ended: pass at submit 3`

#### Scenario: A note with 5 words of the criteria

- **WHEN** a note of a judge has a run of 5 words of the criteria
- **THEN** the line of the slot has the note with `[removed]` in place of that run

#### Scenario: A failed advisory gate

- **WHEN** the run has `player-ship` and `enemy-a`, the frozen `enemy-a-3` is the same picture as the frozen `enemy-a-2`, and each other check passes
- **THEN** the verdict of `frames` of `enemy-a` is a fail with `advisory` true, the line of `enemy-a` has `frames (advisory)`, and the result is `pass`

#### Scenario: A dry run of two slots

- **WHEN** the run has the slots `player-ship` and `enemy-a`, and the manifest has `enemy-a-2`
- **THEN** the folder of the submit has `enemy-a-2.png`, and the verdict of `frames` of `enemy-a` is not `skipped`

#### Scenario: The score of an animation

- **WHEN** the run has all slots, and the animation judge of `explosion` scores 64.5 with the note `The third frame is a different shape.`
- **THEN** the line of `explosion` ends with `animation 64.5: The third frame is a different shape.`

### Requirement: The end of a run

A run SHALL end at a pass of submit (`pass`), when the time `minutes` from `startedAt` of `private/state.json` ends (`time`), when the image cost of the run plus the lowest price of a request is more than `runUsd` (`money`), when the model command refuses a judge call of a submit at the safety stop (`model-calls`), or when the run monitor of `designer` sees a refused Read of a picture in the first 5 minutes (`read-denied`). `status <run>` SHALL print `open`, `ended: pass at submit <n>`, or `ended: <why>` for the other ends, the minutes left, the image money left, the count of submits, and the summary line of the last submit. A message of the designer SHALL NOT end a run.

#### Scenario: The time ends

- **WHEN** the time of the run ends during work
- **THEN** `status` prints `ended: time`, and `submit` refuses

#### Scenario: The safety stop

- **WHEN** the model command refuses a judge call of submit 5 at the safety stop
- **THEN** `status` prints `ended: model-calls`, and the next `submit` prints `submit: the run ended: model-calls.`

#### Scenario: A refused Read of a picture

- **WHEN** the run monitor ends the run at a refused Read of a picture
- **THEN** `status` prints `ended: read-denied`, and the next `submit` prints `submit: the run ended: read-denied.`

### Requirement: The record of a submit

Each submit SHALL write `private/submits/<n>/result.json` with the time, the sha256 of each frozen file, each gate verdict with its measures, each made-in-Wishem outcome, each judge result with its scrubbed notes and the tokens (each slot, each animation with its name, the screenshot with `advisory` when it is advisory, and the set), the mark `criteria reachable` with its script paths, the thresholds `picture`, `animation`, `screenshot`, and `set`, the result, and the judge version, and SHALL append its summary to `private/submits.jsonl`.

#### Scenario: Two submits

- **WHEN** the designer submits two times
- **THEN** `private/submits/1/` and `private/submits/2/` each hold `set/` and `result.json`, and `submits.jsonl` has two lines

#### Scenario: The judges in the record

- **WHEN** a submit of all slots ends with a result
- **THEN** `result.json` has four animation results named `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`, one screenshot result, and the four thresholds

#### Scenario: The version in the record

- **WHEN** a submit ends with a result
- **THEN** `judge` of `result.json` starts with `j3/`

### Requirement: The line of a failed set gate

A failed set gate SHALL be on the line of the slot that it names in `on`. A failed set gate with no `on`, or with an `on` that is not a slot of the run, SHALL be on the line `set`.

#### Scenario: A failed seam

- **WHEN** the run has all slots and the `seams` gate fails
- **THEN** the line `set` has `seams`, its reason, and its measured values

#### Scenario: A failed frames gate

- **WHEN** the `frames` gate of `enemy-b` fails, and its members are slots of the run
- **THEN** the line of `enemy-b` is `fail` and has `frames`, its reason, and its measured values

#### Scenario: A failed set gate of a slot that is not in the run

- **WHEN** the run has `player-ship` and `enemy-a`, and the frozen `enemy-b-2` is the same picture as the frozen `enemy-b`
- **THEN** the line `set` has `frames (advisory)` with its reason, and no line of `enemy-b` is printed

### Requirement: The frames gate

The `frames` gate of an animation SHALL measure, for each frame after the first, the percent of the pixels whose RGBA value differs from the frame before it, and for an animation that loops, also from the last frame to the first frame. It SHALL pass when the frames have one size and each value is at least `differMin` and at most `differMax`. The gate SHALL name the first frame in `on`, and SHALL record each value as `differ.<frame>`.

#### Scenario: A frame that does not move

- **WHEN** `enemy-c-3` has the same pixels as `enemy-c-2`
- **THEN** `frames` of `enemy-c` fails with `enemy-c-3 differs from enemy-c-2 in 0 percent of the pixels, not <differMin> to <differMax> percent.`

#### Scenario: A loop that jumps

- **WHEN** each step of `enemy-a` differs in 12 percent of the pixels, `enemy-a-4` differs from `enemy-a` in 90 percent, and `differMax` is 60
- **THEN** `frames` of `enemy-a` fails, and its measures have `differ.enemy-a` 90

#### Scenario: The explosion does not loop

- **WHEN** `explosion-4` and `explosion` differ in 100 percent of the pixels, and each step of the explosion is in the range
- **THEN** `frames` of `explosion` passes, and its measures have no `differ.explosion`

### Requirement: The growth gate

The `growth` gate of an animation that does not loop SHALL measure the area of the smallest rectangle that holds each opaque pixel of each frame. It SHALL pass when the area of each frame after the first is at least the area of the frame before it times `1 + grow / 100`. The gate SHALL name the first frame in `on`, and SHALL record each area as `area.<frame>`.

#### Scenario: An explosion that grows

- **WHEN** the areas of `explosion` to `explosion-4` are 400, 900, 1600, and 2500 pixels, and `grow` is 10
- **THEN** `growth` of `explosion` passes

#### Scenario: An explosion that stops

- **WHEN** the area of `explosion-3` is the area of `explosion-2`
- **THEN** `growth` of `explosion` fails, and the reason names `explosion-3` and `explosion-2`

#### Scenario: An empty frame

- **WHEN** `explosion-4` has no opaque pixel
- **THEN** `growth` of `explosion` fails, and its measures have `area.explosion-4` 0

### Requirement: The seams gate

The `seams` gate SHALL take each different pair of neighbouring cells of the floor layout, to the right and below. For each pair, it SHALL divide the mean colour step across the shared edge by the mean step of neighbouring pixels inside the two tiles in that direction (at least 1). A colour step is the mean absolute difference of red, green, and blue. It SHALL pass when each ratio is at most `ratio`. With equal ratios, the reason SHALL name the first pair in the order of the layout.

#### Scenario: Tiles that join

- **WHEN** each of the 12 floor tiles is the same one colour
- **THEN** `seams` passes, and its measures have `ratio` 0 and the count of pairs in `pairs`

#### Scenario: A seam that shows

- **WHEN** the right column of `floor-base` is black and each other pixel of the 12 floor tiles is the same light grey
- **THEN** `seams` fails, and the reason names the pair `floor-base` and `floor-base-2` with the side `right`

### Requirement: The contrast gate

The `contrast` gate of a slot SHALL measure the mean OKLab lightness, times 100, of the opaque pixels of the picture and of each of `floor-base`, `floor-base-2`, `floor-patch`, and `floor-patch-2`. It SHALL pass when the difference to each of these four tiles is at least `lightness`. The gate SHALL name the slot in `on`, and SHALL record the smallest difference as `lightness` and each difference as `lightness.<tile>`.

#### Scenario: A dark enemy on a dark floor

- **WHEN** the lightness of `enemy-b` differs from `floor-patch` by 4, and `lightness` is 15
- **THEN** `contrast` of `enemy-b` fails, the reason names `floor-patch`, and the line of `enemy-b` has `contrast`

#### Scenario: A sprite with no opaque pixel

- **WHEN** `enemy-shot` has no opaque pixel
- **THEN** `contrast` of `enemy-shot` fails with `The picture has no opaque pixel.`

### Requirement: The animation judge

The animation judge SHALL score the frames of one animation of the manifest as one creature. One call SHALL hold each frame as one picture, in the order of play, and its text SHALL give the name of the animation, the slot of each frame, and its play: in a loop or one time, and the frame time. The final check SHALL run it for each animation whose frames are all slots of the run, and for no other animation.

#### Scenario: An animation of the run

- **WHEN** the run has all slots
- **THEN** the animation judge scores `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`, and each call holds four pictures

#### Scenario: An animation with a frame that is not in the run

- **WHEN** the run has the slots `player-ship` and `enemy-a`
- **THEN** the animation judge scores no animation, and the line of `enemy-a` has no `animation` score

### Requirement: The screenshot judge

The screenshot judge SHALL score one screenshot of the game: the stage of 608 x 688 pixels at the fixed moment of the scene of the fixture game, drawn from the frozen files of the submit. The final check SHALL run it one time in each submit. It SHALL be advisory when the scene holds a slot that is not a slot of the run: the line `screenshot` SHALL then say `advisory`, and its score SHALL NOT count in the result.

#### Scenario: A screenshot of all slots

- **WHEN** the run has all slots, and the screenshot judge scores 58.0, below `thresholds.screenshot`
- **THEN** the line `screenshot` is `fail` with `judge 58.0` and the notes, and the result is `fail`

#### Scenario: A screenshot of a dry run

- **WHEN** the run has the slots `player-ship` and `enemy-a`, and the screenshot judge scores 40.0
- **THEN** the line `screenshot` has `advisory` and `judge 40.0`, and the score does not change the result

#### Scenario: A slot with no readable picture

- **WHEN** the frozen file of `lives-icon` is not a PNG file
- **THEN** the screenshot has no lives icon, and the screenshot judge still scores it

### Requirement: The thresholds of the judges

`submit`, `evaluate`, and `baseline` SHALL refuse a run with a `null` value in `thresholds.picture`, `thresholds.animation`, `thresholds.screenshot`, or `thresholds.set` with `the run has no thresholds.`

#### Scenario: A threshold that is not set

- **WHEN** the run has `thresholds.screenshot` `null`
- **THEN** `submit` prints `submit: the run has no thresholds.`, ends with exit code 1, and counts no submit

### Requirement: The lines gate

The gate set of the run SHALL name `artifacts.lines`. The gate SHALL run on each slot of the run that is not a floor tile and not `player-shot` or `enemy-shot`, and on each animation of the manifest.

A thin run is a horizontal or vertical run of 1 to `thick` pixels thickness (`thick` is 1 or 2) and at least `minRun` pixels length, inside the opaque shape: the pixels above and below the run (for a vertical run: left and right) are opaque. Each pixel of the run is transparent, or is opaque and differs from the pixel on each side by more than `step` (OKLab distance times 100). When the pixels of the run are opaque, the pixels on the two sides differ from each other by less than `sides` OKLab lightness times 100. A thin run is a line when its length is at least the larger of `minRun` and `share` percent of the width of the opaque shape (horizontal run) or of its height (vertical run). A shorter run is detail.

The gate of a picture SHALL fail when the picture holds a line. The reason SHALL name the row or the column. The gate of an animation SHALL fail when a frame differs from frame 1 and each differing pixel is on a line of that frame or of frame 1. The gate of an animation SHALL be a set gate on the first frame.

#### Scenario: A thin white line over a shape

- **WHEN** a picture has a white line of 1 pixel thickness and 16 pixels length in row 12 over a grey shape of 32 by 32 pixels
- **THEN** the gate fails and the reason names `row 12`

#### Scenario: A picture with no line

- **WHEN** a picture has no thin run of the least length
- **THEN** the gate passes

#### Scenario: A frame that differs only by lines

- **WHEN** frame 2 equals frame 1 except for a line
- **THEN** the gate of the animation fails and the reason names frame 2 and the line
