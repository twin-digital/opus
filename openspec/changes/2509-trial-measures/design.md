# Design

## Context

See proposal.md, "Why". After #2508, the run folder holds `private/run.json`, `private/gateway.jsonl` (each image call with the slot and the cost), `private/model.jsonl` (each model call with the phase and the tokens, and each refusal of the model host), `private/submits/<n>/` (the frozen set and `result.json`), and `private/state.json`. `finalCheck` of `image-trial` runs the final check. The copy holds the session logs (`.wishem/sessions/*.jsonl`, kinds of `wishem/workbench/session-actions`), the wish times (`.wishem/wish-times/<wish>.json` of the workbench model folder, with `outputTokens` and `apiMs`), the wish log of the driver (`.wishem/driver/wishes.jsonl`), and the model folders with the pipelines (`readPipelines`). The art judge has a contact sheet (`art-judge/src/sheet.ts`) and the trial run report template (`trial-game/README.md`, "The run report").

## Goals / Non-Goals

Goals: measures with named sources; an evaluation and a report for the owner; a compare tool that refuses to compare scores of different judges; a calibration that proposes and does not decide.

Non-goals: the list of the gaps of Wishem (the designer log and the reviewer give it; the report links the designer log when it is in the run folder); a chart.

## Decisions

### D1: The sources of the measures

| Measure                                     | Source                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Wish tokens and API time                    | `workbench/model/.wishem/wish-times/*.json` of the copy (the model folder of the workbench)               |
| Image cost of a result                      | the note `price` of each picture of each `Generate` stage (pipelines of the copy)                         |
| Image cost of a slot and of the run         | `private/gateway.jsonl`, service `image`, `cost`                                                          |
| Requests of the image service for each slot | `gateway.jsonl`, the lines that start a job                                                               |
| Judge runs and set judge runs               | the field `run` of each `Judge` and `Set judge` stage of the pipelines                                    |
| Submits                                     | `private/submits.jsonl`                                                                                   |
| Wishes, words                               | `wish` lines of the session logs; the words of `wishes.jsonl`                                             |
| Clicks, keys                                | `.wishem/driver/commands.jsonl`                                                                           |
| Selects, person runs                        | `select`, `generation`, and `regeneration` lines of the session logs; `run` of the stages that cost money |
| Stage runs that cost no money, check runs   | the field `run` of each such stage                                                                        |
| Judge tokens                                | `model.jsonl`, `tokens` of each line                                                                      |
| Refused bundles                             | the note `refused` of the judged pictures, and `result.json` of each submit                               |
| Pictures outside the pipeline               | `image-call` and `import` lines of the session logs                                                       |
| Criteria refusals                           | `model.jsonl`, the lines with `refused` `criteria-refused`                                                |
| Scripts that can reach the criteria         | the mark `criteria reachable` of `result.json` of each submit and of `evaluation.json`                    |

The field `run` of a stage counts its runs (the stage contract adds 1 for each run). A missing file gives `not recorded (<path>)`.

### D2: The evaluation

