# Design

## Context

See proposal.md, "Why". After #2504, #2505, and #2506: `loadChecks()` and `loadJudge()` of `@thrashplay/wishem-image-pipeline/node` give the checks and the judge; the package `@thrashplay/wishem-image-trial` has `init`, `readRun`, the gateway, `readGatewayRecord`, the model command, and `readModelRecord`; `createModelHost` of `construct-manager` runs a model call; the run folder has `private/run.json` and `private/secrets.json`. `waitQuiet` of `change-check/src/trial-commands.ts` waits for a quiet copy through `wishem-driver state`. `readPipelines(state)` of `image-pipeline` gives the pipeline of each image asset from the parts of the model; `readModelFolder` of `host-nodejs` reads a model folder. The session logs of the copy are in `.wishem/sessions/*.jsonl` (`wishem/workbench/session-actions`).

## Goals / Non-Goals

Goals: one formal end of a run; the final check with the same code as the stages; a result for the designer with no private text.

Non-goals: the measures, the evaluation, and the report (#2509); a submit button in the workbench (the designer runs a command, like `wishem-change-trial done`).

## Decisions

### D1: The gate set of the run

`gates` of `run.json` holds, for each check, its settings and its slots. The default configuration of #2510 is:

| Check        | Slots                                                             | Settings                       |
| ------------ | ----------------------------------------------------------------- | ------------------------------ |
| `size`       | all                                                               | the size of the manifest       |
| `alpha`      | all; `opaque` for `background`                                    |                                |
| `palette`    | all                                                               | `colours` 24                   |
| `margin`     | all except `background`                                           | `margin` 1, `min` 25, `max` 90 |
| `body`       | all except `player-shot`, `enemy-shot`, `explosion`, `background` | `share` 80                     |
| `setPalette` | all                                                               | `colours` 24                   |
| `pair`       | `enemy-a`, `enemy-a-2`                                            | `differ` 8                     |
| `series`     | `shield-block`, `shield-block-2`, `shield-block-3`                | 65, 85, 30, 50                 |

A run with `slots` of fewer slots (the dry run) runs each check only on the slots of the run; a set check with a missing slot is skipped and reported as `skipped`.

### D2: The made-in-Wishem check

`madeInWishem(state, sessions, slot)` reads the parts `product`, `workbench`, `tasks`, and `files` of the copy (`readModelFolder` of both model folders) and builds the `PipelineState` that `readPipelines` needs, with the stage types of `stageTypesOf` (built-in folder and the scripts folder of the copy). The path of the result: walk the enabled stages from the last one back; the source is the first stage, going back, whose output is not made from its input:

- `Generate` with pictures: source ok.
- `Asset`: the check runs on the followed pipeline (a set of visited assets stops a loop).
- `File`: `from a file`.
- any other stage with an empty `input` and a non-empty `output`: `drawn by code`.
- no stage gives a picture: `not the result of a pipeline` (the result is the blank picture).

The hashes of the path are the outputs of each stage of the path and the references of each `Generate` stage of it. A hash of an `image-call` line or of an `import` line of a session log in that set gives `from outside the pipeline`.

`scanScripts(copy)` reads each sidecar (`*.script.json`) of the product scripts folder and of the workbench scripts folder of the copy. A sidecar that is not the unchanged built-in `Judge` or `Set judge` (compared with the files of the pin by content hash, not by name) and that declares `model: true` (it can ask the model host, which fills the criteria in a fixed text), or a script that imports `node:sqlite` (#1697, #1698) or names `criteria.txt` or `WISHEM_JUDGE_CRITERIA`, gives the run the mark `criteria reachable` with the script paths. The mark does not change the result of a submit. It goes into `result.json` and the report of #2509; the owner decides if the run is valid.

### D3: The judge of a submit

the `ask` of `createModelHost({ command: [<path of wishem-image-trial-model>], criteria: readCriteriaFile(<run>/private/criteria.txt), fixedTexts: judgeFixedTexts(), log: <run>/private/model.jsonl, env: { WISHEM_IMAGE_TRIAL_RUN: <run> } })`, so each judge call of a submit passes the limits of the model command of the run and counts as the phase `run` (#2506 D9). The criteria mark is `criteriaMark` of the host. `submit` gives the criteria only to the host; no output, error, or record of `submit` holds them. The encoder is `writePng` of `art-judge`. The picture judge runs on each slot in the order of the manifest, then the set judge on all slots named by slot. The results hold `rawRefused`; only `result.json` keeps them.

### D4: The run state

`private/state.json`: `{ startedAt, ended?: { why: 'pass' | 'time' | 'money' | 'model-calls'; at; submit? }, submits: n }`. `start` of #2506 writes `startedAt`. `submit` and `status` compute the time end from `startedAt` and `minutes`, and the money end from `readGatewayRecord` and `limits`. The money end comes when the image cost plus `lowestPrice()` of `price.ts` (the lowest positive `generatePrice` over the endpoints of the gateway and the square sizes 4 to 512) is more than `runUsd`; the first command that sees an end writes it. A refusal of the safety stop (`modelCalls`) by the model command at a submit (a `ModelRefusedError` with `The safety stop of the model calls is <n>.`) ends the run with `model-calls`. A lock file `private/submit.lock` makes two submits run one at a time (the second one waits at most 60 s, then ends with `submit: a submit runs.` and exit code 1). The lock wait takes the clock of the test (a hold point), not 60 real seconds.

### D5: The text for the designer

The output uses the names of the slots and of the checks, the scores with one decimal, and the checked notes. A line of a slot: `enemy-b  fail  alpha: 1 pixel is not fully transparent or fully opaque.  judge 61.0: The edges look soft. | The outline breaks.` (`judge` is the word of the brief). A failed judge score gives `fail` with no number of the threshold.

## Interfaces

Owner: `@thrashplay/wishem-image-trial`.

```ts
export type Made = 'ok' | 'drawn by code' | 'from a file' | 'from outside the pipeline' | 'not the result of a pipeline'
export interface SlotResult {
  slot: string
  sha256: string
  gates: readonly { check: string; verdict: Verdict }[]
  made: Made
  judge?: JudgeResult
  pass: boolean
}
export interface SubmitResult {
  n: number
  at: string
  slots: readonly SlotResult[]
  set?: JudgeResult
  criteriaReachable: readonly string[]
  setGates: readonly { check: string; verdict: Verdict | 'skipped' }[]
  thresholds: { picture: number; set: number }
  result: 'pass' | 'fail' | 'no-result'
  judge: string
}
export const finalCheck: (o: {
  run: RunFacts
  folder: string
  files: ReadonlyMap<string, Uint8Array>
  call: ModelCall
  criteriaMark: string
}) => Promise<Omit<SubmitResult, 'n' | 'at'>>
export const madeInWishem: (
  copy: string,
  slots: readonly string[],
  frozen?: ReadonlyMap<string, Uint8Array>,
) => Promise<ReadonlyMap<string, Made>>
export const scanScripts: (copy: string) => Promise<readonly string[]>
export const submit: (run: string, o?: { driver?: string; quietMs?: number }) => Promise<SubmitResult>
export const runStatus: (
  run: string,
) => Promise<{ ended?: { why: string }; minutesLeft: number; usdLeft: number; submits: number; last?: string }>
// change-check: export { waitQuiet, type Quiet } from './trial-commands.js'
```

`finalCheck` is also the evaluation of #2509.

## Data Model

```mermaid
erDiagram
  Run ||--o{ GatewayCall : Records
  Run ||--o{ ModelCall : Records
  Run ||--o{ Submit : Has
  Submit { number n PK; string result; string judge }
```

`Submit` is new.

## Sequence

```mermaid
sequenceDiagram
  participant D as Designer agent
  participant S as submit
  participant W as Workbench (through the driver)
  participant M as Model command of the run
  D->>S: wishem-image-trial submit <run>
  S->>W: wishem-driver state (quiet)
  S->>S: freeze, gates, made in Wishem
  S->>M: judge calls and leak checks (createModelHost)
  alt exit code 3 or no answer
    S-->>D: submit: the judge could not run (exit 1); the safety stop ends the run
  else
    S->>S: record, end the run on a pass
    S-->>D: slot lines and submit <n>: pass|fail
  end
```

## Examples

```
$ wishem-image-trial submit /home/ana/trials/r1
player-ship   pass  judge 78.3: The shape is bright and clear.
enemy-a       fail  pair: The pictures differ in 4.88% of the pixels, less than 8%.  judge 70.1: The shape reads well.
...
set           judge 66.0: enemy-b does not match the others.
submit 2: fail
$ wishem-image-trial submit /home/ana/trials/r1
submit: the run ended: time.
```

## Failure Modes

| Failure                 | Behavior                                                          | Recovery                                       |
| ----------------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| No quiet state          | exit 2, no submit counted                                         | Wait, submit again.                            |
| No Claude command       | `submit: the judge could not run: ...`, `no-result` recorded      | The operator installs Claude Code and logs in. |
| Two submits at one time | The lock (D4).                                                    | Wait.                                          |
| A broken PNG of a slot  | The gates fail for the slot with `The picture is not a PNG file.` | The designer repairs the slot.                 |

A submit is not idempotent: it pays for judge calls and counts as a round. Each run of the command is one submit.

## Package Impact

| Package                           | Published | Bump  | Why                               |
| --------------------------------- | --------- | ----- | --------------------------------- |
| `@thrashplay/wishem-image-trial`  | private   | minor | `submit`, `status`, `finalCheck`. |
| `@thrashplay/wishem-change-check` | private   | minor | Export `waitQuiet` and `Quiet`.   |
| `@thrashplay/wishem-docs-check`   | private   | patch | The dependency on `change-check`. |

## Rules of the tests

- The tests use a copy of the fixture, the fake image service behind a gateway of the test, the model command of the run with `wishem-fake-claude` as `WISHEM_IMAGE_TRIAL_CLAUDE`, fake criteria, and fake pictures written by the test; the quiet state through a fake driver command (as the tests of `change-check` do).
- The made-in-Wishem tests build pipeline states in code for each outcome, and one real state from a hub in the test process.
- No test calls a real service.
- Each time limit is at least 3 times the measured time. Each wait (listen line, quiet state, lock) has its own limit below the test timeout.
- The test kills each process that it started in `afterEach`, on a pass and on a failure.
- The process tests run 5 times (3 plain, 2 under load).

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-trial test` passes.
2. With a run of 2 slots (`player-ship`, `enemy-a`), thresholds 40 and 40, the gateway on the fake, and a copy whose two slots hold their placeholders: `start <run>`, then `submit <run>`. Result: each slot fails with `from a file`, and the last line is `submit 1: fail`.
3. Give each of the two slots the pipeline `Generate` (through the gateway; the fake gives its known PNG) and then a project stage type of the test that changes the pixels of its input into a picture that passes each gate. Put the answers of score 90 in the queue of `wishem-fake-claude`, and `submit`. Result: the last line is `submit 2: pass`.
4. `status <run>`. Result: `ended: pass at submit 2`. `submit` again: `submit: the run ended: pass.`

Steps 2 to 4 are automated in `submit.test.ts`.

## Risks / Trade-offs

- [The designer can read the private folder with a shell] → The procedure of #2510 (Q8).
- [The made-in-Wishem check reads the state of the model folder, not the record of the hub] → A settled pipeline writes its state to the folder; the quiet state comes first.

## Migration Plan

None.
