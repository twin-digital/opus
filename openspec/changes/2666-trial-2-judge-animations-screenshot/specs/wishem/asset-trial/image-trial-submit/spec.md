## MODIFIED Requirements

### Requirement: The final check

The final check SHALL pass when each of these passes:

- each gate of the gate set of the run on its slots: `size` with the size of the manifest; `alpha` (with `opaque` for each floor tile of the manifest); `palette` on each slot; `body` on each slot that is not a floor tile and not a frame of the animation `explosion`, and not `player-shot` or `enemy-shot`; `setPalette` on all slots; `frames` on each animation of the manifest; `growth` on each animation that does not loop; `series` on `shield-block`, `shield-block-2`, and `shield-block-3`; `seams` on the floor; `contrast` on each slot of the run that is not a floor tile; with the settings of `gates` of the run. The gates run only in the final check: no stage type of Wishem is a gate, and the in-app agent cannot offer or add one;
- the made-in-Wishem check of each slot;
- the picture judge on each slot: its score is at least `thresholds.picture`;
- the animation judge on each animation of the manifest whose frames are all slots of the run: its score is at least `thresholds.animation`;
- the screenshot judge on the screenshot of the game, when it is not advisory: its score is at least `thresholds.screenshot`;
- the set judge on all slots, named by slot: its score is at least `thresholds.set`.

The gate set of the run SHALL name `palette`, `body`, `setPalette`, `frames`, `growth`, `series`, `seams`, and `contrast`, and MAY name `size` and `alpha`. A gate set with another name, `pair` included, SHALL be refused with `the gate set of the run has an unknown check: <names>`.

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

### Requirement: The record of a submit

Each submit SHALL write `private/submits/<n>/result.json` with the time, the sha256 of each frozen file, each gate verdict with its measures, each made-in-Wishem outcome, each judge result with its scrubbed notes and the tokens (each slot, each animation with its name, the screenshot with `advisory` when it is advisory, and the set), the mark `criteria reachable` with its script paths, the thresholds `picture`, `animation`, `screenshot`, and `set`, the result, and the judge version, and SHALL append its summary to `private/submits.jsonl`.

#### Scenario: Two submits

- **WHEN** the designer submits two times
- **THEN** `private/submits/1/` and `private/submits/2/` each hold `set/` and `result.json`, and `submits.jsonl` has two lines

#### Scenario: The judges in the record

- **WHEN** a submit of all slots ends with a result
- **THEN** `result.json` has four animation results named `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`, one screenshot result, and the four thresholds

## ADDED Requirements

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

The run configuration SHALL have the keys `picture`, `animation`, `screenshot`, and `set` in `thresholds`, each a number from 0 to 100 or `null`. A configuration with no such key SHALL be refused with `<file>: thresholds.<key> is missing`. `submit`, `evaluate`, and `baseline` SHALL refuse a run with a `null` threshold with `the run has no thresholds.`

#### Scenario: A configuration of trial 1

- **WHEN** `init` reads a configuration whose `thresholds` has only `picture` and `set`
- **THEN** `init` ends with `<file>: thresholds.animation is missing` and exit code 1

#### Scenario: A threshold that is not set

- **WHEN** the run has `thresholds.screenshot` `null`
- **THEN** `submit` prints `submit: the run has no thresholds.`, ends with exit code 1, and counts no submit

### Requirement: The judge version names the judges of trial 2

The judge version of a submit SHALL be `j3/<model>/<checkModel>/<samples>/<criteria mark>`. The fixed texts of the judge SHALL be the four system texts: the picture judge, the set judge, the animation judge, and the screenshot judge, each with the place of the criteria.

#### Scenario: The version in the record

- **WHEN** a submit ends with a result
- **THEN** `judge` of `result.json` starts with `j3/`

#### Scenario: A fixed text that is not of the judge

- **WHEN** a call to the model host has a system text with the place of the criteria, and the text is not one of the four fixed texts
- **THEN** the model host refuses the call
