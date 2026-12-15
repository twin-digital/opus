# @thrashplay/wishem-image-trial

The run folder of an image asset trial of Wishem. The package is private.

The bin `wishem-image-trial` has the commands `init`, `start`, and `gateway`. The bin `wishem-image-trial-model` is the
model command of a run. The functions `initRun`, `readRun`, `startRun`, `startGateway`, and `runModelCommand` do the same
work for code.

## The run folder

`init` makes the run folder. All files of the run are in the subfolder `private/` (mode 0700). The designer never reads
this folder.

```
<run>/
  private/
    run.json       the configuration and the facts of the run
    brief.md       a copy of the designer brief
    secrets.json   the secret store of the workbench of the run
    criteria.txt   the criteria as one line (mode 0600)
    state.json     startedAt (made by start)
```

`run.json` holds the configuration, `project`, the sha256 of the brief and of the criteria, the criteria mark,
`createdAt`, and the commit and the sha256 of `trial-pin.json` of the pin. It holds no text of the brief and no text of
the criteria.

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

## init

```
wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file>
```

Each path is absolute. The configuration file, the brief, and the criteria file are outside `<run>` and outside
`<copy>`. `<copy>` is a copy of the trial game (`freshCopy` of `@thrashplay/wishem-trial-game`).

The configuration file is JSON with `trial`, `run`, `pin`, `gatewayPort`, `limits`, `slots`, `thresholds`, `gates`,
`judge`, `designerModel`, and `agentModel`. A missing key or a wrong value ends `init` with
`init: <file>: <key> <fault>` and exit code 1. When the pin check of `pin` fails, `init` prints the fault lines of the
check, exits with code 1, and makes no folder.

`init` adds one entity with one `Services` component to the workbench model of the copy (`workbench/model/state.json`).
Its `image` is `http://127.0.0.1:<gatewayPort>/v2`. A `Generate` stage with no `service` sends its requests to this URL.
`init` also writes the definition file of `Services` when the copy has none. It changes no other file of the copy.

`init` prints `init: <run>` and nothing else. These faults end it with exit code 1 and change no file:

- `init: <run> exists and is not empty`
- `init: the project has a Services component`
- `init: the brief must be outside the run folder and the project` (also for the config and the criteria)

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
4. `The limit of the run is $<runUsd>: ...` in the same form.
5. `The request names no target.` (no header `x-wishem-target`).

The price is `generatePrice` of the stage `Generate` for the size, the references, and the endpoint of the body, for one
request. A size with no price gets the highest price of the table of the endpoint. The cost is `usage.usd` of the answer,
or the price when the answer gives none. A job keeps the price as its cost until a read of the job gives `usage.usd`. A
request that gets no answer in 300 s gives 504 and keeps the price as its cost. A `GET` request (the read of a job) passes
with no limit. The limits `runUsd` and `slotUsd` apply to the image calls only.

The slot of a request comes from `x-wishem-target`, the ID of a component. The asset of the product model of the copy that
holds the component is the asset of the request. The slot is the manifest slot (of the slots of the run) whose asset file
is the file of that asset. A request with no slot counts for the run only.

### The record

`private/gateway.jsonl` has one line for each request under `/v2/` with a correct token: `at`, `method`, `path`, `status`,
`asset`, `slot`, `price`, `cost`, and `refused` (the reason of a refusal). A line is written before the answer goes back.
The line of a read of a job that gives `usage.usd` has the change of the cost of the job in `cost` (`usage.usd` minus the
price), so the sum of `cost` is the cost of the run. At the start, the gateway reads the record to get the cost of the run
and of each slot. A line that is not correct ends the start with `<file>:<line> is not correct.`

## The model command

The bin `wishem-image-trial-model` stands in place of `claude` in the workbench of a run. The model host runs it with the
arguments of a `claude -p` call. The operator starts the workbench with `WISHEM_MODEL_COMMAND` and
`WISHEM_IMAGE_TRIAL_RUN` (see the table of the variables above). A missing `WISHEM_IMAGE_TRIAL_RUN`, or a folder that is
not a run, ends the command with exit code 1.

For each call the command reads `run.json`, `state.json`, and `model.jsonl` of the run. It refuses the call with exit code
3 and one line on stderr, and appends a line with the reason, in this order:

1. `The run has not started.` (no `startedAt`).
2. `The time of the run ended.` (the time from `startedAt` is more than `minutes`).
3. `The safety stop of the model calls is <modelCalls>.` (the count of model calls of the run is `modelCalls`).

Else it appends a line with the status `started`, runs `claude` with the same arguments, the same working folder, and the
same standard input, writes the output of `claude` unchanged, and ends with its exit code. A non-zero exit code counts as
a call. `claude` is the program of `WISHEM_IMAGE_TRIAL_CLAUDE` (only for tests) or `claude` of the path. A missing program
gives a line on stderr and exit code 1. The model command never repeats a call. No dollar limit applies to a model call.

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
