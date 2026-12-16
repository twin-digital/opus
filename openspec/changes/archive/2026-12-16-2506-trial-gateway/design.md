# Design

## Context

See proposal.md, "Why". The asset trials have a pattern: a private package with a command for the operator and the designer (`wishem-change-trial` of `change-check`), a fresh copy of the fixture game (`fresh-copy` of `trial-game`), and a pin of the workbench (`trial-pin`). The stage `Generate` sends its requests to `<service>/<endpoint>` with `Authorization: Bearer <secret pixellab>` (`stages/generate-requests.ts`), and `generatePrice` (`stages/views/generate-price.ts`, loaded by `loadGeneratePrice()`) gives the price of a run. The judge of #2505 asks a model through the host service `model` of the task context: the workbench process runs the Claude command, or the one program path of `WISHEM_MODEL_COMMAND`, with the login of the owner, and puts the criteria of the file of `WISHEM_JUDGE_CRITERIA` in place of the marker `{{criteria}}` of a fixed text. A judge call needs no key. The secret store is one JSON file; `WISHEM_SECRETS_FILE` selects it.

## Goals / Non-Goals

Goals: the run folder and its configuration; a start of the run that the operator sets; limits that hold at the request (the cost of the image service, the time, and the safety stop of the model calls); the real image key and the criteria out of the project; one record of each image call and of each model call for the measures (#2509).

Non-goals: `submit` and `status` (#2508); the measures and the report (#2509); spend limits as a feature of Wishem (a later milestone; the owner named them post-MVP); a dollar limit of the model calls (a model call uses the subscription of the owner; its cost is the count of tokens).

## Decisions

### D1: The limits are in the trial harness (decision for the owner, Q4)

The limits are in the trial harness, not in Wishem. The image service has a local gateway: the workbench of the run gets a token of the gateway in place of the real image key, so a stage that the designer changes, or a derived stage type, cannot pass a limit or reach the image service with the real key. The model calls have the model command of the run (D9): the model host of the workbench runs it in place of `claude`, so each model call of the run passes the limits of the run. The same two places record each call, so the measures need no change of Wishem.

Alternative: limits in the stages `Generate` and `Judge`, from a setting or a file of the project. Rejected: the designer can change a setting or derive a type; a limit of a slot needs the totals of all stages.

### D2: The slot of a request

`Generate` sends `x-wishem-target: <component ID>`. The script finds the pipeline component (type `Pipeline`, `entitiesWith`) whose `stages` holds `self.component`, and sends its `target`. The gateway reads `product/model/state.json` and the asset files of the copy at each request that starts a job (the files are small). It finds the asset whose components hold the target component, and maps that asset to the slot whose file `slotFile(name)` is the file of the asset. A target of no asset, and an asset of no slot, count only for the run.

### D3: The price before the request and the cost after it

`price(body, endpoint)` builds the settings of `generatePrice` from the body (`image_size` width and height, the count of references, `refine` for `edit-images-v2`) with `count` 1. The gateway keeps the price as reserved until the answer (or the job) gives `usage.usd`, then the cost is that value. A job that never gives a value keeps the price as its cost. So the run can pass its limit only by the error of one price. The dollar limits `runUsd` and `slotUsd` apply to the image calls only.

### D4: The records and the restart

`private/gateway.jsonl` is append-only, one line for each image request, written before the answer goes back. At the start, the gateway reads the file to get the cost of the run and of each slot. `private/model.jsonl` is append-only, one line for each model call of the model command (D9) and for each refusal of the model host. The model command reads it at each call to get the count of model calls of the run. The start time of the run is `startedAt` of `private/state.json` (D7), not a line of a record. One gateway runs for a run: the start takes an exclusive lock file `private/gateway.lock` (with the process ID; a stale lock of a dead process is removed). Each line of the two records is shorter than 4096 bytes and is written with one append, so two writers do not mix their lines.

### D5: The image service of the copy

A new `Generate` stage of the designer has no `service`. So `init` writes a `Services` component (the new type of Wishem, `wishem/image-pipeline/generate-stage` "The service bases of a project") with the URL of the gateway into the workbench model of the copy, and the gateway listens on `gatewayPort` of the configuration. `Generate` reads `image` of the first enabled `Services` component through `entitiesWith(SERVICES_TYPE)` when its setting is empty. The script `Services` (no handler) gives the prop map of `image` (D10). `init` also writes the definition file of `Services` when the copy has none (the file that a start writes). A designer who changes the URL reaches the image service with a gateway token only, which the service refuses.

Alternative: the operator sets `service` on each stage. Rejected: the designer adds new stages.

### D6: The run folder and the private part

```
<run>/
  private/            mode 0700; the designer never reads it (#2510 gives the rules)
    run.json          the configuration and the facts of the run
    brief.md          a copy of the designer brief
    secrets.json      the secret store of the workbench of the run (the image token only)
    criteria.txt      the criteria, mode 0600; only the model host of the workbench of the run reads it
    operator-token    the operator token of the model command, mode 0600 (#2509)
    state.json        startedAt (D7); #2508 adds the end and the submits
    gateway.jsonl     the record of the image calls
    model.jsonl       the record of the model calls
    gateway.lock
    model/<n>.json    the text of each model answer
```

`init` does not start the workbench, the driver, or the gateway. The procedure of #2510 does.

`init` writes the criteria to `private/criteria.txt` (mode 0600), with each line break and each run of white space replaced by one space. No secret of the run holds the criteria (D8).

### D7: The start of the run

`wishem-image-trial start <run>` writes `startedAt` (the time of the clock) to `private/state.json` and prints `start: <run> at <time>`. The operator runs it just before the designer agent starts (#2510). The time limit counts from `startedAt`; the gateway, the model command, and `submit` (#2508) read it. Before `start`, the gateway refuses each request of the run token with 402 `The run has not started.`, and the model command refuses each call of the run with the same text. A second `start` gives `start: the run started at <time>.` and exit code 1, and changes no file. Time that the designer spends before the first paid request counts.

### D8: The criteria stay out of the project (C1)

No secret, output, or file that the workbench of the run gives to a script holds the criteria. The model host of #2505 holds them: the operator starts the workbench of the run with `WISHEM_JUDGE_CRITERIA=<run>/private/criteria.txt`. The host puts the criteria in place of the marker only in a fixed system text of the judge, and refuses a marker in any other place with a line `criteria-refused` in the model log. The operator sets `WISHEM_MODEL_LOG=<run>/private/model.jsonl`, so the refusals of the host are in the record of the run. A wished stage that declares `model: true` and sends a fixed text gets an answer of the judge task, not the criteria; #2508 marks such a script (`criteria reachable`).

The real image key comes from the secret store of the user (`readSecrets(['pixellab'])` of the store of `host-nodejs`), read at the start of the gateway. A missing key gives `gateway: the secret "pixellab" is not in the secret store <file>.` and exit code 1. A model call needs no key: the Claude command uses the login of the owner.

### D9: The model command of the run

The bin `wishem-image-trial-model` is the model command of a run. The operator starts the workbench of the run with `WISHEM_MODEL_COMMAND=<path of the bin>` and `WISHEM_IMAGE_TRIAL_RUN=<run>`. The model host of #2505 runs it with the arguments of a `claude -p` call, in place of `claude`. For each call it:

1. reads `run.json`, `state.json`, and `model.jsonl`;
2. refuses the call with exit code 3 and one stderr line when the run has not started (`The run has not started.`), when the time from `startedAt` is more than `minutes` (`The time of the run ended.`), or when the count of model calls of the run is `modelCalls` (`The safety stop of the model calls is <modelCalls>.`), and appends a line with the reason;
3. appends a line with `status` `started` before it runs `claude`; the count of model calls of the run is the count of `started` lines of the phase `run`;
4. else runs `claude` (or the one program path of `WISHEM_IMAGE_TRIAL_CLAUDE`, for the tests) with the same arguments, the same working folder, and the same standard input; writes the stdout and the stderr of `claude` unchanged; ends with its exit code;
5. appends one line with `status` `done` or `failed` (the end line does not count), with the time, the phase, the model (`--model`), the count of `*.png` files of the working folder, the status, and the tokens of `usage` of the JSON output (input: `input_tokens` plus the two cache counts; output: `output_tokens`), and writes `result` of the output to `private/model/<n>.json`.

A call counts as `phase` `run`. #2509 adds the phase `operator`. The model command reads the arguments only to find `--model`; it writes no argument to a file, so no record holds the system text or the criteria. A non-zero exit of `claude` counts as a call.

### D10: The task context gives the props of each script

A task reads the props of a component through the prop map of the script of its type, from the set of the task (spec `wishem/scripts/script-contract`, 'The lookups of the context read the model'). `Services` has a script with no handler, so a task reads `image`. Alternative: a lookup from a component of the product part to its asset. Rejected: the gateway already reads the product model.

## Interfaces

Owner: `@thrashplay/wishem-image-trial` (new, private, Node.js, bins `wishem-image-trial` and `wishem-image-trial-model`).

```ts
export interface RunConfig {
  trial: string
  run: number
  pin: string
  gatewayPort: number
  limits: { runUsd: number; slotUsd: number; minutes: number; modelCalls: number }
  slots: readonly string[] | 'all'
  thresholds: { picture: number | null; set: number | null }
  gates: Readonly<Record<string, Readonly<Record<string, number | boolean>>>>
  judge: { samples: number; model: string; checkModel: string }
  designerModel: string
  agentModel: string
}
export interface RunFacts extends RunConfig {
  project: string
  briefSha256: string
  criteriaSha256: string
  criteriaMark: string
  pinCommit: string
  pinSha256: string
  createdAt: string
}
export interface GatewayLine {
  at: string
  method: string
  path: string
  status: number
  asset?: string
  slot?: string
  price?: number
  cost?: number
  refused?: string
}
export interface ModelLine {
  at: string
  phase: 'run' | 'operator' | 'host'
  model?: string
  images?: number
  status: 'started' | 'done' | 'failed' | 'refused'
  tokens?: { input: number; output: number }
  refused?: string
  answer?: number
}
export const initRun: (o: {
  run: string
  project: string
  config: string
  brief: string
  criteria: string
}) => Promise<RunFacts>
export const readRun: (run: string) => Promise<RunFacts>
export const startGateway: (o: {
  run: string
  port?: number
  imageService?: string
  key?: string
  clock?: () => number
}) => Promise<{ url: string; close(): Promise<void> }>
export const runModelCommand: (o: {
  run: string
  args: readonly string[]
  cwd: string
  claude?: readonly string[]
  clock?: () => number
}) => Promise<number>
export const startRun: (run: string, o?: { clock?: () => number }) => Promise<string>
export const readGatewayRecord: (run: string) => Promise<readonly GatewayLine[]>
export const readModelRecord: (run: string) => Promise<readonly ModelLine[]>
```

`key`, `claude`, and `clock` are for tests only; the bins read the store, the path, and the system clock. A line of the model host (#2505) has `phase` `host` and `status` `refused`.

## Data Model

```mermaid
erDiagram
  Run ||--o{ GatewayCall : Records
  Run ||--o{ ModelCall : Records
  Run { string trial PK; number run PK; string criteriaMark; string pinCommit }
  GatewayCall { number line PK; string slot; number cost }
  ModelCall { number line PK; string phase; string model; number tokens }
```

`Run`, `GatewayCall`, and `ModelCall` are new.

## Sequence

```mermaid
sequenceDiagram
  participant T as Task process
  participant W as Workbench process (model host)
  participant M as Model command of the run
  participant C as Claude command
  participant G as Gateway
  participant S as Image service
  T->>G: POST /v2/create-image-pixen (token, x-wishem-target)
  G->>G: token, time, price, run and slot limits
  alt a limit
    G-->>T: 402 {"detail": reason}
  else
    G->>S: request with the real key
    S-->>G: answer with usage.usd
    G->>G: append the line
    G-->>T: answer
  end
  T->>W: model-ask [IPC]
  W->>W: put the criteria in the fixed text
  W->>M: claude -p arguments
  M->>M: start, time, safety stop
  alt a limit
    M-->>W: exit code 3, the reason
  else
    M->>C: the same arguments
    C-->>M: JSON result with usage
    M->>M: append the line
    M-->>W: the output of claude
  end
  W-->>T: model-answer
```

## C4 container level (the part that changes)

```mermaid
flowchart LR
  subgraph Wishem
    TP[Task process]
    WP[Workbench process]
    SS[(Secret store)]
  end
  subgraph Trial[Image trial harness]
    GW[Image trial gateway]
    MC[Image trial model command]
    IC[Image trial command]
    RF[(Image trial run folder)]
  end
  DA[Designer agent]
  DD[Designer driver]
  PM[(Product model folder)]
  IS[Image service]
  CC[Claude command]
  TP -- Calls the image service [HTTP] --> GW
  GW -- Forwards a request with the real key [HTTPS] --> IS
  GW -- Appends the record of the image calls --> RF
  GW -- Reads the real image key --> SS
  WP -- Runs a model call of the run [child process] --> MC
  WP -- Reads the secrets and the criteria of the run --> RF
  MC -- Runs the call with the login of the owner [claude -p, child process] --> CC
  MC -- Reads the limits and appends the record of the model calls --> RF
  DA -- Runs submit and status --> IC
  IC -- Runs a model call of the run [child process] --> MC
  IC -- Reads the state of the driver (wishem-driver state) --> DD
  IC -- Reads and writes the run folder --> RF
  GW -- Reads the product model folder of the copy [file system] --> PM
```

New: the gateway, the model command, the image trial command (`wishem-image-trial`), the run folder, and their relationships. The rest of the container diagram does not change; `render.mjs` draws the whole level.

## Examples

```
$ wishem-image-trial init /home/ana/trials/r1 --project /home/ana/trials/r1-copy --config /home/ana/trial-kit/run-1.json --brief /home/ana/trial-kit/brief.md --criteria /home/ana/trial-kit/criteria.md
init: /home/ana/trials/r1
$ wishem-image-trial gateway /home/ana/trials/r1
gateway: listening at http://127.0.0.1:40213
$ wishem-image-trial start /home/ana/trials/r1
start: /home/ana/trials/r1 at 2026-12-20T10:00:00.000Z
$ wishem-image-trial init /home/ana/trials/r1 ...
init: /home/ana/trials/r1 exists and is not empty
```

A refusal that the stage `Generate` shows: `0 of 4 pictures were made: 402: The limit of the run is $10.00: $9.95 is spent, and this request can cost $0.08.`

A refusal that the stage `Judge` shows: `The safety stop of the model calls is 200.`

## Failure Modes

| Failure                        | Behavior                                                                            | Recovery                                               |
| ------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| The image service times out    | The gateway gives 504 after 300 s and records it; the price stays reserved as cost. | The stage shows the error; the designer runs it again. |
| Two gateways for one run       | The second start ends with `gateway: the run has a gateway (process <pid>).`        | Stop the first one.                                    |
| The gateway stops during a job | The line of the start is on disk; the cost is the price.                            | Start it again; D4.                                    |
| A broken line in a record      | The gateway or the model command ends with `<file>:<line> is not correct.`          | The operator repairs the file.                         |
| `claude` is not on the path    | The model command ends with exit code 1 and the text of #2505; the call counts.     | Install Claude Code and log in with `claude`.          |

A forward is not idempotent (each request can cost money). The gateway and the model command never repeat a call.

## Package Impact

| Package                                | Published | Bump               | Why                                                |
| -------------------------------------- | --------- | ------------------ | -------------------------------------------------- |
| `@thrashplay/wishem-image-trial`       | private   | minor (new, 0.1.0) | `init`, `start`, `gateway`, the model command.     |
| `@thrashplay/wishem-image-pipeline`    | private   | minor              | The type and script `Services`, `x-wishem-target`. |
| `@thrashplay/wishem-update`            | private   | patch              | The option `propMapOf` of `runTask`.               |
| `@thrashplay/wishem-construct-manager` | private   | patch              | The task process gives the prop maps of the set.   |
| `@thrashplay/wishem-workbench`         | private   | patch              | The definition file of `Services`.                 |
| `@thrashplay/wishem-docs-check`        | private   | patch              | `image-trial` is a tool package.                   |

## Rules of the tests

- The gateway tests start the fake image service bin as the image service, with a fake key. The model command tests use a fake Claude command that the test writes (a Node.js script that prints a JSON result and can end with a given code); #2505 adds `wishem-fake-claude` later. No test calls a real service or runs the real Claude command.
- A test of the time limit gives the clock as an option of `startGateway` or `runModelCommand` (a hold point), not a delay.
- Each time limit is at least 3 times the measured time. Each wait (listen line, quiet state, lock) has its own limit below the test timeout.
- The test kills each process that it started in `afterEach`, on a pass and on a failure.
- The process tests run 5 times (3 plain, 2 under load).

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-trial test` passes.
2. Make a copy with `fresh-copy`, a fake pin folder, a configuration with `runUsd` 0.02 and `slotUsd` 0.01, and run `init` with `runCli` and the option `repo` of the fake pin (the bin checks the pin in the repository of the package, so a fake pin fails there with `trial-pin: tag ... is on ...`). Result: `init: <run>`, and `private/run.json` holds no text of the brief.
3. Start the fake image service, then `gateway <run> --image-service <fake>` with a test store of a fake key, and run `start <run>`. Send two `POST` requests to `<gateway>/v2/create-image-pixen` with the token of `<run>/private/secrets.json` and the header `x-wishem-target` of the component of `assets/player-ship.png` (a `Generate` stage with no `service`, count 2, sends the same requests; `gateway.test.ts` runs it with a hub). Result: one picture, and the second request gives `The limit of the slot player-ship is $0.01: ...`.
4. Write a model record with 3 model calls of the run, an image record with a run cost of $0.24, and `startedAt` 90 minutes before the clock of the test, with `modelCalls` 3 and `minutes` 180. Stop and start the gateway. Result: the next call of the model command is refused with `The safety stop of the model calls is 3.` and exit code 3; with the clock at +91 minutes an image request is accepted, and at +181 minutes it is refused with `The time of the run ended.`

Steps 2 to 4 are automated in `gateway.test.ts` and `model-command.test.ts` (step 3 with a hub in the test process).

## Risks / Trade-offs

- [The price table of `generatePrice` is wrong for a size] → The cost after the answer corrects the totals; one request can pass the limit by its error.
- [A designer who reads the private folder] → The procedure of #2510 keeps the private folder out of the reach of the designer agent (Q8).
- [A wished script asks the model to repeat the criteria through a fixed text] → The answer is a judge answer of the fixed task; #2508 marks the script, and the owner decides if the run is valid.
- [The model calls use the subscription of the owner, which has its own use limits] → The safety stop `modelCalls` and the minutes hold the run; the record gives the tokens of each call. The dry run of #2510 shows the count.
- [Two parallel model calls read the same count] → The run can pass `modelCalls` by the count of parallel calls; the samples of one stage run one after the other.
- [A wished stage asks the model to read a file outside its temporary folder, for example criteria.txt or the secret store] → The model host lets the `Read` tool read only the temporary folder (`Read(./**)`, `--restricted`; #2505 D2). The real check of #2505 Task 4 shows that a read outside the folder fails.
- [The model command runs `claude` from the path of the workbench process] → The procedure of #2510 has the owner step: log in with `claude` on the machine that runs the workbench of the run.

## Migration Plan

None.
