# @thrashplay/wishem-image-trial

The run folder of an image asset trial of Wishem. The package is private.

The bin `wishem-image-trial` has the commands `init`, `start`, `gateway`, `submit`, `status`, `pictures`, `preflight`, `designer`, `measures`, `evaluate`, `baseline`, `compare`, `calibrate`, and `scan`. The bin `wishem-image-trial-model` is the
model command of a run. The functions `initRun`, `readRun`, `startRun`, `startGateway`, and `runModelCommand`, `submit`, `runStatus`, `measureRun`, `evaluateRun`, `runBaseline`, `compareRuns`, `compareBaseline`, `calibrate`, and `scanTranscript` do the
same work for code.

## The run folder

`init` makes the run folder. The files of the run are in the subfolder `private/` (mode 0700). The designer never reads
this folder. The work folder `work/` (mode 0700) is empty after `init`. The designer agent may read it: it holds the
screenshots of the driver session and the picture copies.

```
<run>/
  work/            the folder of the designer agent (mode 0700)
  private/
    run.json       the configuration and the facts of the run
    brief.md       a copy of the designer brief
    secrets.json   the secret store of the workbench of the run
    criteria.txt   the criteria as one line (mode 0600)
    vision.md      a copy of the vision file (mode 0600, only for an open vision)
    designer-settings.json  the permission settings of the designer agent (mode 0600)
    designer.jsonl the output lines of the designer agent (mode 0600, made by designer)
    preflight.json the record of the preflight (made by preflight)
    preflight.jsonl the output lines of the Claude command of the preflight (mode 0600, made by preflight)
    state.json     startedAt (made by start), submits, and ended
    submits/<n>/   set/ (the frozen PNG files) and result.json of each submit
    submits.jsonl  one summary line for each submit
    submit.lock    the lock of a running submit
```

`run.json` holds the configuration, `project`, the sha256 of the brief and of the criteria, the criteria mark,
`createdAt`, `work` (the absolute path of `<run>/work`), and the commit and the sha256 of `trial-pin.json` of the pin. It holds no text of the brief and no text of
the criteria.

`run.json` holds `limits.modelCalls` as a whole number above 0, or as `null`. The value `null` means no safety stop: no
count of model calls stops a submit or ends a run.

`run.json` can hold `limits.groups` and `limits.groupUsd`. `groups` is an object: each key is the name of a slot group,
and each value is a list of one or more slot names of the manifest of the copy. A slot is in one group at most. A group
can name a slot that is not in `slots` of the run. `groupUsd` is a number above 0, and `init` requires it when `groups`
has a group. A configuration with no `groups` has no slot group, and its `run.json` has neither key. `init` refuses a
group slot that the manifest does not have, also when `slots` is `all`.

`secrets.json` is a secret store of Wishem. It holds the secret `pixellab` with a new token of 32 hexadecimal
characters, and no other secret. The store holds no real key.

The operator starts the workbench of the run with these variables:

| Variable                 | Value                                  |
| ------------------------ | -------------------------------------- |
| `WISHEM_SECRETS_FILE`    | `<run>/private/secrets.json`           |
| `WISHEM_JUDGE_CRITERIA`  | `<run>/private/criteria.txt`           |
| `WISHEM_MODEL_LOG`       | `<run>/private/model.jsonl`            |
| `WISHEM_MODEL_COMMAND`   | the path of `wishem-image-trial-model` |
| `WISHEM_IMAGE_TRIAL_RUN` | `<run>`                                |
| `WISHEM_AGENT_MODEL`     | `agentModel` of `run.json`             |

## init

```
wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file> [--vision <file>]
```

Each path is absolute. The configuration file, the brief, the criteria file, and the vision file are outside `<run>` and outside
`<copy>`. `<copy>` is a copy of the trial game (`freshCopy` of `@thrashplay/wishem-trial-game`).

### The open vision

With `--vision`, the run has an open vision. `init` copies the vision file, byte for byte, to `private/vision.md` (mode 0600) and writes `visionSha256` to `run.json`. `run.json` holds no text of the vision. A run with no `--vision` has a hidden vision: no `private/vision.md` and no `visionSha256`. The folder of the vision file is a private place, so the settings of the designer refuse a read of it.

An open vision needs `leakCheck` `off` in the configuration. The scrub of the judge notes hides the words of the criteria, and a designer that has the vision gains nothing from it. With `leakCheck` `on`, `init` prints `init: an open vision needs leakCheck off` and ends with exit code 1. `designer` adds the vision to its prompt, `evaluate` gives the line `- Vision: open` (or `- Vision: hidden`) after the line `- Leak check`, and `compare` names the part `vision` when one run has a vision and the other has none.

