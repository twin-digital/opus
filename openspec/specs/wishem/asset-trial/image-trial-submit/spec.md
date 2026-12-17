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

- each gate of the gate set of the run on its slots: `size` with the size of the manifest; `alpha` (with `opaque` for `background`); `palette` and `body` on the slots that the gate set names; `setPalette` on all slots; `pair` on `enemy-a` and `enemy-a-2`; `series` on `shield-block`, `shield-block-2`, and `shield-block-3`, with the settings of `gates` of the run. The gates run only in the final check: no stage type of Wishem is a gate, and the in-app agent cannot offer or add one;
- the made-in-Wishem check of each slot;
- the picture judge on each slot: its score is at least `thresholds.picture`;
- the set judge on all slots, named by slot: its score is at least `thresholds.set`.

`submit` SHALL also freeze the PNG file of each slot of the pair and of the series that the manifest has and the run has not, and `pair` and `series` SHALL run on these files and on the files of the run. These files SHALL have no judge call and no other gate. A pair or series slot with no readable PNG file SHALL give the verdict `skipped`.

The judge SHALL be `loadJudge()` of `image-pipeline/node`, with the settings `judge` of the run, through `createModelHost` with the model command of the run, the criteria of `private/criteria.txt`, and the fixed texts of the judge. Each judge call SHALL count as a model call of the run. No output, error, or record of `submit` SHALL hold the criteria. The picture judge SHALL see one slot in each call.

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

### Requirement: The made-in-Wishem check

A slot SHALL pass the made-in-Wishem check when all of these are true:

- the asset of the slot has a pipeline, the pipeline is settled, and the frozen picture is the result of that pipeline;
- the result comes, through the enabled stages of the pipeline in their order, from an output of a `Generate` stage, or of an `Asset` stage whose followed pipeline passes this check (a loop fails);
- no enabled stage that is not `Generate` or `Asset` has an output while its input is empty (`drawn by code`);
- no `File` stage is the source of the result (`from a file`);
- the session logs of the copy have no `image-call` and no `import` whose hash is the frozen picture or a picture in the path of the result.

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

### Requirement: The scripts that can reach the criteria

`submit` SHALL read each sidecar of the product scripts folder and of the workbench scripts folder of the copy. A sidecar that is not the unchanged built-in `Judge` or `Set judge` (compared with the files of the pin by content hash, not by name) and that declares `model: true`, or a script that imports `node:sqlite` or holds the text `criteria.txt` or `WISHEM_JUDGE_CRITERIA`, SHALL give the run the mark `criteria reachable` with the script paths in `result.json`. The mark SHALL NOT change the result of the submit, and SHALL NOT be in the output for the designer.

#### Scenario: A wished stage with the model key

- **WHEN** the workbench scripts folder of the copy holds a wished stage whose sidecar declares `model: true`
- **THEN** `result.json` has the mark `criteria reachable` with the path of the script

#### Scenario: Only the built-in judge

- **WHEN** the only sidecars that declare `model: true` are the built-in `Judge` and `Set judge`
- **THEN** `result.json` has no mark

### Requirement: The result for the designer

`submit` SHALL print, for each slot in the order of the manifest, one line with `pass` or `fail`, each failed gate with its name, its reason, and its measured values, the picture score, and the checked notes; then the set score and its checked notes; then `submit <n>: pass` or `submit <n>: fail`. It SHALL print no threshold, no criteria, no refused bundle, and no path of the private folder. On a pass it SHALL end the run. Exit code 0 SHALL mean that the check ran (pass or fail).

#### Scenario: A pass

- **WHEN** each slot and the set pass
- **THEN** the last line is `submit 3: pass`, and a later `status` shows `ended: pass at submit 3`

#### Scenario: Held notes

- **WHEN** the check of the notes of `enemy-b` gives no usable answer three times
- **THEN** the line of `enemy-b` has the score and `The notes were held back.`, and the record holds the refused bundles

#### Scenario: A note with a leak

- **WHEN** the leak check finds a part of a note of `enemy-b` that repeats the criteria
- **THEN** the line of `enemy-b` has the score and the note with only that part changed, and the record holds the raw bundle

#### Scenario: A dry run of two slots

- **WHEN** the run has the slots `player-ship` and `enemy-a`, and the manifest has `enemy-a-2`
- **THEN** the folder of the submit has `enemy-a-2.png`, and the verdict of `pair` is not `skipped`

### Requirement: The end of a run

A run SHALL end at a pass of submit (`pass`), when the time `minutes` from `startedAt` of `private/state.json` ends (`time`), when the image cost of the run plus the lowest price of a request is more than `runUsd` (`money`), or when the model command refuses a judge call of a submit at the safety stop (`model-calls`). `status <run>` SHALL print `open`, `ended: pass at submit <n>`, or `ended: <why>` for the other ends, the minutes left, the image money left, the count of submits, and the summary line of the last submit. A message of the designer SHALL NOT end a run.

#### Scenario: The time ends

- **WHEN** the time of the run ends during work
- **THEN** `status` prints `ended: time`, and `submit` refuses

#### Scenario: The safety stop

- **WHEN** the model command refuses a judge call of submit 5 at the safety stop
- **THEN** `status` prints `ended: model-calls`, and the next `submit` prints `submit: the run ended: model-calls.`

### Requirement: The record of a submit

Each submit SHALL write `private/submits/<n>/result.json` with the time, the sha256 of each frozen file, each gate verdict with its measures, each made-in-Wishem outcome, each judge result with the raw refused bundles and the tokens, the mark `criteria reachable` with its script paths, the thresholds, the result, and the judge version, and SHALL append its summary to `private/submits.jsonl`.

#### Scenario: Two submits

- **WHEN** the designer submits two times
- **THEN** `private/submits/1/` and `private/submits/2/` each hold `set/` and `result.json`, and `submits.jsonl` has two lines
