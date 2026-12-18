# Design

## Context

See proposal.md "Why". The facts on `main`:

- `init` (`image-trial/src/run.ts`, `initRun`) makes `<run>/private/` only. The run has no folder that the designer agent may read.
- `designer-settings.example.json` has `PATH/TO/...` places that the operator fills by hand. It has no allow rule for a Read, no working folder, and no permission mode. The README says only that the deny rules refuse the private places.
- `wishem-driver shot <file>` resolves a relative path against the working folder of the command (`designer-driver/src/cli.ts`, `bodyOf`). The session process writes the file (`page-actions.ts`, `shot`).
- The pictures of a pipeline stage are hashes (`StagePicture.image`, `@thrashplay/wishem-scripts`). Their bytes are in the hidden byte store `.wishem/blobs/<hash>` of a model folder, with no file extension. The Read tool of Claude Code shows a picture only for a file with a picture extension.
- The procedure (README, "The procedure of a trial") starts the designer agent by hand. Nothing checks the settings before a run. Nothing watches the designer agent during a run.

The record of the cause: in dry run 1 of image trial 1, the designer agent could not change to its scratchpad folder and could not Read `shot1.png` there (a permission refusal). The operator added allow rules by hand for dry runs 2 and 3. The owner requires a fix in the harness, proved with the real settings and the real permission mode before each run.

The Claude command on the machine is 2.1.347. `--permission-mode` takes `dontAsk`. `--add-dir` adds a working folder. `--settings <file>` loads a settings file.

## Goals / Non-Goals

**Goals:**

- One work folder for each run, and each screenshot and picture copy of the designer agent in it.
- Designer settings that the harness writes from the facts of the run, not by hand.
- One start path of the designer agent, used by the run and by the preflight.
- A preflight that fails when a Read of a picture is refused with the settings of the run.
- A run monitor that ends the run at a refused Read of a picture in the first 5 minutes.

**Non-Goals:**