`evaluate` picks the passing submit, else the last one, else a submit 0 that freezes the current slot files (with the quiet state, as `submit`). It calls `finalCheck` with new judge calls through `createModelHost` and the model command of the run, with the operator token (`private/operator-token`, spec "The operator token of the model command"), so that the time limit of the run does not stop it. A call with the operator token does not count against the safety stop (`modelCalls`), so `evaluate` runs after a `model-calls` end. The criteria are the marker of the secret store of the run; the gateway puts in the criteria (#2506 D8). The encoder is `writePng` of `art-judge`. `evaluate` also runs `scanScripts` of #2508 on the copy and puts the mark `criteria reachable` with the script paths in `evaluation.json` and the report. The designer has no command that reads the operator token, and the secret store of the workbench does not hold it. `calibrate` uses the operator token too.

### D3: The report

`report.md` uses the fields of the run report template of `trial-game` (trial, tag, commit, sha256 of the pin) and adds: the end of the run, a table of the slots (submit result, evaluation result, made-in-Wishem outcome, picture scores at submit and at evaluation), the set scores, the measures with their sources, and the outcome. It holds no criteria and no brief text. The sheets draw each slot at its place size on the `background` slot, in a grid in the order of the manifest, with no scale (`sheet.png`) and with a scale of 2 (`sheet-2x.png`).

### D4: The compare

The compare reads `run.json` and `measures.json` of each run. Two runs have the same judge when `criteriaMark`, `judge.model`, `judge.checkModel`, `judge.samples`, and the judge version of their submits are equal. The compare uses `criteriaMark` of `run.json` (made by `init` from the criteria file): the `judge` note of a trial run carries the mark of the marker `{{criteria}}`, not of the criteria.

### D5: The calibration (the rule is a decision for the owner, Q10)

The calibration needs a run folder of its own (made by `init` with a calibration configuration and the same criteria), its gateway for the images, and its model command, so that its tokens are recorded apart from each trial run. The calibration pictures stay outside each trial copy.

### D6: The command log of the driver

The driver appends the line in the command process, after the command ends, with the exit code. A write that fails prints one warning line on stderr and does not change the exit code.

## Interfaces

Owner: `@thrashplay/wishem-image-trial`.

```ts
export interface Measure {
  name: string
  value: number | string | Readonly<Record<string, number>>
  source: string
}
export const measureRun: (run: string) => Promise<readonly Measure[]>
export const evaluateRun: (
  run: string,
  options?: SubmitOptions,
) => Promise<{ outcome: 'pass' | 'fail' | 'pass from luck' | 'no submit'; report: string; summary: string }>
export const compareRuns: (runs: readonly string[]) => Promise<string>
export const calibrate: (
  run: string,
  pictures: string,
) => Promise<{
  picture: number
  set: number | null
  labels: Readonly<Record<'good' | 'middle' | 'bad', { mean: number; low: number; high: number; set?: number }>>
}>
```

Owner: `@thrashplay/wishem-designer-driver`: `appendCommand(project, line)`.

## Data Model

```mermaid
erDiagram
  Run ||--o{ GatewayCall : Records
  Run ||--o{ ModelCall : Records
  Run ||--o{ Submit : Has
  Evaluation |o--|| Submit : "Checks again"
  Evaluation { string run PK; string outcome }
```

`Evaluation` is new.

## Examples

```
$ wishem-image-trial measures /home/ana/trials/r1
image cost of the run  9.41  private/gateway.jsonl
clicks                 not recorded (.wishem/driver/commands.jsonl)
...
$ wishem-image-trial evaluate /home/ana/trials/r1
evaluate: pass from luck (submit 4; enemy-c 68.2 at evaluation)
$ wishem-image-trial compare /home/ana/trials/r1 /home/ana/trials/r2
...
scores are not compared: the judge version or the criteria differ
$ wishem-image-trial calibrate /home/ana/trials/cal --pictures /home/ana/trial-kit/calibration
good    mean 85.1  low 80.0  high 90.3  set 85.0
middle  mean 62.4  low 55.0  high 70.0  set 60.0
bad     mean 21.7  low 10.2  high 35.5
picture threshold 75.0, set threshold 72.5: the owner approves the thresholds
```

## Failure Modes

| Failure                                      | Behavior                                                                                                 | Recovery                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| A broken line in a log                       | The measure skips the line and names the count of skipped lines in its source.                           | None needed.                                     |
| The model command refuses an evaluation call | `evaluate` ends with exit code 1 and writes no report.                                                   | Fix the cause (the login, the token), run again. |
| `evaluate` runs two times                    | Each run writes a new `evaluation.json` and `report.md`; the earlier ones move to `evaluation-<n>.json`. | None.                                            |

`evaluate` and `calibrate` make model calls; the operator starts each one. `measures` and `compare` read only.

## Package Impact

| Package                              | Published | Bump  | Why                                             |
| ------------------------------------ | --------- | ----- | ----------------------------------------------- |
| `@thrashplay/wishem-image-trial`     | private   | minor | `measures`, `evaluate`, `compare`, `calibrate`. |
| `@thrashplay/wishem-designer-driver` | private   | minor | The command log.                                |

## Rules of the tests

- The measures and the compare tests use a recorded run folder and a recorded copy that the test writes (fixtures in code), not a live run.
- The evaluation and the calibration tests use the model command of the run with `wishem-fake-claude` as `WISHEM_IMAGE_TRIAL_CLAUDE`, with fake criteria.
- The driver test checks the line with a fake page host, as the tests of `wish` do.
- Each time limit is at least 3 times the measured time. Each wait (listen line, quiet state, lock) has its own limit below the test timeout.
- The test kills each process that it started in `afterEach`, on a pass and on a failure.
- The process tests run 5 times (3 plain, 2 under load).

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-trial test` and `pnpm --filter @thrashplay/wishem-designer-driver test` pass.
2. On the run folder of the test guide of #2508 (after `submit 2: pass`): `measures <run>`. Result: the image cost of `player-ship` equals the sum of its gateway lines, and the submits are 2.
3. With `WISHEM_IMAGE_TRIAL_CLAUDE` set to the path of `wishem-fake-claude.js`: `evaluate <run>`. Result: `evaluate: pass (submit 2)`, and `report.md` and `sheet.png` exist; `report.md` holds no fake criteria.
4. Copy the run folder, change its `criteriaMark`, and `compare` the two. Result: the line `scores are not compared: ...`.
5. With `WISHEM_IMAGE_TRIAL_CLAUDE` as in step 3: `calibrate <run> --pictures <folder>` with the folders `good` (`enemy-a`, `enemy-b`), `middle` (`enemy-a`, `enemy-b`), and `bad` (`enemy-a`) of fake pictures, a run of the slots `enemy-a` and `enemy-b`, and a new queue file (`WISHEM_FAKE_CLAUDE_QUEUE`, each run takes its lines) with the scores 80, 90, 85, 55, 70, 60, 10. Result: the last line is `picture threshold 75.0, set threshold 72.5: the owner approves the thresholds`.

Steps 2 to 5 are automated in `measures.test.ts`, `evaluate.test.ts`, `compare.test.ts`, and `calibrate.test.ts`.

## Risks / Trade-offs

- [The designer effort counts actions, not attention] → The report states the definition; the owner judges at the review.
- [The operator token lets a model call pass after the time limit and the safety stop] → Only `evaluate` and `calibrate` read it from the private folder; the record shows the phase.

## Migration Plan

None.