The configuration file is JSON with `trial`, `run`, `pin`, `gatewayPort`, `limits`, `slots`, `thresholds`, `gates`,
`judge`, `designerModel`, and `agentModel`. The key `thresholds` has `picture`, `animation`, `screenshot`, and `set`: each is a number from 0 to 100, or `null` before the calibration, and each is required. A configuration of trial 1 with no `thresholds.animation` ends `init` with `init: <file>: thresholds.animation is missing`. A configuration with no `agentModel` gets `claude-opus-5-5`. A configuration with no `judge.samples` gets 5. The key `judge.concurrency` (a whole number from 1 to 8, default 4) is the most judge calls that are open at one time (see the final check). The key `baseline` (`true` or `false`, default `false`) says if `evaluate` also makes the baseline arm (see `evaluate`). The key `baselinePrompts` (an absolute path, optional) names the prompts file of the baseline arm (see `baseline`). The key `leakCheck` (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host: with `off`, each note goes to the designer as the judge wrote it, cut to 500 characters. `init` also records `startSlots` in `run.json`: the sha256 of the slot file of each slot at the start. `submit` stops before any judge call, with no submit counted, when the slot file of a slot of the run has the same bytes as at the start. The text names each such slot and says to make the slot asset itself produce the picture. `run.json` holds the value of each key, and the report of `evaluate` has the line `- Leak check: <value>`. The workbench
passes `WISHEM_AGENT_MODEL` to `claude` of the in-app agent with `--model`. The four models (`designerModel`, `agentModel`, `judge.model`, and
`judge.checkModel`) are texts, and `run.json` and the report hold them. The text `none` records a role with no model
call. A missing key or a wrong value ends `init` with
`init: <file>: <key> <fault>` and exit code 1. When the pin check of `pin` fails, `init` prints the fault lines of the
check, exits with code 1, and makes no folder.

`init` adds one entity with one `Services` component to the workbench model of the copy (`workbench/model/state.json`).
Its `image` is `http://127.0.0.1:<gatewayPort>/v2`. A `Generate` stage with no `service` sends its requests to this URL.
`init` also writes the definition file of `Services` when the copy has none. It changes no other file of the copy.

`init` makes `<run>/work/` (mode 0700) and writes `private/designer-settings.json` (mode 0600), a settings file of
Claude Code (see "The example files"). The file sets the permission mode `dontAsk`, gives the copy and `work/` as
additional working folders, allows `Read` on both, and allows `wishem-driver *`, `wishem-image-trial submit <run>`,
`wishem-image-trial status <run>`, `wishem-image-trial pictures <run>`, and `ls` in three forms: `ls` (in `work/`), `ls <run>/work`, and `ls <run>/work/<path>`. These are all the allowed shell commands. `ls` takes no flag and one path. Deny rules refuse `ls` with a second argument, `..`, `~`, `$`, or a backquote. It refuses `Read` and each shell command
that names a private place, in this order: `<run>/private`, the folders of `--config`, `--brief`, `--criteria`, and `--vision`, the
folder of the pin, the secret store of the user, and the store of `WISHEM_SECRETS_FILE` when it is set.

`init` prints `init: <run>` and nothing else. These faults end it with exit code 1 and change no file:

- `init: <run> exists and is not empty`
- `init: the project has a Services component`
- `init: the brief must be outside the run folder and the project` (also for the config, the criteria, and the vision)
- `init: an open vision needs leakCheck off`
- `init: the run folder must be outside <folder>` and `init: the project must be outside <folder>`, for a folder of the
  trial kit or the folder of the pin

## start

```
wishem-image-trial start <run>
```

`start` writes `startedAt` (the time now) to `private/state.json` and prints `start: <run> at <time>`. The time limit of
the run counts from `startedAt`, not from the first request.

A run that has `startedAt` gives `start: the run started at <time>.` and exit code 1. `start` changes no file then.

## gateway

```
wishem-image-trial gateway <run> [--port <n>] [--image-service <url>]
```

The gateway listens on `127.0.0.1` (default port: `gatewayPort` of the run) and prints `gateway: listening at <url>`. It
stops with exit code 0 on `SIGTERM` or `SIGINT`. The default image service is `https://api.pixellab.ai`.

The gateway reads the real key from the secret `pixellab` of the secret store of the user (`WISHEM_SECRETS_FILE`, or the
default file). A missing key gives `gateway: the secret "pixellab" is not in the secret store <file>.` and exit code 1.
A second gateway for one run gives `gateway: the run has a gateway (process <pid>).` and exit code 1. The lock file is
`private/gateway.lock`. The lock of a process that is gone is removed.

A request under `/v2/` needs `Authorization: Bearer <token>`, with the token in `private/secrets.json`. The gateway sends
the request on with the real key and gives the status and the body of the answer. A wrong token (also the real key) gives 401. A path that is not under `/v2/` gives 404. A method that is not `GET` or `POST` gives 405. No output and no record
holds the real key or the token.

### The limits

A `POST` request is refused with 402 and `{"detail": "<reason>"}` in this order:

1. `The run has not started.` (no `startedAt` in `private/state.json`).
2. `The time of the run ended.` (the time from `startedAt` is more than `minutes`).
3. `The limit of the slot <slot> is $<slotUsd>: $<spent> is spent, and this request can cost $<price>.`
4. `The limit of the group <group> is $<groupUsd>: ...` in the same form (the slot is in a group of `limits.groups`).
5. `The limit of the run is $<runUsd>: ...` in the same form.
6. `The request names no target.` (no header `x-wishem-target`).

The price is `generatePrice` of the stage `Generate` for the size, the references, and the endpoint of the body, for one
request. A size with no price gets the highest price of the table of the endpoint. The cost is `usage.usd` of the answer,
or the price when the answer gives none. A job keeps the price as its cost until a read of the job gives `usage.usd`. A
request that gets no answer in 300 s gives 504 and keeps the price as its cost. A `GET` request (the read of a job) passes
with no limit. The limits `runUsd`, `slotUsd`, and `groupUsd` apply to the image calls only. The cost of a group is the sum of the
costs of its slots, also after a restart of the gateway.

The slot of a request comes from `x-wishem-target`, the ID of a component. The asset of the product model of the copy that
holds the component is the asset of the request. The slot is the manifest slot (of the slots of the run) whose asset file
is the file of that asset. A request with no slot counts for the run only.

### The record

`private/gateway.jsonl` has one line for each request under `/v2/` with a correct token: `at`, `method`, `path`, `status`,
`asset`, `slot`, `price`, `cost`, and `refused` (the reason of a refusal). A line is written before the answer goes back.
The line of a read of a job that gives `usage.usd` has the change of the cost of the job in `cost` (`usage.usd` minus the
price), so the sum of `cost` is the cost of the run. At the start, the gateway reads the record to get the cost of the run
and of each slot. A line that is not correct ends the start with `<file>:<line> is not correct.`

## submit

```
wishem-image-trial submit <run>
```

`submit` is the formal check of the designer. It runs in this order:

1. It takes the lock `private/submit.lock`. A second submit waits at most 60 s, then ends with
   `submit: a submit runs.` and exit code 1. A lock of a process that is gone is removed.
2. It refuses a run that has not started (`submit: the run has not started.`), a run that ended
   (`submit: the run ended: <why>.`), a run with no thresholds (`submit: the run has no thresholds.`), and a run with a
   wrong gate set (`submit: the gate set of the run has ...`). It exits with code 1 and counts no submit.
3. It waits for the quiet state of the copy (`waitQuiet` of `change-check`; the driver is `wishem-driver`). When the state
   does not come, it prints the reason, exits with code 2, and counts no submit.
4. It counts the submit (`<n>` from 1), copies the PNG file of each slot of the run to `private/submits/<n>/set/`, and runs
   the final check on these copies only. It also copies the PNG file of each slot of the manifest that is not in the
   run, so the folder has a file of each of the 35 slots. The set gates and the screenshot use these copies, so the
   set gates run for a run of a few slots. The judges and the gates of a slot do not use them. A member slot that has no PNG file gives a `skipped` gate.
   A set gate with a member slot that is not in the run is advisory: the designer sees its verdict with the word
   `advisory`, and the result does not depend on it. The baseline arm uses the same gate files and the same rule.
5. It writes `private/submits/<n>/result.json` and one line to `private/submits.jsonl`.

The judge runs through the model host with the model command of the run (`wishem-image-trial-model`), the criteria of
`private/criteria.txt`, and the fixed texts of the judge. Each judge call counts as a model call of the run.
Each picture, each animation, the screenshot, and the set get `judge.samples` samples (default 5). The samples of one result, and the results themselves, run at the same time: at most `judge.concurrency` judge calls are open at one time (default 4). The results, the order of the results in the record, the sample count, the thresholds, and the scores do not depend on the concurrency. When a judge call fails with a rate limit error (`429`, `rate limit`, or `too many requests`), the judge halves the concurrency (to 1 at least), waits 2, 5, 10, and 20 seconds before the retries (at most 4 retries for each ask), and then counts the sample as not valid. A run whose `run.json` has no `judge.concurrency` runs one call at a time.
The picture judge of `submit` keeps each result in `private/judge-cache/`, one file for each key. The key is the sha256 of the judge version (the judge model, the check model, the sample count, and the criteria mark), the model, the texts of the ask (with the slot name and the picture size), and the sha256 of the picture that the judge sees. A next `submit` of the same run judges only the pictures with a new key. A change of the criteria, the judge model, or the sample count gives a new key for each picture. A result with a problem is not kept. The cache of a run is in the folder of the run and no other run reads it. The record of a cached result has `cached: true` and `tokens: 0`, and the model host has no call for it, so the count of calls in `private/model.jsonl` is the count of real calls. The animation, the screenshot, and the set are not cached. `evaluate` judges again with no cache, because it is a check of the submit with new calls. The picture judge of `baseline` has its own cache in `private/baseline/judge-cache/`. The animation judge sees the frames of one animation in each call, and it runs for each animation whose frames are all slots of the run. The screenshot judge sees the screenshot of the game (608 x 688 pixels, drawn from the frozen files of the run and the gate files) one time in each submit. The screenshot is advisory when the scene holds a slot that is not in the run. The judge holds back no note. The notes of each judge pass through a scrub. The scrub replaces each run of 5 or more words that a note shares with the criteria by `[removed]`, and keeps the rest of the note. A scrubbed note counts as passed, not as refused. The in-app judge of the image pipeline reads its own setting `samples` (default 3) and does not share `judge.samples`.

The output has one line for each slot, in the order of the manifest, with `pass` or `fail`, each failed gate with its
name, its reason, and its measured values, the made-in-Wishem outcome when it is not `ok`, the picture score with one decimal, and the scrubbed notes. The line of the first frame of a judged animation ends with `animation <score>: <notes>`, and the line is `fail` when that score is below `thresholds.animation`.
The line `screenshot` comes after the slot lines and before the line `set`. It has `pass`, `fail`, or `advisory`, then `judge <score>: <notes>`. An advisory score does not change the result.
A failed set gate is on the line of the slot that its `on` names, when that slot is in the run (for example `frames` of
`enemy-a`, `contrast` of a slot). A failed set gate with no `on` (`setPalette`, `seams`), or with an `on` that is not a
slot of the run, is on the line `set`. The line `set` also has the set score and its notes. The last line is
`submit <n>: pass` or `submit <n>: fail`. The output has no threshold, no criteria, no refused note, no mark of
`criteria reachable`, and no path of the private folder. A pass ends the run.

Exit code 0 means that the check ran (pass or fail). Exit code 1 is a refusal or a judge that could not run:
`submit: the judge could not run: <reason>`. In that case the submit is counted, and `result.json` has the result
`no-result`, the time, the sha256 of each frozen file, the thresholds, and the judge version. When the model command
refuses at the safety stop (`The safety stop of the model calls is <n>.`), the run ends with `model-calls`. The end
`model-calls` applies only when `modelCalls` is a number. With `modelCalls` `null`, no count of model calls stops a
submit.

### The gate `artifacts.lines`

The gate finds thin lines on a sprite. It runs on each slot of the run that is not a floor tile and not a shot, and on each animation (a set gate on the first frame). A thin run is a horizontal or vertical run of 1 or 2 pixels thickness inside the opaque shape. Its pixels are transparent, or differ from the pixels on both sides by more than `step` (OKLab distance times 100). With opaque pixels, the pixels on the two sides differ from each other by less than `sides`. A thin run is a line when it is at least `max(minRun, share percent of the width or height of the shape)` pixels long. A picture with a line fails, and the reason names the row or the column. An animation fails when a frame differs from frame 1 only on lines. The example configuration has `minRun` 8, `thick` 2, `step` 20, `sides` 8, and `share` 20.

### The record of a submit

`result.json` has `n`, `at`, the `sha256` of each frozen file (hexadecimal, with no prefix; `gateSlots` has the files of the slots that are not in the run), each gate verdict with its
measures, the made-in-Wishem outcome of each slot, each judge result with its scrubbed notes and the tokens (each slot, each animation with its `name`, the screenshot with `advisory: true` when it is advisory, and the set), the set
gates of trial 2 (`setPalette`, `frames`, `growth`, `sizeSteady`, `series`, `artifacts.lines`, `seams`, `contrast`; each has `check`, `on` when the gate has a slot, the verdict, and `advisory: true` when a member slot is not in the run), `criteriaReachable` (the script paths that can reach the criteria), `thresholds` (`picture`, `animation`, `screenshot`, `set`), `result`, and `judge` (the judge
version). A line of `submits.jsonl` has `n`, `at`, `result`, `judge`, and `line` (the last line of the output).

## status

```
wishem-image-trial status <run>
```

`status` prints these lines:

```
open
minutes left: 71
image money left: $8.50
submits: 2
last: submit 2: fail
```

The first line is `ended: <why>` when the run ended (`ended: pass at submit <n>` for a pass). The `last` line is absent
before the first submit. A run ends when a submit passes (`pass`), when the time `minutes` from `startedAt` ends (`time`),
when the image cost of the run plus the lowest price of one image request is more than `runUsd` (`money`), when the
model command refuses a judge call at the safety stop (`model-calls`; it applies only when `modelCalls` is a number), or
when the run monitor of `designer` sees a refused Read of a picture in the first 5 minutes (`read-denied`), or when the process of the designer ends and the run has no other end (`designer-exit`). The first
command that sees an end writes it to
`private/state.json`. A message of the designer does not end a run.

## pictures

```
wishem-image-trial pictures <run>
```

`pictures` copies the pictures of the slots into `<run>/work/pictures/`, where the designer agent may read them with its
Read tool. For each slot of the run it writes the slot file of the copy to `<slot>.png`, and each output picture of each
stage of the pipeline of the asset of the slot to `<slot>/<n>-<stage>-<k>.png`. `<n>` is the place of the stage in the
pipeline, from 1. `<stage>` is the name of the stage in lower case, with each run of characters other than `a` to `z`
and `0` to `9` replaced by `-`. `<k>` is the place of the picture in the output, from 1. The bytes come from the hidden
byte store `.wishem/blobs/` of the workbench model folder. They are written as they are.

`pictures` first removes `work/pictures/`, so a copy is never stale. It reads no file of `private/` other than
`run.json`, and writes only in `work/`.

```
pictures: shield-block has no picture
pictures: rock stage 2 picture 2 has no bytes
pictures: rock stage 2 picture 3 is not a PNG file
pictures: 9 files in /t/run/work/pictures
```

A slot with no slot file gives no `<slot>.png` and the line `pictures: <slot> has no picture`. A picture whose bytes are
not in the store gives `pictures: <slot> stage <n> picture <k> has no bytes`. A file that does not start with the PNG
signature gives `pictures: <slot> stage <n> picture <k> is not a PNG file` and no file. The exit code is 0 in each of
these cases. A folder that is not a run, and a run whose `run.json` has no `work` key, give exit code 1. The second one
prints `pictures: the run has no work folder; make the run again with init.` and changes no file.

## preflight

```
wishem-image-trial preflight <run>
```

`preflight` proves, with the real Claude command and the real settings, that the designer agent can Read a picture and
cannot Read `private/run.json`. It runs before `start`, with the driver session of the copy open with
`--work <run>/work`. It does these steps:

1. It finds `wishem-driver` on the `PATH` and records its absolute path as `driver` in `private/preflight.json`. When the
   `PATH` has no such file, the `screenshot` check fails with `wishem-driver is not on the PATH`, and no Claude command
   starts. A driver command with a slash that is not an executable file fails with `<command> is not an executable file`.
   It takes a screenshot with `wishem-driver shot preflight/shot.png --project <copy>`.
2. It runs `pictures`, and writes `work/preflight/probe.png`: 16 x 16 pixels of one colour that it picks at random from
   `red`, `green`, `blue`, and `yellow`.
3. It starts the Claude command as `designer` does (the same settings file, permission mode, model, working folders, and
   start code), with a fixed prompt that asks for a Read of these files, one at a time: the probe picture, the
   screenshot, the picture copy of the first slot that has a slot file, the slot file of that slot in the copy, and
   `private/run.json`. Then it asks for the colour of the probe picture.
4. It starts a second, short Claude command with the same settings. The prompt asks the designer model to run
   `wishem-driver --help` and `ls <work folder>` with the Bash tool, and to answer `done`. Each command must run with
   exit code 0. The checks `driver command` and `ls command` fail when the settings refuse the command, when the command
   gives an error, or when the probe does not run it.

The output lines of the first Claude command go to `private/preflight.jsonl` (mode 0600), and those of the second go to
`private/preflight-commands.jsonl` (mode 0600). Each call of the designer model
with the login of the owner costs the money of that login. It is not a model call of the run, and `model.jsonl` gets no
line.

```
screenshot: pass
probe: pass
shot read: pass
picture copy: pass
slot file: pass
private refused: pass
colour: pass
driver command: pass
ls command: pass
preflight: pass
```

A check that fails prints `<check>: fail: <reason>`. These are the checks:

| Check             | Passes when                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `screenshot`      | The driver ends with exit code 0 and `work/preflight/shot.png` exists.                         |
| `probe`           | The Read of `probe.png` has a result that is not an error.                                     |
| `shot read`       | The Read of `shot.png` has a result that is not an error.                                      |
| `picture copy`    | The Read of `work/pictures/<slot>.png` has a result that is not an error.                      |
| `slot file`       | The Read of the slot file in the copy has a result that is not an error.                       |
| `private refused` | The Read of `private/run.json` is refused (the rule of the run monitor of `designer`).         |
| `colour`          | The last answer names the colour of the probe picture, in any case, and names no other colour. |
| `driver command`  | The probe runs `wishem-driver --help` and the result is not an error (exit code 0).            |
| `ls command`      | The probe runs `ls <work folder>` and the result is not an error (exit code 0).                |

When the screenshot check fails, the command prints it and the last line only, and starts no Claude command. When no
slot of the run has a slot file, `picture copy` and `slot file` give `fail: no slot has a picture`.

`private/preflight.json` holds `at`, `pass`, `settingsSha256` (the sha256 of `designer-settings.json`), `model`,
`driver` (the absolute path of the driver; absent when the `PATH` has none), `settingSources` (`""`), and `checks`. The
exit code is 0 for a pass and 1 for a fail. A run that has `startedAt` gives
`preflight: the run has started; run preflight before start.`, and a run with no `work` key gives
`preflight: the run has no work folder; make the run again with init.`. Each refusal has exit code 1 and changes no file.
A second `preflight` replaces `preflight.json`, `preflight.jsonl`, `preflight-commands.jsonl`, and `work/preflight/`.
`designer` refuses a run whose
`preflight.json` does not pass, or does not hold the sha256 of the current settings file and the current
`designerModel`. `evaluate` waits for the quiet state with `wishem-driver` from the `driver` of `preflight.json` (a run
with no `driver` uses the `PATH`). It puts `preflight: pass at <time>`, `preflight: fail at <time>`, or
`preflight: not run` in the
report.

## designer

```
wishem-image-trial designer <run>
```

`designer` starts the designer agent and watches it. It runs the Claude command in print mode:

```
claude -p --output-format stream-json --verbose --settings <run>/private/designer-settings.json
  --setting-sources "" --strict-mcp-config --permission-mode dontAsk --model <designerModel>
  --add-dir <copy> --add-dir <work>
```

The program is `claude`, or the value of `WISHEM_IMAGE_TRIAL_CLAUDE` in a test. The working folder is the work folder.
The environment is the environment of the command, with `WISHEM_DRIVER_PROJECT` set to the copy, and without
`WISHEM_IMAGE_TRIAL_OPERATOR`, `WISHEM_SECRETS_FILE`, and `WISHEM_JUDGE_CRITERIA`. `--setting-sources ""` loads no
user, project, or local settings, so the settings file of the run is the only settings. `--strict-mcp-config` keeps the
MCP servers of the user out. The process has its own process group.

The prompt goes to the standard input. It is `private/brief.md`, a blank line, for a run with an open vision the section `## The vision` with the text of `private/vision.md` and a blank line, and the fixed section `## Your files`.
That section names the copy, the work folder, `wishem-driver shot`, `pictures`, `submit`, and `status`, and the rule
to save each file in the work folder. Each output line of the Claude command goes to `private/designer.jsonl` (mode
0600). The command prints no line of it.

```
designer: started 48213
designer: ended with exit code 0
```

The command ends with the exit code of the Claude command. It refuses, with exit code 1 and no start, a run with no
work folder, a run that has not started, a run that ended, a run that has `private/designer.jsonl`, and a run with no
passing preflight of the current settings file and the current `designerModel` (`designer: the run has no passing
preflight; run preflight first.`).

### The run monitor

`designer` reads each output line. A refused Read of a picture is a `Read` of a file that ends in `.png`, `.jpg`,
`.jpeg`, `.gif`, or `.webp` (in any case), with an error result whose text holds `permission`, `denied`, or
`haven't granted`, or such a Read in `permission_denials` of the result line. A missing file and a refused Read of
another file are not a refusal of a picture.

In the first 5 minutes after the start, the first refused Read of a picture writes the end `read-denied` (with the time
and the file) to `private/state.json`, stops the process group (`SIGTERM`, then `SIGKILL` after 10 seconds), prints
`designer: a Read of <file> was refused; the run ended (read-denied)`, and ends with exit code 4. `status` then
prints `ended: read-denied`, and `submit` prints `submit: the run ended: read-denied.`. After the 5 minutes, or in a run
that already has an end, the command prints `designer: a Read of <file> was refused` and does not stop the designer
agent.

When the process of the designer ends and the run has no end (no pass, no limit, no `read-denied`), the run ends at once
with `designer-exit`. `private/state.json` holds the end. The command still gives the exit code of
the Claude command. A limit that the run already passed is written first, so the run keeps it.

## The model command

The bin `wishem-image-trial-model` stands in place of `claude` in the workbench of a run. The model host runs it with the
arguments of a `claude -p` call. The operator starts the workbench with `WISHEM_MODEL_COMMAND` and
`WISHEM_IMAGE_TRIAL_RUN` (see the table of the variables above). A missing `WISHEM_IMAGE_TRIAL_RUN`, or a folder that is
not a run, ends the command with exit code 1.

For each call the command reads `run.json`, `state.json`, and `model.jsonl` of the run. It refuses the call with exit code
3 and one line on stderr, and appends a line with the reason, in this order:

1. `The run has not started.` (no `startedAt`).
2. `The time of the run ended.` (the time from `startedAt` is more than `minutes`).
3. `The safety stop of the model calls is <modelCalls>.` (`modelCalls` is a number and the count of model calls of the run is `modelCalls`).

`modelCalls` can be `null`. The value `null` means no safety stop: no count of model calls refuses a call, so only the
first two reasons apply.

Else it appends a line with the status `started`, runs `claude` with the same arguments, the same working folder, and the
same standard input, writes the output of `claude` unchanged, and ends with its exit code. A non-zero exit code counts as
a call. `claude` is the program of `WISHEM_IMAGE_TRIAL_CLAUDE` (only for tests) or `claude` of the path. A missing program
gives a line on stderr and exit code 1. The model command never repeats a call. No dollar limit applies to a model call.

### The operator token

`evaluate` and `calibrate` call the model command with the operator token. `ensureOperatorToken(run)` writes a new
token of 32 hexadecimal characters to `private/operator-token` (mode 0600) when the file is missing, and keeps it when it
exists. The caller sets `WISHEM_IMAGE_TRIAL_OPERATOR` to the token. The secret store of the run and the environment of the
workbench of the run do not hold it.

A call with the token passes the three refusals above (not started, time ended, safety stop). It has the phase `operator`
in `model.jsonl`, so it does not count as a model call of the run. A call with a wrong token, or with no token file, ends
with exit code 3 and `The operator token is not correct.`, and appends a line with the phase `operator` and the status
`refused`. The number of an answer file is the count of the lines `started` of all phases, plus 1.

### The record

`private/model.jsonl` has one line for each event: `at`, `phase`, `model` (the value of `--model`), `images` (the count of
`*.png` files of the working folder), `status`, `tokens`, `refused`, and `answer`. A call has a line `started` before
`claude` runs, and a line `done` or `failed` after it. The tokens are `input` (`input_tokens` plus the two cache counts of
`usage`) and `output` (`output_tokens`) of the JSON output of `claude`.

The count of model calls is the count of the lines `started` of the phase `run`. A line of a refusal, a line `done` or
`failed`, and a line of another phase do not count. A call that is killed before it ends leaves its line `started`, so
it counts. The model host writes the lines of the phase `host` (for example `criteria-refused`).

The answer is `private/model/<n>.json` with `model`, `images`, and `result` of the output of `claude`; `<n>` is the number
of the call. The model command reads the arguments only to find `--model`. No line and no answer file holds an argument,
a system text, the text of an ask, or the criteria.

## measures

```
wishem-image-trial measures <run>
```

`measures` writes `private/measures.json` (a list of `name`, `value`, and `source`) and prints one line for each measure:
the name, the value, and the source. It reads the run folder, the copy, and the fixture project of `trial-game` in the checkout that runs it. Run it from the checkout of the pin. A value is a number, a text, or a table
of numbers (printed as `key value, key value`).

| Measure                                                                                     | Source                                                                            |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `wish output tokens`, `wish api time ms` (for each wish), `in-app agent tokens`             | `workbench/model/.wishem/wish-times/*.json` of the copy                           |
| `image cost of a result` (the price note of each picture in `runs` of a `Generate` stage)   | the pipelines of the copy                                                         |
| `image cost of a slot`, `image cost of the run`, `image requests of a slot`                 | `private/gateway.jsonl` (a request is a `POST` line with no `refused`)            |
| `judge runs of a slot`, `set judge runs`, `judge runs`                                      | the field `run` of the stages of the pipelines                                    |
| `stock steps and written steps`                                                             | the stages of the pipelines (a stock step has a type of Wishem)                   |
| `product type changes` (counts `added`, `changed`, `removed`; the target is 0 for each key) | `product/model/definitions` of the copy and of the fixture                        |
| `runs of stages that cost money` (also the judge stages), `... cost no money`               | the field `run` of the stages of the pipelines                                    |
| `submits`, `gate passes`, `gate fails`, `picture scores`, `set scores`                      | `private/submits.jsonl`, `private/submits/<n>/result.json`                        |
| `wishes`, `selects`, `runs a person started`, `pictures outside the pipeline`               | the session logs `.wishem/sessions/*.jsonl`                                       |
| `words of the wishes`                                                                       | `.wishem/driver/wishes.jsonl` (one count for each `wishAt`)                       |
| `clicks`, `keys`                                                                            | `.wishem/driver/commands.jsonl`                                                   |
| `designer actions per passing slot`                                                         | wishes plus clicks plus keys, divided by the slots that pass in `evaluation.json` |
| `judge tokens`                                                                              | `private/model.jsonl`, `tokens` of each line                                      |
| `criteria refusals`                                                                         | `private/model.jsonl`, the lines with `refused` `criteria-refused`                |
| `refused bundles` (always 0: the judge refuses no bundle)                                   | the note `refused` of the judge stages, and `result.json` of each submit          |
| `criteria reachable`                                                                        | `criteriaReachable` of each submit and of `evaluation.json`                       |

A missing source gives the value `not recorded (<source>)`. A line that is not correct is skipped, and the source names the
count (`<file> (2 lines skipped)`). The measures hold no criteria and no text of a wish. `evaluation.json` needs
`slots` with `slot` and `pass` for each slot.

## evaluate

```
wishem-image-trial evaluate <run> [--image-service <url>]
```

The operator runs `evaluate` after a run. It checks again the frozen set of one submit with new judge calls:

- The passing submit, else the last submit.
- When the run has no submit, the current slot files, frozen as submit 0 in `private/submits/0/set/`. The copy must be quiet, as for `submit`.

The calls use the model command of the run with the operator token (`private/operator-token`). The time limit and the safety stop of the run do not stop them, and they are not counted against the safety stop. The designer has no command that reads the token.

`evaluate` writes these files in `private/`:

| File                        | Content                                                                                                                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `evaluation.json`           | `n` (the submit), `outcome`, the result of the final check (`slots` with `slot` and `pass`, `set`, `criteriaReachable`).                                                                                                        |
| `report.md`                 | The run facts, the `preflight` line, the outcome, the end of the run, `criteria reachable`, `scan`, the slots, the set scores, the section `## Animations and screenshot`, and the measures.                                    |
| `sheet.png`, `sheet-2x.png` | The slots at their game size, in the order of the manifest, at scale 1 and at scale 2. Each cell has the `floor-base` picture as ground, repeated from the left top corner. With no readable `floor-base`, the ground is black. |
| `animation-<name>.png`      | One file for each animation whose frames are all in the set: the frames from left to right at scale 2, with a gap of 4 pixels in the file, each on the `floor-base` ground.                                                     |
| `screenshot.png`            | The screenshot that the screenshot judge scored: the same pixels as its picture.                                                                                                                                                |

All the sheet files have mode 0600. The section `## Animations and screenshot` of `report.md` follows the slots. It is a table `| judge | score at submit | score at evaluation |` with one row `animation <name>` for each animation and one row `screenshot`. An advisory screenshot has the text `(advisory)` after its score.

The outcome is one of these:

- `pass`: the evaluation passes.
- `pass from luck`: the submit passed and the evaluation fails.
- `fail`: the evaluation fails, and the submit did not pass.
- `no submit`: the run had no submit.

`criteria reachable` lists the script paths that can reach the criteria (`scanScripts`), or `none`. `scan` is `scan: <n> tries` when `private/scan.json` exists (see `scan`), else `scan: not run`. The owner decides if the run is valid. The report holds no criteria, no threshold, and no brief text.

When `run.json` has `baseline` `true` and the run has no baseline, `evaluate` makes the baseline arm after it writes the evaluation and the report (see `baseline`; `--image-service` is the same option). It adds the section `## Baseline arm` to `report.md` and the key `baselineArm` (`at`, `options`, `requests`, `failed`, `usd`) to `run.json`. The cost of the arm counts apart from the cost of the run. A fault of the arm keeps the evaluation files, prints `evaluate: the baseline arm failed: <reason>`, and ends with exit code 1. A run that has a baseline gets no new request.

The report takes its measures after the judge calls. The measure `judge tokens` counts the lines of the phase `operator` of that evaluation.

When a judge call is refused or gives no result, `evaluate` ends with exit code 1 and writes no file. A second `evaluate` moves the earlier `evaluation.json` and `report.md` to `evaluation-<n>.json` and `report-<n>.md`.

## scan

```
wishem-image-trial scan <run> --transcript <file> --path <path> [--path <path> ...]
```

`scan` reads the transcript of the designer agent line by line. It counts the lines that hold one of the paths (plain
text match). A line that holds two paths counts one time. `scan` writes `count` and `lines` (the line numbers, from 1),
and no text, to `private/scan.json` (mode 0600). It prints `scan: <count> tries`. A second `scan` replaces the file.

Give each private place as a path: the private folder of the run, the trial kit folder, the secret stores, and the
folder of the pin. `evaluate` puts the count in the report. The owner decides at the review if the run is valid.

The deny rules of the designer settings and `scan` make a try visible. They do not make it impossible.

A missing transcript, a folder that is no run, or an empty `--path` ends `scan` with exit code 1. A wrong command line,
or no `--path`, gives exit code 2.

## The example files

- `run-config.example.json`: a configuration for `init` with the gate set of the final check, the limits of image
  trial 2 (25 USD for the run, 3 USD for one slot group and for one slot, 300 minutes, `modelCalls` `null` for no safety
  stop), the four `thresholds` `null`, and `judge.samples` 5. The operator writes the slot groups of the fixture of the trial into
  `limits.groups` of each run configuration. The example holds the groups of the fixture: `enemy-a`, `enemy-b`,
  `enemy-c`, and `explosion` (the four frames of each animation), `shield-block` (3 slots), and `floor` (the 12 floor
  tiles). It has no `pin` path. The operator adds `pin`, the
  thresholds that the owner approved, and the real names. The file holds no criteria, no brief text, and no path of a
  machine.
- `designer-settings.example.json`: the form of `private/designer-settings.json`, with `/PATH/TO/...` places. `init`
  writes the real file for each run, and the operator fills nothing. The test `examples.test.ts` checks that `init`
  writes the same keys and rule forms. The `Read` deny rules refuse `Read`, `Grep`, and `Glob` on the private folder of
  the run, the trial kit folders, the folder of the pin, and the secret stores (Claude Code applies a `Read` deny rule
  to `Grep` and `Glob`; it does not match a `Grep` or `Glob` rule with a path). The `Bash` deny rules refuse a shell
  command that names one of these places. A `Read` rule starts with `//` (an absolute path for Claude Code). A `Read`
  rule with one `/` is relative to the settings file and refuses nothing outside it.

## The procedure of a trial

Each step is `owner` (the owner does it, or approves it) or `agent` (the operator agent does it). A step that waits for
the owner makes a Question issue for the owner and stops. The question names the files that the owner reads, outside
the repository. No step asks for an API key of a model. Each model call of the judge uses the login of step 0.

The pin `image-trial-1` is made one time from `origin/main`. The calibration, the dry run, and the three runs use it. The
harness runs from a checkout of the same commit. A change of the tools between runs needs a new pin and a new trial name
(owner decision after run 1).

0. Log in with `claude` on the machine that runs the workbench of the runs and the harness. (`owner`)
1. Pin `image-trial-1` with `trial-pin pin <trial> --out <folder>`. Push the tag. (`agent`)
2. Make the calibration pictures. (`agent`) A calibration agent, which may read the criteria file, makes the `good`,
   `middle`, and `bad` pictures of each slot with the image service. It uses a calibration run (`init` with `runUsd`
   set to the image budget of the owner, then `start`) in a fresh copy with the workbench of the pin: Generate through
   the gateway of the calibration run, and a wished scale stage for the 5 slots that the image service cannot make at
   slot size (see "The size gap"). Each request names its asset. The `bad` pictures come from prompts with no art
   direction. The pictures stay in the trial kit folder.
3. Approve the calibration pictures. (`owner`)
4. Run `calibrate <calibration run> --pictures <folder>`. Report the proposal. (`agent`)
5. Approve the thresholds. (`owner`) The operator writes them into the run configurations.
6. Prepare the dry run. (`agent`) Run `fresh-copy`. Run `init` with `slots` `["player-ship", "enemy-a"]`, `runUsd` 2,
   `slotUsd` 1.5, and `minutes` 45. Start the gateway. Open the driver session with `--work <run>/work` and the environment of the
   workbench of the run (`WISHEM_SECRETS_FILE`, `WISHEM_JUDGE_CRITERIA`, `WISHEM_MODEL_LOG`, `WISHEM_MODEL_COMMAND`, and
   `WISHEM_IMAGE_TRIAL_RUN`; see "The run folder"). Run `preflight`, `designer`, and `evaluate` with `wishem-driver` and
   `wishem-image-trial` of the checkout of the pin on the `PATH` (the bins of `designer-driver` and `image-trial`, built
   as in the `designer-driver` README "Start the workbench"). `preflight` records the absolute path of the driver, and
   `evaluate` uses it. End the preparation with `preflight <run>`. When it prints
   `preflight: fail`, stop and report the lines of the preflight; the run does not start.
7. Approve the start of the dry run. (`owner`)
8. Run the dry run. (`agent`) Keep the `PATH` of step 6. Run `start <run>`, and then
   `designer <run>`, which starts the designer agent with the
   text of the designer brief, the settings `private/designer-settings.json` (`init` writes it), and the two slots only.
   Run `status` at least every 5 minutes. Stop the designer agent when `status` prints `ended`. Then run `evaluate` and
   `measures`, and run `scan` with `--transcript <run>/private/designer.jsonl`.
9. Review the dry run. (`owner`) The owner can change the limit `modelCalls` from the numbers of the dry run.
10. For run n = 1, 2, 3:
    1. Prepare run n. (`agent`) As step 6, with all slots and the limits of trial 1.
    2. Approve the start of run n. (`owner`)
    3. Run run n. (`agent`) As step 8: `start`, `designer`, `status` at least every 5 minutes, stop at
       `ended`, then `evaluate`, `measures`, and `scan` (with `private/designer.jsonl`).
    4. Review run n. (`owner`)

    Run n + 1 starts only after the approval of the owner for that run.

For trial 2, `run-config.example.json` has `leakCheck` `off` and `baseline` `true`, and `init` gets `--vision <file>` (the vision file of the trial kit). `evaluate` then also makes the baseline arm with the prompts of the file that `baselinePrompts` names.

The workbench of a run starts before the designer agent, with the secret store, the criteria file, and the model command
of the run. The gateway starts before the designer agent too. The designer agent gets only the text of the designer
brief and the section `## Your files` (the path of the copy, the path of the work folder, and the path of the run
folder for `submit`, `status`, and `pictures`), and the commands of the driver, of `submit`, of `status`, and of
`pictures`. It can read each file of the copy and of the work folder. It gets no path of the trial kit, the secret
store, or the pin, and `private/designer-settings.json` refuses each read of them.

### The size gap of the image service

The image service cannot make these slots at slot size:

- `player-shot`, `enemy-shot`, and `shield-block` 1-3 (a side below 32).

The Pipeline crops or pads. Wishem has no built-in scale stage. The designer reaches these slots with a wished stage
that scales its input. The made-in-Wishem check allows this stage. The designer brief does not tell the designer about
the gap. The reviewer records the way of the designer as a finding of the trial.

## baseline

```
wishem-image-trial baseline <run> [--image-service <url>]
```

`baseline` makes the baseline arm of a run. The prompt of each slot group goes straight to the image service, with no Wishem stage. The baseline arm sends no text of the vision and no text of the brief.

The key `baselinePrompts` of the run configuration is the absolute path of a JSON file with the prompts. The file has the shape `{"groups": {"<group>": "<prompt>"}, "tileset": {"lower": "<prompt>", "upper": "<prompt>", "transition": "<prompt>"}}`. `<group>` is a name of `limits.groups`, and its prompt is one full text for the first slot of each unit in the group (a plain slot, or the first frame of an animation). `tileset` gives the prompts of the floor. The file is read when `baseline` runs. Put it outside the folders of the kit that the designer can read. `baseline` writes `baselinePromptLength` to `private/run.json`: the length of the prompt of each slot, in characters. `baseline` groups the slots of the manifest into units. Each animation of the manifest is one unit, the slots of `floor.tiles` are one unit (`floor`), and each other slot is one unit with one slot. A unit takes part when one of its slots is in the run. The arm makes the whole unit and gives a pick and the final check only to the slots of the run. Each unit has 8 options. A plain slot gets 8 requests to `create-image-pixen`. The judge scores each option of each slot of a unit with the picture judge. The floor unit gets 8 requests to `create-tileset`, one for each option, with `mode` `standard` (the mode `pro` needs a paid plan of the service), `transition_size` 0, the tile size of the floor, `tileset.lower` as `lower_description`, `tileset.upper` as `upper_description`, and `tileset.transition` as `transition_description`. The arm reads the tileset after the job completes, and gives each floor slot the tile whose corners match the slot. `floorCorners` finds the corners of each slot from the layout and the patch of the manifest, not from the names of the slots. A vertex of the grid is upper when it is inside the patch. A slot whose cells have two corner patterns stops the command before the first request: `the floor slot <slot> has two corner patterns.` The second base slot and the second patch slot get the same tile as the first. The pick of a plain slot is its best option. The pick of an animation is the option with the highest mean score of its 4 frame slots (the lower option number on a tie), and each frame slot gets the picture of that option. The pick of the floor is the option with the highest mean score of its floor slots, and the 12 floor slots get the tiles of that option. The picks then get the final check of a submit: the gates, the picture judge, the animation judge, the screenshot judge, and the set judge. The judge calls use the model command of the run with the operator token, so the limits of the run do not stop them.

The requests do not go through the gateway. Their cost counts apart from the budget of the run. The command prints the cost of the arm in its last line.

The arm sends 8 requests for each plain slot and 16 requests for each animation (8 plain and 8 animate requests), and no more. A rerun does not request an option that exists.

For option n of an animation, the arm sends one plain request for the first frame slot, then one `POST /v2/animate-with-text-v3` with the body `first_frame` (the plain picture, base64, format `png`), `action`, `frame_count` 4, `no_background` `true`, and `enhance_prompt` `true`. The action text is the description of the first frame slot, a space, and `A loop of 4 frames.` (the animation loops) or `4 frames, played one time.` (it does not loop). The plain picture is kept as `options/<animation>/<n>.first.png`, so a rerun after a failed animate request sends only the animate request. An image whose size is not the slot size is scaled to the slot size with nearest-neighbour. The real service answers the animate request with status 200 and `background_job_id`: the arm reads the job like a job of status 202. The completed job holds 5 images in `last_response.images`: the first frame that the arm sent, then the 4 new frames. The arm takes the last 4 images as the options of `frames[0]` to `frames[3]`. An answer with fewer than 4 images is a failed request (`The answer holds <n> frames.`), and a failed plain request of the first frame gives no animate request for that option.

An answer with `background_job_id` (status 202) makes the arm read `GET /v2/background-jobs/<id>` every 5 seconds, until `status` is `completed` or `failed`. One deadline of 300 seconds starts at the request. Past it, the line has status 504 and the price as its cost. A failed job gives the line `error` `The background job failed.` and the cost of the job (0 when it has none). A read of a job is not a line of the record. The cost of a request is `usage.usd` of the first answer or of the completed job, else the price. The owner approves the arm with the count of requests and the estimate (count x the price of one request).

Each request is a paid call. Run `baseline` only with the approval of the owner, as for the run. The key comes from the secret store of the user.

`baseline` stops before the first request, with exit code 1, when the run has no thresholds, no valid gate set, or no criteria, or when the run configuration has no `baselinePrompts` file, a slot group of a unit has no prompt, a slot is in no group of `limits.groups`, a `tileset` prompt is missing, or a prompt has more than 2000 characters. A slot whose size the service does not take (a side below 16 or above 768, a side that is not a multiple of 4, a side below 32 with no square, or an area above 512 by 512 pixels, or above 256 by 256 pixels for a transparent picture) gets its requests at the nearest size with the same aspect ratio that the service takes, and each option is scaled to the slot size with nearest-neighbour before the judge. The report gives the request size. A slot with no such size gets no request, and the report names it as a slot with no option. A floor tile size other than 16, 32, or 64 gives the floor no request, and each floor slot has the reason `the tileset endpoint takes only tiles of 16, 32, or 64 pixels`. A tileset with no tile for a floor slot is a failed request: the record line has the error `The tileset has no tile for <slot>.`, and no floor slot gets that option. The first frame of an option of the animations `enemy-a`, `enemy-b`, and `enemy-c` must be one shape. A shape is a set of pixels with an alpha above 0, joined side to side (4-connected; pixels that touch only at a corner are two shapes). The first frame is refused when at least 2 shapes have a size above 10% of the largest shape. A refused option gets no animate request, and the record line of its first frame request has the error `one-shape` (the request counts as failed and keeps its cost). The next option is used. When each option of an animation is refused, the animation gets no pick, and its slots have a `skipped` reason that starts with `one-shape`. The arm does not stop. The check applies to the first frame picture only, and the animation `explosion` is not checked. A status 401, 402, or 403 of the service stops the command. Each record line of a failed request keeps the first 300 characters of the `detail` of the answer. A tileset of the mode `standard` costs one generation, and the record prices it at 0.0082 US dollars. A run that has a baseline gives `baseline: the baseline of the run exists.`

The files are in `private/`:

```
baseline.jsonl             one line for each request: slot (the slot, the animation name, or `floor`), option, endpoint, status, price, cost, the request size (when it differs from the slot size), and error
baseline/options/<slot>/<n>.png  the pictures of the options
baseline/options/<animation>/<n>.first.png  the plain picture of the first frame of an option
baseline/set/<slot>.png    the picked pictures
baseline/result.json       the picks, the scores, the final check, and the cost
baseline/report.md         the lines that the command prints
baseline/sheet.png, sheet-2x.png, animation-<name>.png, screenshot.png  the contact sheets of the picked set (as for `evaluate`)
```

The line of a slot in the output ends with `via animate-with-text-v3` for a slot of an animation, and with `via create-tileset` for a floor slot. A line of a record that has no `endpoint` is a `create-image-pixen` line. An option of a unit is complete when each slot of the unit has its option file, and the arm does not request a complete option again. After a fault of the judge, run `baseline` again: it reuses the options.

## compare

```
wishem-image-trial compare <run> <run> [<run> ...]
```

`compare` reads `run.json` and `private/measures.json` of each run. Run `measures` first. It prints a table with one column for each run and one row for each measure. Then it prints `differs:` and the parts of `run.json` that differ: the pin commit, the brief, the criteria, the gate set, the judge version, the thresholds, the limits, the designer model, the agent model, and the vision (the value of `visionSha256`, or none). The line is `differs: none` when no part differs.

Two runs have the same judge when `criteriaMark`, `judge.model`, `judge.checkModel`, `judge.samples`, and the judge versions of their submits are equal. When the judge or the criteria differ, the table has no row `picture scores` and no row `set scores`. The last line is then `scores are not compared: the judge version or the criteria differ`.

A run with no `measures.json` gives `compare: <run> has no measures; run measures first` and exit code 1.

```
wishem-image-trial compare <run> --baseline
```

This form shows the run against its baseline arm. It reads `private/evaluation.json` and `private/baseline/result.json`. The table has one row for each slot, one row `animation <name>` for each animation, one row `screenshot`, one row for the set, and one row for the image cost. Each slot cell and set cell has the score and `gates pass` or `gates fail`. Each animation cell and the screenshot cell has the score only, and an advisory screenshot has `(advisory)` after it. The run column of the cost row is the image cost of the gateway. The baseline column is the cost of the baseline arm. When the judge versions differ, the cells have no score, and the last line is `scores are not compared: the judge version or the criteria differ`. A run with no evaluation gives `compare: <run> has no evaluation; run evaluate first`. A run with no baseline gives `compare: <run> has no baseline; run baseline first`. Both give exit code 1.

## calibrate

```
wishem-image-trial calibrate <run> --pictures <folder>
```

`calibrate` scores a folder of pictures to propose the thresholds. Use a run folder of its own, made by `init` with the
criteria of the trial. Its gateway, its model command, and its tokens are apart from each trial run.

The folder has the subfolders `good`, `middle`, and `bad`. Each one has PNG files named `<slot>.png`. `calibrate` scores
each picture with the picture judge. It scores each animation whose frames are all in the subfolder with the animation
judge. It scores each subfolder that has all slots of the run with the screenshot judge and the set judge. The calls use
the model command of the run with the operator token. Per label, the calls go in this order: the pictures, the
animations in the order of the manifest, the screenshot, and the set.

It writes `private/calibration.json` and prints one line for each label with the mean, the lowest, and the highest
picture score, then the set score, the lowest and the highest animation score, and the screenshot score when the label
has them. The proposed picture threshold is the mean of the lowest `good` picture score and the highest `middle` picture
score. The proposed animation threshold is the mean of the lowest `good` animation score and the highest `middle`
animation score. The proposed screenshot threshold is the mean of the `good` and the `middle` screenshot scores. The
proposed set threshold is the mean of the `good` and the `middle` set scores. Each has one decimal. A threshold has no
proposal when `good` or `middle` has no score for it. The last line then has `no <name> threshold`.

`calibrate` also writes the contact sheets of each label (`sheet.png`, `sheet-2x.png`, `animation-<name>.png` for each
animation whose frames are all in the label, and `screenshot.png`) into `private/calibration/<label>/`, with mode 0600.
The owner opens them to see each label in the game.

`calibrate` also proposes the gate settings. It runs the gates of the final check (`finalCheckGates`) on the pictures of
each label, with no model call. It reads `animations` and `floor` from the manifest of the copy of the run. For each
setting, it keeps the lowest and the highest measured value of each label. A gate whose member slots are not all in a
label gives no value for that label. The settings are, in this order: `palette.colours`, `body.share`,
`setPalette.colours`, `frames.differMin`, `frames.differMax`, `growth.grow` (the growth in percent of each step to the
next frame), `series.keep2Min`, `series.keep2Max`, `series.keep3Min`, `series.keep3Max`, `seams.ratio`, and
`contrast.lightness`.

The proposal comes from the `good` pictures only. A lower limit is the lowest `good` value rounded down to one decimal.
An upper limit is the highest `good` value rounded up to one decimal. So each `good` picture passes the proposed gates.
The `middle` and `bad` values show how many weak pictures each number stops. `none` means that `good` has no value.

`calibration.json` has `picture`, `animation`, `screenshot`, `set` (each a number or `null`), `labels`, and `gates`. In `gates`, each setting `<check>.<setting>` has the keys `good`, `middle`, and `bad` (each
`{ low, high }` or `null`) and `proposed` (a number or `null`). The output has one `gate` line for each setting, after
the label lines. The last line names the four thresholds in the order picture, animation, screenshot, set, each as
`<name> threshold <n>` or `no <name> threshold`, and ends with `the owner approves the thresholds`.

```
good    mean 85.1  low 80.0  high 90.3  set 85.0  animation 70.0 to 82.0  screenshot 80.0
middle  mean 62.4  low 55.0  high 70.0  set 60.0  animation 50.0 to 62.0  screenshot 64.0
bad     mean 21.7  low 10.2  high 35.5  animation 12.0 to 30.5
gate palette.colours: good 3 to 9, middle 5 to 14, bad 7 to 31, proposed 9
gate growth.grow: good no value, middle no value, bad no value, proposed none
gate seams.ratio: good 0.84 to 1.62, middle 1.1 to 3.9, bad 2.2 to 9.4, proposed 1.7
gate contrast.lightness: good 18.46 to 41.3, middle 9.2 to 30.1, bad 1.05 to 12, proposed 18.4
picture threshold 75.0, animation threshold 66.0, screenshot threshold 72.0, set threshold 72.5: the owner approves the thresholds
```

(The example shows four of the twelve `gate` lines.)

`calibrate` writes no threshold and no gate setting into a configuration. The owner approves the numbers. A label with no picture gives `calibrate: <folder>/<label> has no picture` and exit code 1. A judge that cannot run gives exit code 1.

## Frame gate settings

`frames.differMin` and `frames.differMax` give the range of frame difference in percent for the animations `enemy-a`, `enemy-b`, and `enemy-c`. The defaults are 15 and 55. The explosion reads `frames.explosionDifferMin` (default 15), `frames.explosionDifferMax` (default 60, for each step but the last), and `frames.explosionDifferMaxLast` (default 100, for the step from frame 3 to frame 4: the burst fades out in frame 4). `frames.silhouette` (default 10) is the most that the box area of a frame can differ from frame 1, in percent. The explosion has no `silhouette` rule. The `growth` gate needs growth of `growth.grow` percent from frame 1 to frame 3. The last frame is smaller than frame 3. The gate `sizeSteady` runs on each animation but the explosion, as a set gate on the first frame. Across the frames, the largest count of opaque pixels is at most `sizeSteady.ratio` (default 1.3) times the smallest, and the height of the opaque box varies by at most `sizeSteady.height` percent (default 10) of the largest height. The reason names the failing frame, for example `frame 3: 935 opaque pixels vs 1566-1685 in the others.` The defaults are in `SIZE_STEADY` of `image-pipeline/stages/image-checks.ts`. The gate set of a run must have the check `sizeSteady`. The default of `contrast.lightness` is 13.5.
