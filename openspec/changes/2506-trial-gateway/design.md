# Design

## Context

See proposal.md, "Why". The asset trials have a pattern: a private package with a command for the operator and the designer (`wishem-change-trial` of `change-check`), a fresh copy of the fixture game (`fresh-copy` of `trial-game`), and a pin of the workbench (`trial-pin`). The stage `Generate` sends its requests to `<service>/<endpoint>` with `Authorization: Bearer <secret pixellab>` (`stages/generate-requests.ts`), and `generatePrice` (`stages/views/generate-price.ts`, loaded by `loadGeneratePrice()`) gives the price of a run. The judge of #2505 sends `POST <service>/v1/messages` with `x-api-key`. The secret store is one JSON file; `WISHEM_SECRETS_FILE` selects it. The fake image service answers both paths (#2505).

## Goals / Non-Goals

Goals: the run folder and its configuration; a start of the run that the operator sets; limits that hold at the request; the real keys and the criteria out of the project; one record of each paid call for the measures (#2509).

Non-goals: `submit` and `status` (#2508); the measures and the report (#2509); spend limits as a feature of Wishem (a later milestone; the owner named them post-MVP).

## Decisions

### D1: A gateway in the trial harness (decision for the owner, Q4)

The limits are in a local gateway, not in Wishem. The workbench of the run gets tokens of the gateway in place of the real keys, so a stage that the designer changes, or a derived stage type, cannot pass a limit or reach a service with a real key. The same place records each call, so the measures need no change of Wishem.

Alternative: limits in the stage `Generate`, from a setting or a file of the project. Rejected: the designer can change a setting or derive a type; a limit of a slot needs the totals of all stages.

### D2: The slot of a request

`Generate` sends `x-wishem-asset: <asset ID>`. The script finds the pipeline component (type `Pipeline`, `entitiesWith`) whose `stages` holds `self.component`, and takes its `target` asset. The gateway reads `product/model/state.json` and the asset files of the copy at each request that starts a job (the files are small), and maps the asset to the slot whose file `slotFile(name)` is the file of the asset. An asset of no slot counts only for the run.

### D3: The price before the request and the cost after it

`price(body, endpoint)` builds the settings of `generatePrice` from the body (`image_size` width and height, the count of references, `refine` for `edit-images-v2`) with `count` 1. The gateway keeps the price as reserved until the answer (or the job) gives `usage.usd`, then the cost is that value. A job that never gives a value keeps the price as its cost. So the run can pass its limit only by the error of one price.

### D4: The record and the restart

`private/gateway.jsonl` is append-only, one line for each request, written before the answer goes back. At the start, the gateway reads the file to get the cost of the run and of each slot and the count of model calls of the run token. The start time of the run is `startedAt` of `private/state.json` (D7), not a line of the record. One gateway runs for a run: the start takes an exclusive lock file `private/gateway.lock` (with the process ID; a stale lock of a dead process is removed).

### D5: The services of the copy

A new `Generate` or judge stage of the designer has no `service`. So `init` writes a `Services` component (the new type of Wishem, `wishem/image-pipeline/generate-stage` "The service bases of a project") with the URLs of the gateway into the workbench model of the copy, and the gateway listens on `gatewayPort` of the configuration. `Generate` reads `image` of the first enabled `Services` component through `entitiesWith(SERVICES_TYPE)` when its setting is empty. `init` also writes the definition file of `Services` when the copy has none (the file that a start writes). A designer who changes the URL reaches a service with a gateway token only, which the service refuses.

Alternative: the operator sets `service` on each stage. Rejected: the designer adds new stages.

### D6: The run folder and the private part

```
<run>/
  private/            mode 0700; the designer never reads it (#2510 gives the rules)
    run.json          the configuration and the facts of the run
    brief.md          a copy of the designer brief
    secrets.json      the secret store of the workbench of the run (no criteria)
    criteria.txt      the criteria, mode 0600; only the gateway reads it
    state.json        startedAt (D7); #2508 adds the end and the submits
    gateway.jsonl     the record of the calls
    gateway.lock
    model/<n>.json    the text of each model answer
```

`init` does not start the workbench, the driver, or the gateway. The procedure of #2510 does.

`init` writes the criteria to `private/criteria.txt` (mode 0600), with each line break and each run of white space replaced by one space. The secret store of the run holds the marker `{{criteria}}` as `judge-criteria`, not the criteria (D8).

### D7: The start of the run

`wishem-image-trial start <run>` writes `startedAt` (the time of the clock) to `private/state.json` and prints `start: <run> at <time>`. The operator runs it just before the designer agent starts (#2510). The time limit counts from `startedAt`; the gateway and `submit` (#2508) read it. Before `start`, the gateway refuses each request of the run token with 402 `The run has not started.` A second `start` gives `start: the run started at <time>.` and exit code 1, and changes no file. Time that the designer spends before the first paid request counts.

### D8: The gateway holds the criteria

No secret, output, or file that the workbench of the run reaches holds the criteria. The judge of #2505 sends its system text as `judgeSystemText(criteria)`, `setJudgeSystemText(criteria)`, or `checkSystemText(criteria)`; in a trial run the criteria are the marker `{{criteria}}`. The gateway reads `private/criteria.txt` at its start. For a `/v1/messages` request with a token of the gateway:

- `system` is a string that is byte-equal to one of the fixed texts in the marker form: the gateway puts the criteria in place of the marker and forwards the request;
- the marker is in any other place of the body: the gateway gives 403 `The criteria marker is not in a fixed text.`, forwards nothing, and appends a line with `refused` `criteria-refused`;
- the body holds no marker: the gateway forwards it unchanged.

The gateway gets the fixed texts in the option `fixedTexts` of `startGateway`. The bin passes the fixed texts of `image-pipeline/node` (#2505 Task 6 adds them); until then the list is empty, and each marker gives 403. A wished stage that declares `judge-criteria` gets only the marker. A wished stage that declares `anthropic` and sends a fixed text gets an answer of the judge task, not the criteria; #2508 marks such a script (`criteria reachable`).

The real keys come from the secret store of the user (`readSecrets(['pixellab','anthropic'])` of the store of `host-nodejs`), read at the start of the gateway. A missing key gives `gateway: the secret "<name>" is not in the secret store <file>.` and exit code 1.

## Interfaces

Owner: `@thrashplay/wishem-image-trial` (new, private, Node.js, bin `wishem-image-trial`).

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
  service: 'image' | 'model'
  method: string
  path: string
  status: number
  asset?: string
  slot?: string
  price?: number
  cost?: number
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
  modelService?: string
  keys?: { pixellab: string; anthropic: string }
  fixedTexts?: readonly string[]
  clock?: () => number
}) => Promise<{ url: string; close(): Promise<void> }>
export const startRun: (run: string, o?: { clock?: () => number }) => Promise<string>
export const readGatewayRecord: (run: string) => Promise<readonly GatewayLine[]>
```

`keys` and `clock` are for tests only; the bin reads the store and the system clock.

## Data Model

```mermaid
erDiagram
  Run ||--o{ GatewayCall : Records
  Run { string trial PK; number run PK; string criteriaMark; string pinCommit }
  GatewayCall { number line PK; string service; string slot; number cost; number tokens }
```

`Run` and `GatewayCall` are new.

## Sequence

```mermaid
sequenceDiagram
  participant T as Task process (Generate)
  participant G as Gateway
  participant S as Image service
  T->>G: POST /v2/create-image-pixen (token, x-wishem-asset)
  G->>G: token, time, price, run and slot limits
  alt a limit
    G-->>T: 402 {"detail": reason}
  else
    G->>S: request with the real key
    S-->>G: answer with usage.usd
    G->>G: append the line
    G-->>T: answer
  end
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
    IC[Image trial command]
    RF[(Image trial run folder)]
  end
  DA[Designer agent]
  DD[Designer driver]
  PM[(Product model folder)]
  IS[Image service]
  MS[Model service]
  TP -- Calls the image service and the model service [HTTP] --> GW
  GW -- Forwards a request with the real key [HTTPS] --> IS
  GW -- Forwards a request with the real key [HTTPS] --> MS
  GW -- Appends the record of the calls --> RF
  GW -- Reads the real keys --> SS
  WP -- Reads the secrets of the run --> RF
  DA -- Runs submit and status --> IC
  IC -- Calls the model service through the gateway [HTTP] --> GW
  IC -- Reads the state of the driver (wishem-driver state) --> DD
  IC -- Reads and writes the run folder --> RF
  GW -- Reads the product model folder of the copy [file system] --> PM
```

New: the gateway, the image trial command (`wishem-image-trial`), the run folder, and their relationships. The rest of the container diagram does not change; `render.mjs` draws the whole level.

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

## Failure Modes

| Failure                        | Behavior                                                                            | Recovery                                               |
| ------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| The service times out          | The gateway gives 504 after 300 s and records it; the price stays reserved as cost. | The stage shows the error; the designer runs it again. |
| Two gateways for one run       | The second start ends with `gateway: the run has a gateway (process <pid>).`        | Stop the first one.                                    |
| The gateway stops during a job | The line of the start is on disk; the cost is the price.                            | Start it again; D4.                                    |
| A broken line in the record    | The start ends with `gateway: <file>:<line> is not correct.`                        | The operator repairs the file.                         |

A forward is not idempotent (each request can cost money). The gateway never repeats a request.

## Package Impact

| Package                             | Published | Bump               | Why                                    |
| ----------------------------------- | --------- | ------------------ | -------------------------------------- |
| `@thrashplay/wishem-image-trial`    | private   | minor (new, 0.1.0) | `init`, `gateway`.                     |
| `@thrashplay/wishem-image-pipeline` | private   | minor              | The type `Services`, `x-wishem-asset`. |
| `@thrashplay/wishem-workbench`      | private   | patch              | The definition file of `Services`.     |
| `@thrashplay/wishem-docs-check`     | private   | patch              | `image-trial` is a tool package.       |

## Rules of the tests

- The gateway tests start the fake image service bin as the image service and the model service, with fake keys. No test calls a real service.
- A test of the time limit gives the clock as an option of `startGateway` (a hold point), not a delay.
- Each time limit is at least 3 times the measured time. Each wait (listen line, quiet state, lock) has its own limit below the test timeout.
- The test kills each process that it started in `afterEach`, on a pass and on a failure.
- The process tests run 5 times (3 plain, 2 under load).

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-trial test` passes.
2. Make a copy with `fresh-copy`, a fake pin folder, a configuration with `runUsd` 0.02 and `slotUsd` 0.01, and run `init`. Result: `init: <run>`, and `private/run.json` holds no text of the brief.
3. Start the fake image service, then `gateway <run> --image-service <fake> --model-service <fake>` with a test store of fake keys, and run `start <run>`. Start the workbench of the copy with `WISHEM_SECRETS_FILE=<run>/private/secrets.json`. Add a `Generate` stage with no `service` to `player-ship`, count 2, and press `Generate`. Result: one picture, and the second request gives `The limit of the slot player-ship is $0.01: ...`.
4. Write a record with 3 model calls and a run cost of $0.24, and `startedAt` 90 minutes before the clock of the test, with `modelCalls` 3 and `minutes` 180. Stop and start the gateway. Result: the next model call is refused with `The safety stop of the model calls is 3.`; with the clock at +91 minutes an image request is accepted, and at +181 minutes it is refused with `The time of the run ended.`

Steps 2 to 4 are automated in `gateway.test.ts` (step 3 with a hub in the test process).

## Risks / Trade-offs

- [The price table of `generatePrice` is wrong for a size] → The cost after the answer corrects the totals; one request can pass the limit by its error.
- [A designer who reads the private folder] → The procedure of #2510 keeps the private folder out of the reach of the designer agent (Q8).
- [A wished script asks the model to repeat the criteria through a fixed text] → The answer is a judge answer of the fixed task; #2508 marks the script, and the owner decides if the run is valid.

## Migration Plan

None.
