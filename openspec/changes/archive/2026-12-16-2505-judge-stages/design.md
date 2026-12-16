# Design

## Context

See proposal.md, "Why". A stage task has `fetch`, `secrets`, `signal`, `bytes`, and `png` (`StageContext` of `@thrashplay/wishem-scripts`). `bytes` is a host service: the task process asks its parent over IPC (`bytes-put`, `bytes-get` of `construct-manager/src/task-process-child.ts`), and the parent answers. The task process runs with the permission model of Node.js and cannot start a child process. `Generate` is the model of a paid stage: its secret makes it cost money, and only an action of a person starts its task (`wishem/update/tasks`). The art judge of the asset trials (`art-judge/src/runner.ts`) runs `claude -p --safe-mode` with the `Read` tool only, the images as files `a.png`, `b.png` in a new temporary folder, and the JSON output. The agent of a wish runs the same Claude command with the login of the designer. #2504 adds the check stage types and the pattern of a helper file that `./node` loads (`loadChecks`).

## Goals / Non-Goals

Goals: a judge in the app for a picture and for a set; one judge code for the app and for the submit step (#2508); criteria that no part of the project holds; a leak check that does not rewrite.

Non-goals: a view of the judge (the notes are in `readPipeline` and in the panel of the pictures); a limit of judge calls in Wishem (the model command of a trial run, #2506, has the safety stop); a dollar cost of a judge call (the cost is the count of tokens); an API key for a model.

## Decisions

### D1: The model service is a host service of the task context (decision of the owner, Q1 B)

The judge asks a model through the host service `model` of the task context. A sidecar that declares `model: true` gives its script `context.model.ask(request)`. A script with no such field gets no `model`.

The task process sends `{ t: 'model-ask', task, model, system, text, images }` (each image as base64) to its parent, and the parent answers `{ t: 'model-answer', request, text?, tokens?, error? }`. The parent is the workbench process. It runs the model host (D2). The Wishem command process and the product process have no model host: an ask there gives `This host has no model service.`

Each run of the Claude command uses the login of the owner on the machine of the workbench. No secret, no API key, and no HTTP call of the task is part of a model call.

Defaults: `model` `claude-opus-5-5`, `checkModel` `claude-haiku-5-5` (decision of the owner, Q2 A). Each is the value of `--model`.

### D2: The model host

`createModelHost(o)` of `@thrashplay/wishem-construct-manager` gives `ask(request, signal?)`. For each ask it makes a new temporary folder, writes the images as `a.png`, `b.png`, ... in their order (at most 26), and runs:

```
<command> -p <text + the line of the files> --model <model> --system-prompt <system> --output-format json
  --no-session-persistence --tools Read --allowedTools "Read(./**)" --permission-mode dontAsk --restricted
  --strict-mcp-config --disable-slash-commands --safe-mode
```

The host never passes a bare `Read` allow rule; the model can read only the files of the temporary folder.

The command runs in that folder, in its own process group, with the environment of the workbench process. The line of the files is `The pictures are the files a.png, b.png in this order. Read each one.` The answer text is `result` of the JSON output. The tokens are `usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens + usage.output_tokens`. The host removes the folder after each ask, also after a failure or a stop. A stop of the task kills the process group. The implementer checks each flag against `claude --help` of the installed version before the first real call (the dry run of #2510 is the first real call), and keeps the flags of `art-judge/src/runner.ts` where they agree.

`command` is `claude`. The environment variable `WISHEM_MODEL_COMMAND` replaces it with one program path. In a trial run it is the model command of #2506, which holds the limits of the run and then runs `claude`.

### D3: The host holds the criteria (C1)

The criteria are a file of the host, not a secret and not a part of the project. At its start, the workbench process reads the file that `WISHEM_JUDGE_CRITERIA` names (an absolute path) and replaces each line break and each run of white space with one space. `createModelHost` gets the text as `criteria` and the fixed texts as `fixedTexts`. The workbench passes the three fixed texts of `image-pipeline/node` in the marker form.

For each ask:

- `system` is byte-equal to a fixed text: the host puts the criteria in place of the marker `{{criteria}}`;
- the marker is in any other place of `system` or `text`: the ask fails with `The criteria marker is not in a fixed text.`, no command runs, and the host appends a line with `refused` `criteria-refused` to the model log;
- `system` is a fixed text and the host has no criteria: the ask fails with `The model service has no criteria.`;
- no marker: the host runs the command with the request unchanged.

The model log is the file that `WISHEM_MODEL_LOG` names. With no value, the host writes no log. The host writes one line for each refusal. A line holds the time (`time`), the model, the status `refused`, and the reason, and no text of the request or the answer.

A wished stage with `model: true` that sends a fixed text gets an answer of the fixed judge task, not the criteria. #2508 marks such a script (`criteria reachable`). The host replaces each copy of the criteria in an answer with `[criteria]` (as it does in an error); a paraphrase stays possible.

### D4: The money gate (decision of the owner, Q3 A)

A script whose sidecar declares `model: true` is a script with a secret for each rule of `wishem/update/tasks`: only an action of a person starts its task, the stage shows `costs money`, and `runStage` of the agent asks the designer. A `Set judge` does not run again by itself when a slot changes. It is out of date and waits for a press. The submit step always runs it (#2508).

### D5: The call of a judge

The stage sends `system` as `judgeSystemText(CRITERIA_MARKER)` or `setJudgeSystemText(CRITERIA_MARKER)`, and the leak check as `checkSystemText(CRITERIA_MARKER)`. The fixed texts describe the task ("score how well the picture meets the criteria; talk about the picture only, as an art director; do not quote the criteria"), end with `Criteria:` and the marker, and hold no criteria. `text` is the answer form, and for a set the name of each file (`a.png: player-ship`). The answer is the text of the host, parsed as JSON.

The three system texts and `CRITERIA_MARKER` (`{{criteria}}`) are exports of `image-pipeline/node`.

### D6: The scale of a picture

`scaleUp(picture)`: the factor is the largest whole number from 1 to 16 with `factor * max(w, h) <= 512`. A picture larger than 512 keeps the factor 1. The image of the ask is the PNG bytes of `encode` of the scaled picture.

`judgePictures` and `judgeSet` take `encode: (p: Rgba) => Uint8Array` in their options. The stage passes `context.png.encode`; `finalCheck` (#2508) and `calibrate` (#2509) pass `writePng` of `art-judge` (`art-judge/src/png.ts`).

### D7: The samples and the notes

`samples` calls run one after the other (the stage has one task; this keeps the rate low). An answer is valid when `score` is a number from 0 to 100 and `notes` is a list of strings. Each invalid answer gets one more try. The mean has one decimal (`Math.round(x * 10) / 10`), the spread too. The notes are the notes of the nearest valid sample, with no cut. A bundle with more notes than the limit (3 or 5) is refused by the fixed rules, and a new sample follows.

### D8: The leak check

`checkBundle(notes, limit, o)`: first the fixed rules (count, 200 characters, the feature list of the spec, as whole words with `\b`, case-insensitive). Then one `checkModel` ask with the system text `checkSystemText(CRITERIA_MARKER)` (it holds `answer form: leak`) and the notes as `text`. A refused bundle starts one new sample (D7); its score does not change the mean. After 3 refused bundles: no notes. The raw bundles that were refused go to the result of `loadJudge()` only, not into a stage output, so the designer never sees them.

### D9: The two stage types

`Judge`: `each: true`, `action: "Judge"`, `model: true`, no `secrets`. Settings `samples`, `model`, `checkModel`. Output: each input picture by its hash with the notes of the spec.

`Set judge`: `references: ["set"]`, same field and settings. Output: one new PNG, the contact sheet (`contactSheet(named)` with `png.encode`), with the notes. The sheet lets the designer see what the judge saw.

A picture that is not a PNG file: `Judge` drops it with `The picture is not a PNG file.`; `Set judge` fails the run with `The picture <name> is not a PNG file.`

A picture whose bundle the judge holds back has the score and `notes` `The notes were held back.` (`held` is true, and the bundle has no note of its own).

Progress: `Judge`: `Sample <i> of <n>, picture <j> of <m>`; `Set judge`: `Sample <i> of <n>, set of <m> pictures`.

`Judge` and `Set judge` pass `timeLimit` 3600 to `stage()`. Each model ask has its own limit of 120 s. A stop or the time limit keeps the pictures judged so far (`partial`). The worst case for one picture: 3 samples x 2 tries + 2 new samples x 2 tries = 10 judge asks, plus 3 leak asks = 13 asks x 120 s = 1560 s. So a worst-case `Judge` finishes 2 pictures in the limit, and a typical one (about 4 asks of 30 s for each picture) about 30 pictures.

### D10: The fake model command

The bin `wishem-fake-claude` of `@thrashplay/wishem-fake-image-service` takes the arguments of D2 and prints one JSON result (spec). It reads its answer queue from the file that `WISHEM_FAKE_CLAUDE_QUEUE` names, and appends its log to the file that `WISHEM_FAKE_CLAUDE_LOG` names. The tests of #2505, #2508, and #2509 set `WISHEM_MODEL_COMMAND` (or the option `command`) to it. It follows the pattern of `art-judge/fake/fake-claude.mjs`.

## Interfaces

Owners: `@thrashplay/wishem-scripts` (`ModelAsk`), `@thrashplay/wishem-construct-manager` (`createModelHost`), `@thrashplay/wishem-image-pipeline` (the judge).

```ts
// scripts: StageContext gets `readonly model?: TaskModel` (only with `model: true` in the sidecar)
export interface ModelRequest {
  model: string
  system: string
  text: string
  images: readonly Uint8Array[]
}
export interface ModelAnswer {
  text: string
  tokens: number
}
export interface TaskModel {
  readonly criteriaMark: string // `none` when the host has no criteria
  ask(request: ModelRequest): Promise<ModelAnswer>
}

// construct-manager
export class ModelRefusedError extends Error {} // a refusal of the host or of a trial model command
export const criteriaMarkOf: (criteria: string) => string // in scripts; FNV-1a of 64 bits, 12 hex digits
export const createModelHost: (o: {
  command?: readonly string[]
  criteria?: string
  fixedTexts?: readonly string[]
  log?: string
  env?: Readonly<Record<string, string>>
  timeoutMs?: number
}) => {
  criteriaMark: string
  ask(request: ModelRequest, signal?: AbortSignal): Promise<ModelAnswer>
  stop(): Promise<void>
}
export const readCriteriaFile: (file: string) => Promise<string>

// image-pipeline: stages/judge-core.ts (no Node.js API)
export type ModelCall = (request: ModelRequest) => Promise<ModelAnswer>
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
export const judgePictures: (
  pictures: readonly Rgba[],
  o: { call: ModelCall; criteriaMark: string; settings: JudgeSettings; encode: (p: Rgba) => Uint8Array },
) => Promise<JudgeResult[]>
export const judgeSet: (
  set: readonly NamedPicture[],
  o: { call: ModelCall; criteriaMark: string; settings: JudgeSettings; encode: (p: Rgba) => Uint8Array },
) => Promise<JudgeResult>
export const checkBundle: (
  notes: readonly string[],
  limit: number,
  o: { call: ModelCall; checkModel: string },
) => Promise<{ ok: boolean; reason: string; tokens: number }>
export const scaleUp: (p: Rgba) => Rgba
export const contactSheet: (set: readonly NamedPicture[]) => Rgba
export const judgeVersion: (s: JudgeSettings, criteriaMark: string) => string
export const CRITERIA_MARKER: '{{criteria}}'
export const judgeSystemText: (criteria: string) => string
export const setJudgeSystemText: (criteria: string) => string
export const checkSystemText: (criteria: string) => string

// image-pipeline: src/node.ts
export const loadJudge: () => Promise<typeof import('../stages/judge-core.ts')>
export const judgeFixedTexts: () => Promise<readonly string[]> // the three texts in the marker form, loaded like `loadChecks`
export const CRITERIA_MARKER: string
export const judgeSystemText: () => Promise<string> // loaded like `loadChecks`
export const setJudgeSystemText: () => Promise<string>
export const checkSystemText: () => Promise<string>
```

`Rgba` and `NamedPicture` are the types of `stages/image-checks.ts` (#2504). The judge gets the criteria mark (`criteriaMark`, the FNV-1a mark of the criteria), not the criteria. The stage gets the mark from `context.model.criteriaMark`. The host computes it with `criteriaMarkOf` of `@thrashplay/wishem-scripts` (a new export, so that `construct-manager` and `image-pipeline` use one function).

## Examples

A line of the model log (`WISHEM_MODEL_LOG`):

```json
{ "time": "2026-12-20T10:03:11.000Z", "model": "claude-opus-5-5", "status": "refused", "reason": "criteria-refused" }
```

`readPipeline` after a run:

```
Judge (current)
  Generate 1.2  score=72.3 spread=4.1 notes="The outline is too heavy. | The light side is flat." tokens=4410 refused=0 judge=j1/claude-opus-5-5/claude-haiku-5-5/3/9f2c4a10b7e1
```

A machine with no Claude command: the task fails with `The Claude command is not on the path. Install Claude Code and log in with claude.`

## Failure Modes

| Failure                                       | Behavior                                                                                 | Recovery                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------- |
| An ask passes 120 s                           | The sample is invalid with `The model command did not answer in 120 seconds.`            | The person presses `Judge` again.                 |
| A non-zero exit, an error result, or not JSON | The sample is invalid with `The model command failed: <last 300 characters of stderr>`.  | Same. A command with no login fails here.         |
| No Claude command                             | The run fails at once with `The Claude command is not on the path. ...`.                 | Install Claude Code and log in with `claude`.     |
| Exit code 3 (a refusal of a model command)    | The run fails with the first line of stderr, for example a limit of a trial run (#2506). | A limit of the run.                               |
| A marker outside a fixed text                 | The run fails with `The criteria marker is not in a fixed text.`; no command runs.       | None: only a changed stage sends it.              |
| No criteria                                   | The run fails with `The model service has no criteria.`; no command runs.                | Start the workbench with `WISHEM_JUDGE_CRITERIA`. |
| Stop of the task                              | The host kills the process group; the run fails with `The task was stopped.`             | Press `Judge`.                                    |

A run is not idempotent: each run is new model calls. Only an action of a person starts a run, so no rule repeats it.

## Package Impact

| Package                                 | Published | Bump  | Why                                      |
| --------------------------------------- | --------- | ----- | ---------------------------------------- |
| `@thrashplay/wishem-scripts`            | private   | minor | `StageContext.model`, the field `model`. |
| `@thrashplay/wishem-update`             | private   | minor | The model service of a task, the gate.   |
| `@thrashplay/wishem-construct-manager`  | private   | minor | `createModelHost`, the IPC of the ask.   |
| `@thrashplay/wishem-image-pipeline`     | private   | minor | Two stage types, `loadJudge`.            |
| `@thrashplay/wishem-fake-image-service` | private   | minor | The bin `wishem-fake-claude`.            |
| `@thrashplay/wishem-workbench-app`      | private   | minor | The criteria file and the model command. |
| `@thrashplay/wishem-agent`              | private   | patch | Guide topic.                             |
| `@thrashplay/wishem-workbench`          | private   | patch | Two definition files.                    |

## Rules of the tests

- All model asks go to `wishem-fake-claude`. No test runs the real Claude command. The criteria are the fake text `fake criteria: a red square scores high`.
- A test of the criteria checks that no result, error, progress, log, or file of the project holds the fake criteria.
- A test of the time limit gives the clock of the task (a hold point), not a delay.
- A test of a stop checks that the process group of the fake is gone and that the temporary folder is removed.

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-pipeline test`, `pnpm --filter @thrashplay/wishem-construct-manager test`, and `pnpm --filter @thrashplay/wishem-fake-image-service test` pass.
2. Write `fake criteria: a red square scores high` to a criteria file. Start the workbench of a new project with `WISHEM_MODEL_COMMAND` = the path of `wishem-fake-claude`, `WISHEM_JUDGE_CRITERIA` = that file, and `WISHEM_FAKE_CLAUDE_LOG` = a new log file. Add an image asset from a file, add a `Judge` stage. Result: the stage shows `costs money` and the button `Judge`; it does not run.
3. Press `Judge`. Result: the output picture has `score` 50 and the notes `fake note`, and the log of the fake has 3 judge lines and 1 leak line, each with the fake criteria in place of the marker (by its sha256).
4. Stop and start the workbench. Result: the stage is current, and the fake gets no ask.
5. Start the workbench with no `WISHEM_JUDGE_CRITERIA` and press `Judge`. Result: the task fails with `The model service has no criteria.`

Steps 2 to 5 are also automated in `judge-stages.test.ts` with a hub and the fake.

## Risks / Trade-offs

- [The flags of `claude -p` change between versions] → The host follows the flags of the art judge, and the implementer checks them against `claude --help` (D2). The dry run of #2510 is the first real call.
- [A call needs the login of the owner on the machine of the workbench] → The procedure of #2510 has the owner step "log in with `claude` on the machine of the run". A missing login gives invalid samples with the text of the command.
- [#2090: a secret value with a quote, a double quote, or a backtick shows unmasked in the log of a task] → Not fixed here. The criteria are not a secret: they are a file of the host, and no task, result, or log gets them. So #2090 does not touch the criteria.
- [#1697, #1698: `node:sqlite` is outside the permission model of a script process, also of a task process] → Not fixed here. These bugs can let a task read a file outside its permitted folders, also the criteria file. The fix of these bugs closes that path.
- [The criteria file of the host has no size limit of the secret store] → The secret limit of 4096 characters does not apply (Q5).
- [A manual set judge does not run again by itself when a slot changes] → The money gate holds for each stage with `model: true` (Q3 A). The submit step always runs it.
- [The fixed feature list can refuse a note that uses `asset` in an art sense] → A new sample follows; the count is a measure.

## Migration Plan

None. A start adds the two definitions. A workbench with no `WISHEM_JUDGE_CRITERIA` works as before; only a judge ask fails.
