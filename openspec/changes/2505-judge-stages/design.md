# Design

## Context

See proposal.md, "Why". A stage task has `fetch`, `secrets`, `signal`, `bytes`, and `png` (`StageContext` of `@thrashplay/wishem-scripts`). `Generate` is the model of a paid stage: its secret makes it cost money, `stages/generate-requests.ts` turns a picture into base64 (`pictureOf`) and sends requests, and `TIME_LIMIT` is 900 s. The secret guard of the task process refuses a result, an error, or progress text that holds a secret value (`wishem/update/task-secrets`). A secret value has 8 to 4096 characters and no line break (`wishem/host-nodejs/secret-store`). #2504 adds the check stage types and the pattern of a helper file that `./node` loads (`loadChecks`).

## Goals / Non-Goals

Goals: a judge in the app for a picture and for a set; one judge code for the app and for the submit step (#2508); a leak check that does not rewrite.

Non-goals: a view of the judge (the notes are in `readPipeline` and in the panel of the pictures); a limit of judge calls (the gateway of #2506 has the safety stop); a judge of a different service than the Messages API.

## Decisions

### D1: The model call (decision for the owner, Q1)

The judge calls the Messages API with raw HTTP through `context.fetch`, with the key of the secret `anthropic`. A task script cannot import the SDK or start `claude -p`: it has only `fetch`. This follows `Generate`: the secret makes the stage cost money, the guard keeps the key out of each record, and a test points `service` at the fake.

Alternative: a new host service of the task context that runs `claude -p` with the login of the owner. It needs a new platform primitive and a file for each image. Not chosen; the owner decides (Q1). The plan marks this as the recommendation.

Body of a judge call: `model`, `max_tokens` 2000, `system` (`judgeSystemText(criteria)` or `setJudgeSystemText(criteria)`: the fixed judge text, then `Criteria:` and the criteria), and one `user` message with the image blocks (`{"type":"image","source":{"type":"base64","media_type":"image/png","data":...}}`), each set picture after a text block with its name, and a last text block with the answer form. The answer is the first `text` block, parsed as JSON. No `temperature`, no `thinking` field: the defaults of the model. The implementer checks the body against the live Messages API docs before the first real call (the dry run of #2510 is the first real call).

With no `service`, the judge uses `model` of the first enabled `Services` component (the type of #2506), else `https://api.anthropic.com`. In a trial run this is the gateway.

The three system texts (`judgeSystemText`, `setJudgeSystemText`, `checkSystemText`, each `(criteria: string) => string`) and `CRITERIA_MARKER` (`{{criteria}}`) are exports of `image-pipeline/node`. In a trial run the secret `judge-criteria` holds the marker, and the gateway of #2506 (D8) puts the criteria in place of the marker when the system text is a fixed text in the marker form. The bin of `image-trial` passes the three texts in the marker form to `startGateway` as `fixedTexts`. The behaviour of the judge does not change: outside a trial it reads the criteria from `judge-criteria`.

Defaults: `model` `claude-opus-5-5`, `checkModel` `claude-haiku-5-5` (decision for the owner, Q2).

### D2: The scale of a picture

`scaleUp(picture)`: the factor is the largest whole number from 1 to 16 with `factor * max(w, h) <= 512`. A picture larger than 512 keeps the factor 1. The base64 form is that of `pictureOf`, of the PNG bytes of `encode`.

`judgePictures` and `judgeSet` take `encode: (p: Rgba) => Uint8Array` in their options. The stage passes `context.png.encode`; `finalCheck` (#2508) and `calibrate` (#2509) pass `writePng` of `art-judge` (`art-judge/src/png.ts`).

### D3: The samples and the notes

`samples` calls run one after the other (the stage has one task; this keeps the rate low). An answer is valid when `score` is a number from 0 to 100 and `notes` is a list of strings. Each invalid answer gets one more try. The mean has one decimal (`Math.round(x * 10) / 10`), the spread too. The notes are the notes of the nearest valid sample, with no cut. A bundle with more notes than the limit (3 or 5) is refused by the fixed rules, and a new sample follows.

### D4: The leak check

`checkBundle(notes, limit, criteria, call)`: first the fixed rules (count, 200 characters, the feature list of the spec, as whole words with `\b`, case-insensitive). Then one `checkModel` call with the system text `answer form: leak`, the criteria, and the notes. A refused bundle starts one new sample (D3); its score does not change the mean. After 3 refused bundles: no notes. The raw bundles that were refused go to the result of `loadJudge()` only, not into a stage output, so the designer never sees them.

The judge texts and the check text are fixed text in `stages/judge-core.ts` (D1). They describe the task ("score how well the picture meets the criteria; talk about the picture only, as an art director; do not quote the criteria") and hold no criteria.

### D5: The two stage types

`Judge`: `each: true`, `action: "Judge"`, `secrets: ["anthropic", "judge-criteria"]`. Settings `samples`, `model`, `checkModel`, `service`. Output: each input picture by its hash with the notes of the spec.

`Set judge`: `references: ["set"]`, same secrets and settings. Output: one new PNG, the contact sheet (`contactSheet(named)` with `png.encode`), with the notes. The sheet lets the designer see what the judge saw.

A picture that is not a PNG file: `Judge` drops it with `The picture is not a PNG file.`; `Set judge` fails the run with `The picture <name> is not a PNG file.`

Progress: `Sample <i> of <n>, picture <j> of <m>`.

`Judge` and `Set judge` pass `timeLimit` 3600 to `stage()`. Each model call has its own limit of 120 s. A stop or the time limit keeps the pictures judged so far (`partial`). The worst case for one picture: 3 samples x 2 tries + 2 new samples x 2 tries = 10 judge calls, plus 5 leak calls = 15 calls x 120 s = 1800 s. So a worst-case `Judge` finishes 2 pictures in the limit, and a typical one (about 4 calls of 30 s for each picture) about 30 pictures.

### D6: The fake model service

The fake image service gets the path `/v1/messages` (spec). It is the one fake process of the image trial tests (#2506 and #2508 start it as a bin). The answer queue is the queue of the test API of the fake (`queueAnswers(texts)`).

## Interfaces

Owner: `@thrashplay/wishem-image-pipeline`.

```ts
// stages/judge-core.ts (no Node.js API)
export interface ModelCall {
  (body: object): Promise<{ text: string; tokens: number }>
}
export interface JudgeSettings {
  samples?: number
  model?: string
  checkModel?: string
}
export interface Bundle {
  score?: number
  spread?: number
  notes: readonly string[]
  held: boolean
  refused: number
  tokens: number
  judge: string
  problem?: string
}
export interface JudgeResult extends Bundle {
  rawRefused: readonly (readonly string[])[]
}
export const modelCaller: (fetch: TaskFetch, o: { service: string; key: string; signal?: TaskSignal }) => ModelCall
export const judgePictures: (
  pictures: readonly Rgba[],
  o: { call: ModelCall; criteria: string; settings: JudgeSettings; encode: (p: Rgba) => Uint8Array },
) => Promise<JudgeResult[]>
export const judgeSet: (
  set: readonly NamedPicture[],
  o: { call: ModelCall; criteria: string; settings: JudgeSettings; encode: (p: Rgba) => Uint8Array },
) => Promise<JudgeResult>
export const checkBundle: (
  notes: readonly string[],
  limit: number,
  o: { call: ModelCall; criteria: string; checkModel: string },
) => Promise<{ ok: boolean; reason: string; tokens: number }>
export const scaleUp: (p: Rgba) => Rgba
export const contactSheet: (set: readonly NamedPicture[]) => Rgba
export const judgeVersion: (s: JudgeSettings, criteria: string) => string
export const CRITERIA_MARKER: '{{criteria}}'
export const judgeSystemText: (criteria: string) => string
export const setJudgeSystemText: (criteria: string) => string
export const checkSystemText: (criteria: string) => string

// src/node.ts
export const loadJudge: () => Promise<typeof import('../stages/judge-core.ts')>
export { CRITERIA_MARKER, judgeSystemText, setJudgeSystemText, checkSystemText } from '../stages/judge-core.ts'
```

`Rgba` and `NamedPicture` are the types of `stages/image-checks.ts` (#2504).

## Examples

A request to the fake (log line):

```json
{ "method": "POST", "path": "/v1/messages", "status": 200, "images": 1, "model": "claude-opus-5-5" }
```

`readPipeline` after a run (after the change):

```
Judge (current)
  Generate 1.2  score=72.3 spread=4.1 notes="The outline is too heavy. | The light side is flat." tokens=4410 refused=0 judge=j1/claude-opus-5-5/claude-haiku-5-5/3/9f2c4a10b7e1
```

A refused key: the task fails with `The model service refused the key.`

## Failure Modes

| Failure                        | Behavior                                                                      | Recovery                          |
| ------------------------------ | ----------------------------------------------------------------------------- | --------------------------------- |
| A call passes 120 s            | The sample is invalid with `The model service did not answer in 120 seconds.` | The person presses `Judge` again. |
| 429 or 5xx                     | The sample is invalid with `The model service answered <status>.`             | Same.                             |
| 401 or 403                     | The run fails at once.                                                        | Fix the secret.                   |
| Stop of the task               | The run fails with `The task was stopped.`; no output changes.                | Press `Judge`.                    |
| A gateway refusal (#2506, 402) | The run fails with the text of the gateway.                                   | A limit of the run.               |

A run is not idempotent: each run is new paid calls. Only an action of a person starts a run, so no rule repeats it.

## Package Impact

| Package                                 | Published | Bump  | Why                           |
| --------------------------------------- | --------- | ----- | ----------------------------- |
| `@thrashplay/wishem-image-pipeline`     | private   | minor | Two stage types, `loadJudge`. |
| `@thrashplay/wishem-fake-image-service` | private   | minor | The path `/v1/messages`.      |
| `@thrashplay/wishem-agent`              | private   | patch | Guide topic.                  |
| `@thrashplay/wishem-workbench`          | private   | patch | Two definition files.         |
| `@thrashplay/wishem-workbench-app`      | private   | patch | The warning of the criteria.  |
| `@thrashplay/wishem-image-trial`        | private   | patch | The fixed texts of the bin.   |

## Rules of the tests

- All model calls go to the fake image service in the test process (`/v1/messages`). The criteria are the fake text `fake criteria: a red square scores high`.
- A test of a secret value checks that no result, error, or log holds it.
- No test calls a real service.
- A test of the time limit gives the clock of the task (a hold point), not a delay.

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-pipeline test` and `pnpm --filter @thrashplay/wishem-fake-image-service test` pass.
2. Start the bin of the fake image service with a key. Set the secrets `anthropic` (the fake key) and `judge-criteria` (`fake criteria: a red square scores high`) in the panel `Settings` of a new project. Add an image asset from a file, add a `Judge` stage with `service` = the URL of the fake. Result: the stage shows `costs money` and the button `Judge`; it does not run.
3. Press `Judge`. Result: the output picture has `score` 50 and the notes `fake note`, and the log of the fake has 3 judge lines and 1 leak line.
4. Stop and start the workbench. Result: the stage is current, and no call goes to the fake.
5. Remove `judge-criteria` and press `Judge`. Result: the task fails with `The secret "judge-criteria" is not in the secret store.`

Steps 2 to 5 are also automated in `judge-stages.test.ts` with a hub and the fake in the test process.

## Risks / Trade-offs

- [Outside a trial, the criteria must fit one secret of 4096 characters with no line break] → The owner decides if the limit is enough (Q5). In a trial the secret holds only the marker, and the gateway holds the criteria (#2506 D8), so the limit does not apply.
- [#2090: a secret value with a quote, a double quote, or a backtick shows unmasked in the log of a task] → Not fixed here. In a trial the store holds only the marker (#2506 D8). Outside a trial the Settings panel warns on a `judge-criteria` value with these characters.
- [A manual set judge does not run again by itself when a slot changes] → The money gate of the owner holds for each stage with a secret (Q3). The submit step always runs it.
- [The fixed feature list can refuse a note that uses `asset` in an art sense] → A new sample follows; the count is a measure.

## Migration Plan

None. A start adds the two definitions.