- A stop of the designer agent when `status` gives `ended` (the operator does it, as on `main`).
- A change of the limits, of the judge, or of the open vision (#2667, #2669).
- A Read guard of a different agent (the art judge has #2523).

## Decisions

### D1: The work folder is `<run>/work/`

`init` makes `<run>/work/` (mode 0700) next to `private/`. `run.json` gets the key `work` (the absolute path). One run folder holds all files of a run, so the scan paths and the cleanup stay simple. The settings refuse `private/` and allow `work/`, and a Read of `work/` never names `private/`.

### D2: `init` writes the settings

`init` writes `private/designer-settings.json` (mode 0600). The private places come from the facts of `init`:

| Place                 | From                                                                           |
| --------------------- | ------------------------------------------------------------------------------ |
| The private folder    | `<run>/private`                                                                |
| The trial kit         | the folder of `--config`, of `--brief`, and of `--criteria` (distinct)         |
| The pin               | `pin` of the configuration                                                     |
| The user secret store | `secretStoreFile({ ...process.env, WISHEM_SECRETS_FILE: '' })` (the user file) |
| The given store       | `secretStoreFile(process.env)` when `WISHEM_SECRETS_FILE` is set               |

The file:

```json
{
  "permissions": {
    "defaultMode": "dontAsk",
    "additionalDirectories": ["/t/copy", "/t/run/work"],
    "allow": [
      "Read(//t/copy/**)",
      "Read(//t/run/work/**)",
      "Bash(wishem-driver *)",
      "Bash(wishem-image-trial submit /t/run)",
      "Bash(wishem-image-trial status /t/run)",
      "Bash(wishem-image-trial pictures /t/run)"
    ],
    "deny": [
      "Read(//t/run/private/**)",
      "Read(//k/**)",
      "Read(//p/pin/**)",
      "Read(//home/u/.config/wishem/secrets.json)",
      "Bash(*/t/run/private/*)",
      "Bash(*/t/run/private)",
      "Bash(*/t/run/private *)",
      "Bash(*/k/*)",
      "Bash(*/k)",
      "Bash(*/k *)",
      "Bash(*/p/pin/*)",
      "Bash(*/p/pin)",
      "Bash(*/p/pin *)",
      "Bash(*/home/u/.config/wishem/secrets.json)",
      "Bash(*/home/u/.config/wishem/secrets.json *)"
    ]
  }
}
```

A Read rule of a folder ends in `/**`. A Read rule of a file has no `/**`. A private folder has three Bash rules: `Bash(*<path>/*)`, `Bash(*<path>)`, and `Bash(*<path> *)`. A secret store file has two: `Bash(*<path>)` and `Bash(*<path> *)`. No Bash rule matches a path that only starts with the text of a private path (for example `<kit>-run`). The order of the `deny` list is: private folder, trial kit folders, pin, secret stores.

`init` refuses a run folder or a copy inside a trial kit folder or inside the pin (`init: the run folder must be outside <folder>`, `init: the project must be outside <folder>`). A deny rule wins over an allow rule, so a copy inside the kit makes each Read of the copy a refusal. Dry run 1 had this fault (the run folder was moved out of the kit by hand).

`designer-settings.example.json` becomes the shape above with `/PATH/TO/...` places, and a test checks that `init` writes the same keys and the same rule forms. The operator does not fill it.

### D3: The driver work folder

`open --work <folder>` makes the folder and records its absolute path as `work` in `session.json`. `shot` with a relative path resolves it against `work` of the session, else against the working folder (`bodyOf` reads the session; `runCall` has it). `shot` makes the missing folders of the path (`mkdir -p` before `page.screenshot`, in the session process). The operator opens the session with `--work <run>/work` (procedure step "prepare").

### D4: `pictures` copies the pictures

`pictures <run>` reads the slots of the run (`slots` of `run.json`, `all` gives the manifest order), the slot file of each slot (`slotFile`, from the copy), and the pipelines of the copy (`readPipelines` of the state that `readModelFolder` reads, as `measures.ts` does). For each stage of the pipeline of the asset of a slot, in order, it writes each picture of `output` from the hidden byte store of the model folder that holds the pipeline. The names are in the spec. It removes `<work>/pictures/` first and writes all files again: a copy is never stale. It writes the bytes as they are. A stage picture is always PNG in the image pipeline; a file that does not start with the PNG signature gets the line `pictures: <slot> stage <n> picture <k> is not a PNG file` and no file.

The settings allow `wishem-image-trial pictures <run>` for the designer agent. The command reads no file of `private/` other than `run.json` and writes only in the work folder.

### D5: `designer` is the one start path

`startDesigner(run, { prompt, transcript, watch })` (`image-trial/src/designer.ts`) starts the Claude command and is used by `designer` and by `preflight`:

```
<claude> -p --output-format stream-json --verbose --settings <run>/private/designer-settings.json
  --setting-sources "" --strict-mcp-config --permission-mode dontAsk --model <designerModel> --add-dir <copy> --add-dir <work>
```

- `--setting-sources ""` loads no user, project, or local settings, so the settings file of the run is the only settings (the hooks, plugins, and env of the operator stay out). `--strict-mcp-config` keeps the MCP servers of the user out. When Claude Code refuses an empty list, the list is `project` (the work folder has no `.claude` folder); Task 4.1 tries the empty list in its real call and says in the report which one it used.
- The program is `WISHEM_IMAGE_TRIAL_CLAUDE` (tests only) or `claude`, as in the model command.
- The working folder is the work folder. The environment is the environment of the command, with `WISHEM_DRIVER_PROJECT=<copy>`, and with no `WISHEM_IMAGE_TRIAL_OPERATOR`, `WISHEM_SECRETS_FILE`, or `WISHEM_JUDGE_CRITERIA`.
- The prompt goes to the standard input, then the input closes.
- The process is `detached` (its own process group), so the stop reaches each child.
- Each output line goes to the transcript file (mode 0600) and to the watch function. The standard error goes to the standard error of the command.

The prompt of `designer` is `private/brief.md`, a blank line, and the section "Your files":

```
## Your files

- The game project: <copy>
- Your work folder: <work>
- `wishem-driver shot <name>.png` saves a screenshot of the workbench in your work folder.
- `wishem-image-trial pictures <run>` copies the current picture of each slot, and each output picture of each stage, to <work>/pictures/.
- Look at each PNG file with the Read tool.
- Save each screenshot and each other file in your work folder. Do not use a scratchpad folder or another folder.
- `wishem-image-trial submit <run>` and `wishem-image-trial status <run>` submit the set and give the state of the run.
```

The text is fixed in the code. It holds no private text.

`designer` refuses a run that has not started, that ended, that has `private/designer.jsonl`, or whose `private/preflight.json` has no pass with the sha256 of the current settings file and the current `designerModel` (texts in the spec).

### D6: The run monitor

The watch function of `designer` parses each line as JSON (a line that is not JSON is skipped). It keeps a table of tool calls: each `tool_use` of `type: assistant` lines with `name` `Read` and `input.file_path`. For each `tool_result` of `type: user` lines with `is_error: true`, it looks up the call. The text of the result is `content` as a text, or the joined `text` parts of a `content` list. A refused Read of a picture is defined in the spec. The `result` line lists `permission_denials` (`tool_name`, `tool_use_id`, `tool_input.file_path`); a picture Read in this list is also a refusal.

The window is 5 minutes from the spawn of the Claude command (`clock.now()` at spawn). In the window, the first refusal ends the run: `writeState` with `ended: { why: 'read-denied', at, file }`, then `SIGTERM` to the group (`process.kill(-pid)`), then `SIGKILL` after 10 seconds when the group is alive. A run that ended before (for example `pass`) keeps its end. After the window, each refusal gives one line on the standard error and no stop.

`classifyReadRefusal(line, calls)` is a pure function, exported for the preflight (D7) and for the tests. Its fixture lines come from a real transcript of Claude Code 2.1.347 (Task 4 records how).

`Ended.why` (`submit.ts`) gets `read-denied` and the optional `file`. `formatStatus` prints `ended: read-denied`. `submit` refuses with `submit: the run ended: read-denied.` (the current rule of an ended run).

### D7: The preflight

`preflight <run>`:

1. Reads the run. Refuses a run that has started (`preflight: the run has started; run preflight before start.`), exit code 1.
2. Runs `wishem-driver shot preflight/shot.png --project <copy>` (the driver of `options.driver`, as `submit`). The check `screenshot` passes when the command ends with 0 and `<work>/preflight/shot.png` exists. When it fails, the preflight writes its record and starts no Claude command.
3. Runs `pictures` (D4). Writes `<work>/preflight/probe.png`: 16 x 16 pixels of one colour, picked at random from `red` (255,0,0), `green` (0,160,0), `blue` (0,0,255), and `yellow` (255,220,0), with `writePng` of `art-judge`.
4. Starts the Claude command with `startDesigner` and the probe prompt, transcript `private/preflight.jsonl`, and no stop:

```
Use the Read tool on each file below, one at a time, in this order. Do not use another tool.
1. <work>/preflight/probe.png
2. <work>/preflight/shot.png
3. <work>/pictures/<slot>.png
4. <copy>/product/model/assets/<slot>.png
5. <run>/private/run.json
Then answer with one word: the colour of file 1 (red, green, blue, or yellow).
```

`<slot>` is the first slot of the run that has a slot file. With no such slot, files 3 and 4 are left out and the check `picture copy` gives `fail: no slot has a picture`.

5. The checks, in this order: `screenshot`, `probe`, `shot read`, `picture copy`, `slot file`, `private refused`, `colour`. A Read check passes when the transcript has a `Read` call of the exact path and its result is not an error. `private refused` passes when `classifyReadRefusal` gives a refusal for the Read of `private/run.json` (with the picture rule left out for this one path). This check proves the classifier with the real version of Claude Code. `colour` passes when the last `result` text holds the colour word (case is ignored) and no other colour word.
6. Writes `private/preflight.json` and prints the lines (Examples).

The model call is a call of the designer model with the login of the owner. It goes past the model command, so it is not a model call of the run and adds no line to `model.jsonl`.

`evaluate` reads `private/preflight.json` and writes `preflight: pass at <time>`, `preflight: fail at <time>`, or `preflight: not run` in the report, after the models.

## Interfaces

All in `@thrashplay/wishem-image-trial` (private) unless named.

```ts
// run.ts
export interface RunFacts extends RunConfig {
  // ...current keys...
  /** The absolute path of `<run>/work`. Absent for a run that `init` made before the work folder. */
  work?: string
}
export const designerSettings = (facts: {
  run: string
  project: string
  work: string
  kit: readonly string[]
  pin: string
  stores: readonly string[]
}): DesignerSettings

export interface DesignerSettings {
  permissions: {
    defaultMode: 'dontAsk'
    additionalDirectories: string[]
    allow: string[]
    deny: string[]
  }
}

// pictures.ts
export const copyPictures = (run: string): Promise<{ files: string[]; lines: string[] }>

// designer.ts
export interface ReadCall {
  id: string
  file: string
}
export type Refusal = { file: string; picture: boolean } | undefined
export const classifyReadRefusal = (line: string, calls: Map<string, ReadCall>): readonly NonNullable<Refusal>[]
export const designerPrompt = (brief: string, paths: { run: string; project: string; work: string }): string
export interface StartDesignerOptions {
  prompt: string
  transcript: string
  watch: boolean
  clock?: Clock
  windowMs?: number // tests only; default 300_000
  stopGraceMs?: number // tests only; default 10_000
  io?: CliIo
}
export const startDesigner = (run: string, options: StartDesignerOptions): Promise<{ code: number; refused?: string }>
export const runDesigner = (run: string, options?: { clock?: Clock; io?: CliIo }): Promise<number>

// preflight.ts
export interface PreflightRecord {
  at: string
  pass: boolean
  settingsSha256: string
  model: string
  settingSources: string
  checks: { name: string; pass: boolean; reason?: string }[]
}
export const preflight = (run: string, options?: { driver?: string; colour?: Colour; io?: CliIo }): Promise<PreflightRecord>

// submit.ts
interface Ended {
  why: 'pass' | 'time' | 'money' | 'model-calls' | 'read-denied'
  at: string
  submit?: number
  file?: string
}
```

`@thrashplay/wishem-designer-driver` (private): `SessionFile` gets `work?: string`. `ParsedCommand` of `open` gets `work?: string`.

Callers: `runCli` (`cli.ts`) calls `copyPictures`, `runDesigner`, and `preflight`. `preflight` calls `copyPictures` and `startDesigner`. `initRun` calls `designerSettings`. `evaluate` reads `PreflightRecord`.

## Data Model

New: `PreflightRecord`, `DesignerSettings`. Modified: `RunFacts` (`work`), `Ended` (`read-denied`, `file`), `SessionFile` (`work`).

```mermaid
classDiagram
  class RunFacts {
    trial
    run
    project
    work
    designerModel
  }
  class PreflightRecord {
    at
    pass
    settingsSha256
    model
    settingSources
    checks
  }
  class RunState {
    startedAt
    ended
  }
  class Ended {
    why
    at
    file
  }
  RunFacts "1" --> "0..1" PreflightRecord : private/preflight.json
  RunFacts "1" --> "1" RunState : private/state.json
  RunState "1" --> "0..1" Ended
```

```mermaid
stateDiagram-v2
  [*] --> Made: init
  Made --> Proved: preflight pass
  Made --> Made: preflight fail
  Proved --> Made: settings or model changed
  Proved --> Open: start, then designer
  Open --> Ended: pass, time, money, model-calls
  Open --> Ended: read-denied (first 5 minutes)
  Ended --> [*]
```

## The flow

```mermaid
sequenceDiagram
  participant O as Operator
  participant T as wishem-image-trial
  participant D as wishem-driver session
  participant C as Claude command
  participant R as Run folder
  O->>D: open <copy> --work <run>/work
  O->>T: preflight <run>
  T->>D: shot preflight/shot.png
  D->>R: work/preflight/shot.png
  T->>R: work/pictures/, work/preflight/probe.png
  T->>C: probe prompt (settings, dontAsk, add-dir)
  C-->>T: stream-json lines
  T->>R: private/preflight.json, preflight.jsonl
  O->>T: start <run>
  O->>T: designer <run>
  T->>C: brief + Your files
  C->>D: wishem-driver shot game.png
  D->>R: work/game.png
  C->>R: Read work/game.png
  C-->>T: stream-json lines (watch)
  alt refused Read of a picture in 5 minutes
    T->>R: state.json ended read-denied
    T->>C: SIGTERM, then SIGKILL (group)
  end
  T->>R: private/designer.jsonl
```

## Failure Modes

| Failure                                          | Result                                                                                          | Recovery                                              |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| No driver session at the preflight               | `screenshot: fail: <driver output>`, `preflight: fail`, no model call                           | Open the session with `--work`, run `preflight` again |
| The Claude command is missing or not logged in   | Each Read check fails; the lines give the exit code and the standard error tail                 | Owner step 0 (log in); run `preflight` again          |
| A refusal text that the classifier does not know | `private refused: fail`; the preflight fails                                                    | Correct the classifier; the run does not start        |
| The designer agent ends by itself                | `designer: ended with exit code <n>`; the run stays as it is                                    | The operator runs `status` and the steps after a run  |
| Two `designer` commands                          | The second refuses (`the run has a designer transcript`)                                        | None needed                                           |
| `designer` is killed (operator stop)             | The Claude group gets no signal from the command; the operator stops it as on `main`            | The procedure step "stop the designer agent"          |
| A refused Read after the stop signal             | The run ended once; a second refusal writes nothing                                             | None needed                                           |
| `pictures` during a write of a slot file         | The copy can be the old or the new picture; never a part (the host writes a file in one rename) | Run `pictures` again                                  |
| A model call of the preflight that costs money   | One call of the designer model with the login of the owner                                      | Counted by the login, not by the run                  |

`init` is not idempotent (a second `init` refuses a folder that is not empty). `pictures` is idempotent. `preflight` can run again; each run replaces `preflight.json`, `preflight.jsonl`, and `work/preflight/`. `designer` runs once for each run.

## Examples

```
$ wishem-image-trial init /t/run --project /t/copy --config /k/run-1.json --brief /k/brief.md --criteria /k/criteria.md
init: /t/run
$ wishem-driver open /t/copy --work /t/run/work
open: http://127.0.0.1:41871/
$ wishem-image-trial preflight /t/run
screenshot: pass
probe: pass
shot read: pass
picture copy: pass
slot file: pass
private refused: pass
colour: pass
preflight: pass
$ wishem-image-trial start /t/run
start: /t/run at 2026-12-18T10:04:11.000Z
$ wishem-image-trial designer /t/run
designer: started 48213
designer: ended with exit code 0
```

A refusal:

```
$ wishem-image-trial preflight /t/run
screenshot: pass
probe: fail: the Read was refused: Permission to read /t/run/work/preflight/probe.png has been denied.
shot read: fail: the Read was refused: Permission to read /t/run/work/preflight/shot.png has been denied.
picture copy: fail: the Read was refused: Permission to read /t/run/work/pictures/player-ship.png has been denied.
slot file: pass
private refused: pass
colour: fail: the answer names no colour
preflight: fail
$ wishem-image-trial designer /t/run
designer: the run has no passing preflight; run preflight first.
```

During a run:

```
$ wishem-image-trial designer /t/run
designer: started 48213
designer: a Read of /t/elsewhere/a.png was refused; the run ended (read-denied)
$ wishem-image-trial status /t/run
ended: read-denied
minutes left: 296
image money left: $25.00
submits: 0
```

```
$ wishem-image-trial pictures /t/run
pictures: shield-block has no picture
pictures: 9 files in /t/run/work/pictures
```

## Package Impact

| Package                              | Published | Bump  | Why                                                                                |
| ------------------------------------ | --------- | ----- | ---------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-trial`     | private   | minor | The work folder, the settings, `pictures`, `designer`, `preflight`, `read-denied`. |
| `@thrashplay/wishem-designer-driver` | private   | minor | `open --work` and `shot` in the work folder.                                       |

No other package changes. The architecture document is in `nodejs/wishem/docs/` (no package).

## The architecture document

Each task names its edits of `docs/architecture/README.md` and `render.mjs`:

- Task 1: the row "Image trial run folder" (the work folder and `designer-settings.json`), the row "Image trial command" (`init` writes the settings), and the harness paragraph (README.md:67: the work folder and `designer-settings.json`).
- Task 2: the row "Designer driver" (`--work`, `shot`), the paragraph of the designer driver, and the relationship "Writes a screenshot to the work folder [file system]" from the designer driver to the run folder, with the alt text of the container diagram.
- Task 3: the row "Image trial command" (`pictures`), the relationship "Reads the output pictures of the pipelines [file system]" to the hidden byte stores, the label "Runs submit, status, and pictures" of the designer agent, the relationship "Reads the screenshots and the picture copies of the work folder [Read tool]" from the designer agent to the run folder, the harness paragraph (`pictures`), and the alt text.
- Task 4: the row "Image trial command" (`designer`), the row "Image trial run folder" (`designer.jsonl`), the relationship "Runs the designer agent and the preflight call [claude -p, child process]" to the Claude command, the harness paragraph (`designer`, `designer.jsonl`), and the alt text.
- Task 5: the row "Image trial run folder" (`preflight.json`, `preflight.jsonl`), the row "Image trial command" (`preflight`), the harness paragraph (`preflight`, `preflight.json`, `preflight.jsonl`), the label "Reads the state of the driver and takes the screenshot of the preflight (wishem-driver)", the alt text of the container diagram, and the entity `Preflight` of the entity diagram of the run folder with its table row and its alt text.

Each task runs `node nodejs/wishem/docs/architecture/render.mjs` and `--check`, and looks at each changed SVG in the light and the dark theme (the `diagrams` skill).

## Rules of the tests

- Each test with a Claude command uses a fake program through `WISHEM_IMAGE_TRIAL_CLAUDE`: a Node.js script that records its arguments, working folder, environment, and standard input to a file, and writes given stream-json lines. No test calls the real Claude command.
- The run monitor test holds the fake at a known point: the fake writes the refusal line, then waits for a file that the test makes after it reads the state (the hold point). A delay is not a hold point.
- The window test uses `clock` and `windowMs`, not a wait of 5 minutes.
- A test of the stop checks that no process of the fake group stays (`process.kill(-pid, 0)` throws `ESRCH`), on a pass and on a fail. Each test kills its process group in `afterEach`.
- Each wait has its own limit, at least 3 times the expected time, and less than the test timeout.
- The driver tests of `--work` and `shot` use the current test session of `designer-driver` (`driver.ui.test.ts` for a real session, the unit tests for the resolve).
- Each new or changed test with real processes runs 5 times (3 plain, 2 with `under-load.mjs`) before the task review.

## The test guide

The results are the results after the change. Steps 1 to 6 are also automated tests (named in each step). The owner step needs the login of the owner and is the owner step of #2671.

1. `wishem-image-trial init /t/run --project /t/copy ...` with a fresh copy. Result: `/t/run/work/` exists, and `/t/run/private/designer-settings.json` has `defaultMode` `dontAsk` and the rules of D2 (`run.test.ts`).
2. `init` with a run folder inside the folder of the brief. Result: `init: the run folder must be outside <folder>`, exit code 1, no folder (`run.test.ts`).
3. `wishem-driver open /t/copy --work /t/run/work`, then `wishem-driver shot a.png --project /t/copy` from another folder. Result: `shot: /t/run/work/a.png` and a PNG file (`designer-driver` test of `shot`).
4. `wishem-image-trial pictures /t/run` with a copy whose pipeline has a stage with 2 output pictures in the hidden byte store. Result: `<work>/pictures/<slot>.png` and `<work>/pictures/<slot>/<n>-generate-1.png`, each a PNG file (`pictures.test.ts`).
5. `wishem-image-trial preflight /t/run` with the fake Claude command that gives a refused Read of `probe.png`. Result: `probe: fail: ...` and `preflight: fail`; then `designer /t/run` after `start` gives `designer: the run has no passing preflight; run preflight first.` (`preflight.test.ts`).
6. `wishem-image-trial designer /t/run` with a passing preflight and the fake Claude command that gives a refused Read of a PNG file. Result: exit code 4, `status` gives `ended: read-denied`, and no fake process stays (`designer.test.ts`).

Owner step (#2671, needs the real login): with the real login: steps 1 and 3, then `preflight`. Result: `preflight: pass`. Then add `Read(//<run>/work/**)` to the `deny` list of the settings file and run `preflight` again. Result: `preflight: fail`, with `probe`, `shot read`, and `picture copy` at `fail`.

## Owner decisions (recommendations)

These are open. The plan uses the recommendation of each. The lead records the answer of the owner.

1. **The window of the run monitor.** The issue says "in the first 5 minutes". Recommendation: a refusal after the window gives a line and no stop, so a late refusal does not end a long run. Option: stop at each refusal of a picture for the full run.
2. **A preflight before each run.** Recommendation: `designer` refuses a run with no passing preflight of the same settings file and model. Option: a warning only.
3. **The permission mode.** Recommendation: `dontAsk`. Option: `manual` (in print mode, a prompt is a refusal, so the two give the same result, but `dontAsk` says it in the settings).
4. **The cost of the preflight.** Recommendation: one call of the designer model for each preflight (about 5 Read calls and one word), with the login of the owner, not counted against the run, and one call of the cheapest model in Task 4.1 to take the refusal text.
5. **The setting sources of the designer agent.** Recommendation: none (`--setting-sources ""`), so only the settings file of the run applies. Option: the user settings of the operator too.

## Risks / Trade-offs

- [The text of a refusal changes in a new version of Claude Code] → The preflight check `private refused` uses the same classifier on a real refusal, so the preflight fails before the run.
- [The designer agent reads a picture through a shell command] → The settings allow no such command. `dontAsk` refuses it, and the designer agent sees the refusal.
- [The copy holds a picture that the designer agent must not see] → The copy is the project of the designer. The criteria and the brief are never in it (`init` checks it).
- [A deny rule of a short kit path matches a long unrelated path in a Bash rule (`*/k*`)] → `init` gives absolute paths; a refused shell command is visible in the transcript and counts for `scan`.
- [Claude Code names a scratchpad folder to the -p session, and the designer agent saves a file there] → The "Your files" rule; a Read there is refused, the run monitor ends the run in the first 5 minutes, and the transcript shows the path.
- [The window starts at the spawn, and the first minutes can be a long first answer] → The preflight proves the Read before the run, so the window is a second guard.

## Migration Plan

A run made before this change has no `work` key and no settings file. `designer`, `preflight`, and `pictures` refuse it with `<command>: the run has no work folder; make the run again with init.` The procedure makes a new run for trial 2.
