# @thrashplay/wishem-image-trial

The run folder of an image asset trial of Wishem. The package is private.

The bin `wishem-image-trial` has the commands `init` and `start`. The functions `initRun`, `readRun`, and `startRun` do
the same work for code.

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
