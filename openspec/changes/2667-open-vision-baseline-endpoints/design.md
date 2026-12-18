# Design

## Context

See proposal.md, "Why". The current code:

- `image-trial/src/run.ts`: `initRun` reads `--config`, `--brief`, and `--criteria` (`PATH_NAMES`), refuses a run folder or a copy inside the folder of each of them (`kit`), writes `private/brief.md` and `private/criteria.txt` (one line), and writes `briefSha256`, `criteriaSha256`, and `criteriaMark` to `run.json`. `designerSettings` refuses each read of the `kit` folders.
- `image-trial/src/config.ts`: `leakCheck` is `on` (default) or `off`. With `off`, the final check and the model host do not scrub the 5-word runs of the criteria from the judge notes.
- `image-trial/src/designer.ts`: `designerPrompt(brief, paths)` gives the brief, a blank line, and `## Your files`.
- `image-trial/src/baseline.ts`: `runBaseline` makes 8 options for each slot of the run with one `create-image-pixen` request each (`requestOne`, synchronous answer), picks the best option of each slot by the picture score, and runs `finalCheck` on the picks. `artDirection(brief)` keeps the sections `The world` and `Requirements`; `plainPrompt(art, slot)` adds the slot line. A prompt above 2000 characters stops the arm. `transparent` is `slot.name !== 'background'`. An option file that exists is not requested again.
- `image-pipeline/stages/generate-requests.ts` `send` reads a background job (`GET /background-jobs/<id>`, `last_response.images`). It runs inside a task of the pipeline, with a task `fetch` and a task signal, so the arm does not import it.
- `fake-image-service/src/service.ts` knows `create-image-pixen`, `generate-image-v2`, `edit-images-v2`, and `background-jobs`, with the modes `plain`, `job`, `fail-at`, and `hold`.
- `evaluate.ts` writes `- Leak check: <value>` in the report. `compare.ts` `PARTS` lists the parts of `run.json` that `differs:` names.
- The manifest of #2664 has `animations` (`name`, `frames`, `loop`, `frameTicks`) and `floor` (`tile`, `columns`, `rows`, `patch`, `tiles`, `layout`), and the helper `floorSlotAt`.

The facts of the image service come from its OpenAPI document (`https://api.pixellab.ai/v2/openapi.json`, read on 2026-12-18):

- `POST /v2/animate-with-text-v3`: required `first_frame` (`{ type: "base64", base64, format }`, at most 256 x 256) and `action` (1 to 1000 characters). Optional `frame_count` (4 to 16, even, default 8), `no_background`, `seed`, `enhance_prompt` (the service writes a richer motion text from `action` and the frame, for 0.05 generations more), `last_frame`, and `drift_threshold`. The answer is 202 with `background_job_id`. The frames are `last_response.images` of the completed job.
- `POST /v2/create-tileset`: required `lower_description` and `upper_description`. Optional `tile_size` (`{ width, height }`: 16, 24, or 32 for `standard`; 16, 32, or 64 for `pro`), `mode` (`standard` or `pro`; `pro` gives "the richest tiles" and needs a Tier 1 plan or higher), `transition_size` (0 is flat ground), `transition_description`, `view`, and style keys. The answer is 202 with `background_job_id` and `tileset_id`. After the job completes, `GET /v2/tilesets/<tileset_id>` gives `tileset.tiles`: 16 tiles, each with `image` (base64 PNG) and `corners` (`NW`, `NE`, `SW`, `SE`, each `lower` or `upper`). The 16 tiles are the 16 corner patterns (Wang corner tiles).
- The account of the trial already uses a Pro endpoint (`generate-image-v2`) through the Generate stage.

## Goals / Non-Goals

Goals: the designer and the baseline arm get the same full vision; the leak check is off for an open vision; the baseline arm makes each animation with the animate endpoint, the floor with the tileset endpoint, and each other slot with plain generation; the pictures of one animation and of the floor come from one request.

Non-goals:

- The gates of trial 2 (#2665), the judge of animations and screenshots (#2666), and the limits (#2669). This change does not change `finalCheck`.
- A change of the gateway or of the Generate stage. The designer reaches the image service only through Wishem, as before.
- The text of the vision. It stays in the private files of the owner.
- A budget limit of the baseline arm. Its cost counts apart from the run, as before.

## Decisions

### D1: The vision is a file of the trial kit, given to `init`

`init` takes `--vision <file>`. The run then has an open vision: `private/vision.md` is a byte copy, and `run.json` has `visionSha256`. With no `--vision`, the run has a hidden vision, and each command works as for trial 1. A file, not a key of the configuration, keeps the text out of `run.json` and out of the configuration, as for the brief and the criteria. The folder of the vision file joins `kit`, so the settings of the designer refuse a read of it, and the run folder and the copy must be outside it.

Rejected: a key `vision: "open"` that names the criteria file as the vision. It ties the text of the designer to the text of the judge. The owner can still give the criteria file as `--vision` (owner decision 1).

### D2: An open vision needs the leak check off

`init` refuses `--vision` unless the configuration has `leakCheck` `off`: `init: an open vision needs leakCheck off`. The scrub hides the words of the criteria in the judge notes. With an open vision the designer has the vision, so a scrub only removes useful words from the notes. A refusal, not a silent default, keeps `run.json` and the report true to what ran. The whole-text scrub of the model host (`[criteria]` in place of the full criteria text in a log or an error) does not change.

### D3: The prompt of the designer

`designerPrompt(brief, paths, vision?)` gives the brief, a blank line, `## The vision`, a blank line, the vision text with no trailing blank lines, a blank line, and `## Your files`. The `designer` command reads `private/vision.md` when `run.json` has `visionSha256`. The preflight keeps its fixed probe prompt. A missing `private/vision.md` in a run with `visionSha256` stops `designer` with `designer: the vision file of the run cannot be read.`

### D4: The art text of the baseline arm

The art text is the full vision text for an open vision, else `artDirection(brief)` as before. `plainPrompt(art, slot)` does not change. The 2000-character limit of `create-image-pixen` stays. The arm checks it for each plain prompt before the first request, and a longer prompt stops the arm (owner decision 2). The arm checks no limit of the tileset descriptions, because the service document gives none.

### D5: The units of the baseline arm

The arm groups the slots of the manifest into units:

- an animation unit for each entry of `animations` (endpoint `animate-with-text-v3`),
- one floor unit for the slots of `floor.tiles` (endpoint `create-tileset`),
- a plain unit for each other slot (endpoint `create-image-pixen`).

A unit takes part when one of its slots is in the run. The arm makes the whole unit, picks by all of its slots, and gives a pick and the final check only to the slots of the run. `transparent` is true for each slot that is not a floor tile and not `background`.

Each unit has 8 options (`BASELINE_OPTIONS`). An option of a unit is complete when each slot of the unit has its option file. The arm does not request a complete option again. For an animation, the plain picture of the first frame is kept as `options/<animation>/<n>.first.png`, so a retry after a failed animate request sends only the animate request.

### D6: The animate request

For option n of an animation: one plain request of the first frame slot (its plain prompt and its request size, as a plain unit), then one animate request with the body:

```json
{
  "first_frame": { "type": "base64", "base64": "<plain base64 of the first picture>", "format": "png" },
  "action": "<action text>",
  "frame_count": 4,
  "no_background": true,
  "enhance_prompt": true
}
```

The action text is the description of the first frame slot, a space, and `A loop of 4 frames.` (loop) or `4 frames, played one time.` (no loop). It holds no vision text: the first picture carries the look, and the action limit is 1000 characters (owner decision 3). `enhance_prompt` lets the service write the motion from the action and the picture (owner decision 4).

Images 1 to 4 of `last_response.images` are the options of `frames[0]` to `frames[3]`. An answer with fewer than 4 images is a failed request (`The answer holds <n> frames.`). An image whose size is not the slot size is scaled to the slot size with nearest-neighbour. A failed plain request of the first frame gives no animate request for that option.

Rejected: the endpoint `vfx` for the explosion. The issue names the animate endpoint, and `vfx` answers with download links and a sprite sheet, not frames (owner decision 5).

### D7: The tileset request and the tiles

For option n of the floor, one request with the body:

```json
{
  "lower_description": "<plain prompt of floor-base>",
  "upper_description": "<plain prompt of floor-patch>",
  "tile_size": { "width": 32, "height": 32 },
  "mode": "pro",
  "transition_size": 0
}
```

The lower terrain is the base floor and the upper terrain is the patch floor. After the job completes, the arm reads `GET /v2/tilesets/<tileset_id>`.

The arm finds the corners of each floor slot from the manifest, not from slot names (`floorCorners`). A vertex (x, y) of the grid of the floor is upper when `patch.column < x < patch.column + patch.size` and `patch.row < y < patch.row + patch.size`. A cell (c, r) has the corners NW (c, r), NE (c + 1, r), SW (c, r + 1), and SE (c + 1, r + 1). For the layout of #2664 this gives:

| Slot                           | Upper corners |
| ------------------------------ | ------------- |
| `floor-base`, `floor-base-2`   | none          |
| `floor-patch`, `floor-patch-2` | all four      |
| `floor-edge-n`                 | SW, SE        |
| `floor-edge-e`                 | NW, SW        |
| `floor-edge-s`                 | NW, NE        |
| `floor-edge-w`                 | NE, SE        |
| `floor-corner-nw`              | SE            |
| `floor-corner-ne`              | SW            |
| `floor-corner-se`              | NW            |
| `floor-corner-sw`              | NE            |

`floor-base-2` gets the same tile as `floor-base`, and `floor-patch-2` the same tile as `floor-patch` (owner decision 6). A slot whose cells have two corner patterns is a fault of the manifest: the arm stops before the first request with `the floor slot <slot> has two corner patterns.` A tileset with no tile for the pattern of a slot is a failed request (`The tileset has no tile for <slot>.`). A floor tile size other than 16, 32, or 64 gives the floor no request, and each floor slot the reason `the tileset endpoint takes only tiles of 16, 32, or 64 pixels`.

`mode` `pro` is the best tileset of the service (owner decision 7). `transition_size` 0 is flat ground: the patch is on the same level as the base.

### D8: Background jobs

`requestOne` becomes `requestService(endpoint, body)`. A 200 answer with `image` is the answer, as before. A 202 answer with `background_job_id` starts the wait: the arm reads `GET /v2/background-jobs/<id>` every `jobWaitMs` (default 5000), until `status` is `completed` or `failed`. The time limit `SERVICE_TIMEOUT_MS` (300 s) covers the request and each read. A tileset then needs `GET /v2/tilesets/<tileset_id>` in the same time limit. The cost is `usage.usd` of the first answer, or of the completed job, else the price. A failed job has the cost `usage.usd` of the job, else 0. A status 401 or 402 of each read stops the arm, as for a request. A read of a job or a tileset is not a line of the record: one line is one request with a price.

### D9: The pick of a unit

The judge scores each option of each slot of a unit with the picture judge, as for a plain slot. An option takes part when each slot of the unit has a picture and a score. The pick is the highest mean score, with the lower option number on a tie (owner decision 8). `BaselinePick.scores` stays the scores of the one slot, and `BaselinePick.via` names the endpoint of an animation or floor slot. A floor option has 10 distinct tiles; `floor-base-2` and `floor-patch-2` are scored as their own slots, so the judge sees 12 pictures for each floor option.

### D10: The record and the report

`BaselineLine` gets `endpoint`. `slot` is the unit name: the slot of a plain unit, the animation name (its first frame slot) for both requests of an animation, or `floor`. A line of a run made before this change has no `endpoint` and is a `create-image-pixen` line. The line of a slot in the report ends with `via <endpoint>` when `via` is present.

### D11: The report and `compare`

The report of `evaluate` gets `- Vision: open` or `- Vision: hidden` after the line `- Leak check: <value>`. `compare` gets the part `vision` (the value of `visionSha256`, or none).

### D12: The example configuration

`run-config.example.json` gets `"leakCheck": "off"` and `"baseline": true`. `examples.test.ts` checks both. The README of `image-trial` gives `init` with `--vision` in "The procedure of a trial" for trial 2.

## Interfaces

Owner: `@thrashplay/wishem-image-trial`.

```ts
// src/run.ts
export interface InitOptions {
  run: string
  project: string
  config: string
  brief: string
  criteria: string
  /** The vision file of an open vision. Absent: a hidden vision. */
  vision?: string
}

export interface RunFacts extends RunConfig {
  // ...the current keys
  /** The sha256 of the vision file. Present only for an open vision. */
  visionSha256?: string
}

/** The text of `private/vision.md`, or `undefined` for a run with a hidden vision. */
export const readVision = (run: string, facts: RunFacts): Promise<string | undefined>
```

```ts
// src/designer.ts
export const designerPrompt = (
  brief: string,
  paths: { run: string; project: string; work: string },
  vision?: string,
): string
```

```ts
// src/baseline.ts
export type BaselineEndpoint = 'create-image-pixen' | 'animate-with-text-v3' | 'create-tileset'

export interface BaselineLine {
  at: string
  /** The unit: a slot, an animation name, or `floor`. */
  slot: string
  option: number
  /** Absent in a record made before trial 2: `create-image-pixen`. */
  endpoint?: BaselineEndpoint
  status: number
  price: number
  cost: number
  size?: { width: number; height: number }
  error?: string
}

export interface BaselineOptions {
  imageService?: string
  key?: string
  call?: ModelCall
  clock?: () => number
  timeoutMs?: number
  /** The wait between two reads of a background job. Default 5000. */
  jobWaitMs?: number
}

export interface BaselinePick {
  slot: string
  option: number
  scores: readonly (number | null)[]
  /** The endpoint of an animation or floor slot. Absent for a plain slot. */
  via?: 'animate-with-text-v3' | 'create-tileset'
}

/** The action text of an animation: the description of its first frame slot and the loop text. */
export const actionText = (animation: SlotAnimation, first: AssetSlot): string

export type Terrain = 'lower' | 'upper'

export interface Corners {
  NW: Terrain
  NE: Terrain
  SW: Terrain
  SE: Terrain
}

/** The corners of each floor slot. Throws a `RunError` for a slot with two corner patterns. */
export const floorCorners = (floor: SlotFloor): ReadonlyMap<string, Corners>
```

Owner: `@thrashplay/wishem-fake-image-service`.

```ts
export const FAKE_ANIMATE_PATH = '/v2/animate-with-text-v3'
export const FAKE_TILESET_PATH = '/v2/create-tileset'
/** The read of a tileset is `GET /v2/tilesets/<id>`. */
export const FAKE_TILESETS_PATH = '/v2/tilesets'

export interface FakeImageServiceOptions {
  // ...the current options
  /** The pictures of a completed animate job. Default 4. */
  frames?: number
  /** The index of a corner pattern that a tileset leaves out (NW 8, NE 4, SW 2, SE 1; a set bit is upper). */
  dropTile?: number
  /** `failed`: each job of an animate or tileset request ends as failed. Default `completed`. */
  jobEnd?: 'completed' | 'failed'
}
```

The animate and the tileset paths always answer 202 with a job, as the real service does. The first `job` reads (default 0) give `processing`. A completed animate job has `frames` pictures. After the tileset job completes, `GET /v2/tilesets/<tileset_id>` gives `{ tileset: { total_tiles, tile_size, tiles: [{ id, name, corners, image: { type, base64, format } }] }, metadata: {} }` with the 16 patterns in index order, less `dropTile`. Each picture uses the next file of `images`. An animate body with no `first_frame.base64` or no `action`, and a tileset body with no `lower_description` or no `upper_description`, get 422 with `detail`.

## Data Model

Modified: `RunFacts` (`visionSha256`), `BaselineLine` (`endpoint`), `BaselinePick` (`via`). New: the units of the arm (internal), `Corners`.

```mermaid
classDiagram
  class RunFacts {
    visionSha256?
    leakCheck
  }
  class BaselineResult {
    picks
    skipped
    cost
  }
  class BaselinePick {
    slot
    option
    via?
  }
  class BaselineLine {
    slot
    option
    endpoint?
  }
  class Unit {
    kind
    name
    slots
  }
  class Corners {
    NW
    NE
    SW
    SE
  }
  BaselineResult "1" --> "*" BaselinePick
  Unit "1" --> "*" BaselineLine : requests
  Unit "1" --> "0..*" Corners : floor slots
```

## The flow of an animation option

```mermaid
sequenceDiagram
  participant Arm as baseline arm
  participant Svc as image service
  Arm->>Svc: POST create-image-pixen (plain prompt of frame 1)
  Svc-->>Arm: 200 image
  Arm->>Svc: POST animate-with-text-v3 (first_frame, action, frame_count 4)
  Svc-->>Arm: 202 background_job_id
  loop every 5 s, within 300 s
    Arm->>Svc: GET background-jobs/<id>
    Svc-->>Arm: processing | completed | failed
  end
  alt completed with 4 images
    Arm->>Arm: write the option of each frame slot
  else failed, fewer than 4 images, or time limit
    Arm->>Arm: a record line with error; no option
  end
```

The floor option is the same with `create-tileset`, then `GET tilesets/<tileset_id>` after the job completes.

## Examples

A baseline of a trial 2 run (fake service, after the judge):

```text
$ wishem-image-trial baseline /t/run-2
baseline: 8 options for each slot
player-ship     option 4  score 71.2  gates pass
enemy-a         option 2  score 66.0  gates pass  via animate-with-text-v3
enemy-a-2       option 2  score 63.4  gates fail  via animate-with-text-v3
floor-edge-n    option 5  score 58.9  gates pass  via create-tileset
set             score 64.1
cost: $2.4810 for 128 requests (3 failed), apart from the budget of the run
```

One line of `private/baseline.jsonl`:

```json
{
  "at": "2026-12-19T10:02:11.000Z",
  "slot": "enemy-a",
  "option": 2,
  "endpoint": "animate-with-text-v3",
  "status": 202,
  "price": 0.08,
  "cost": 0.0412
}
```

A refused init:

```text
$ wishem-image-trial init /t/run-2 --project /t/copy --config /k/run-config.json --brief /k/brief.md --criteria /k/criteria.txt --vision /k/vision.md
init: an open vision needs leakCheck off
$ echo $?
1
```

The report of `evaluate`: `- Leak check: off`, then `- Vision: open`.

## Failure Modes

| Failure                                         | Behavior                                                                                              | Recovery                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A plain request of a first frame fails          | A record line with `error`; no animate request for that option.                                       | Run `baseline` again: it requests only the missing options.           |
| An animate or tileset job fails                 | A record line with `error` `The background job failed.`; the cost of the job or 0.                    | As above; the kept first picture saves the plain request.             |
| A job does not complete in 300 s                | A record line with status 504 and the price as the cost.                                              | As above. The job can still complete at the service and be charged.   |
| An answer with fewer than 4 frames              | A failed request.                                                                                     | As above.                                                             |
| A tileset with no tile for a pattern            | A failed request; no floor slot gets that option.                                                     | As above.                                                             |
| 401 or 402 at a request or a read               | The arm stops with `the image service refused the request: <status>.`                                 | The owner corrects the key or the credit, then runs `baseline` again. |
| The service is not reachable                    | The arm stops with `the image service is not reachable.`                                              | Run `baseline` again.                                                 |
| `pro` refused for the plan of the account (4xx) | Each floor option is a failed request; the floor slots have no option, and the report says so.        | Owner decision 7: change `mode` to `standard` in a follow-up change.  |
| Two runs of `baseline` at one time              | Not prevented, as before. Each writes its own option files; a second request of an option can happen. | The operator runs one `baseline` for each run.                        |

Each request is a paid call and is not idempotent at the service. The arm writes the option files before the next request and skips each complete option, so a repeated `baseline` does not pay again for a complete option.

## Package Impact

| Package                                 | Published | Bump  | Why                                                                                    |
| --------------------------------------- | --------- | ----- | -------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-trial`        | private   | minor | `init --vision`, the vision in the designer prompt, the endpoints of the baseline arm. |
| `@thrashplay/wishem-fake-image-service` | private   | minor | The animate path, the tileset path, and the read of a tileset.                         |

No breaking change: a run with no `--vision` and a manifest with no animation or floor work as before.

## The architecture document

The baseline arm already calls the image service. The change adds endpoints of the same external system, and no container, store, package, or dependency. No task changes `docs/architecture/README.md` or runs `render.mjs`.

## Rules of the tests

- Run the type check, lint, and the tests of each package through `heavy.mjs`, one package for each command.
- Each baseline test uses the fake image service (`startFakeImageService`, port 0) and the fake model call of the current tests. No test calls the real service.
- A test of a job sets `jobWaitMs` to 1 or less, so no test waits 5 s.
- Tests of the vision use the marker texts `fake-vision-5e2a`, `fake-brief-7c1d`, and `fake-criteria-2b9e`, and check that `run.json`, the report, and the record hold no marker.
- `floorCorners` and `actionText` get tests with a manifest object, not with the fixture files.

## The test guide

The results are the results after the change. Steps 1 to 6 are automated tests (named in each step).

1. `init` with `--vision` and `leakCheck` `off`. Result: `private/vision.md` has the bytes of the file, and `run.json` has `visionSha256` and no vision text (`run.test.ts`).
2. `init` with `--vision` and no `leakCheck`. Result: `init: an open vision needs leakCheck off`, exit code 1, no folder (`run.test.ts`).
3. `designerPrompt` of a run with an open vision. Result: the brief, `## The vision`, the vision, `## Your files`, in this order (`designer.test.ts`).
4. `baseline` of a run with an open vision, one plain slot, the animation `enemy-a`, and the floor, on the fake service. Result: 8 plain requests for the slot, 8 plain and 8 animate requests for `enemy-a`, 8 tileset requests, each frame slot and floor slot with 8 option files at slot size, and the picks of one option for the animation and for the floor (`baseline.test.ts`).
5. `baseline` with `jobEnd` `failed`, then again with `jobEnd` `completed`. Result: the first run has failed lines; the second run sends no plain request of a first frame that has its `.first.png` file (`baseline.test.ts`).
6. `evaluate` and `compare` of a run with an open vision and a run with a hidden vision. Result: `- Vision: open` in the report, and `differs: vision` (`evaluate.test.ts`, `compare.test.ts`).
7. The first real baseline of trial 2 (#2671, with the approval of the owner). Result: the animate answers hold 4 frames, and each floor slot has a tile. (Done in #2671, not in this change.)

## Owner decisions (recommendations)

These are open. The plan uses the recommendation of each. The lead records the answer of the owner.

1. **The vision file.** Recommendation: a file of the trial kit given as `--vision`; the owner can give the criteria file, so that the designer, the baseline arm, and the judge read one text. Option: a key of the configuration that makes the criteria file the vision.
2. **A vision above the limit of the plain endpoint.** Recommendation: the arm stops before the first request when a plain prompt is above 2000 characters, so the arm never gets a cut vision. Option: cut the vision at the limit, which breaks "the same full vision".
3. **The action text of an animation.** Recommendation: the description of the first frame slot and the loop text, with no vision text (the first picture carries the look). Option: the vision text in the action, which needs a vision of at most about 900 characters.
4. **`enhance_prompt` of the animate endpoint.** Recommendation: `true`, as the best output of the service, for 0.05 generations more for each request. Option: `false`.
5. **The explosion.** Recommendation: the animate endpoint, as for the enemies. Option: the endpoint `vfx`.
6. **The second base tile and the second patch tile.** Recommendation: the same tile as the first, because the tileset has one tile for each corner pattern. Option: a second tileset request for each option, with the base tile of the second set as `floor-base-2`.
7. **The tileset mode.** Recommendation: `pro` (the richest tiles; the account already uses Pro endpoints). Option: `standard`, which is cheaper and works on each plan.
8. **The pick of an animation and of the floor.** Recommendation: the highest mean picture score of the slots of the unit. Option: the animation score of the judge of #2666, after that change merges.

## Risks / Trade-offs

- [The answer shape of `animate-with-text-v3` and of `GET /tilesets/<id>` is from the OpenAPI document, not from a recorded answer.] → Test guide step 7 (#2671) checks it on the first real baseline. A different shape gives failed lines, not wrong pictures.
- [Images 1 to 4 of the animate answer can be 4 new frames after the first picture, not the first picture and 3 frames.] → Both give 4 frames of one motion from one request. Step 7 records which; a change of the frame order is one line.
- [The arm is slower: an animate or tileset job takes 30 to 180 s, and the arm sends its requests one at a time.] → 40 jobs at about 2 minutes is about 80 minutes. The arm runs after the run, and a repeated `baseline` reuses each complete option.
- [The prices of the new endpoints are not in the price table.] → The price of a line is the highest price of the table (`createPricer` for an unknown endpoint). The cost is `usage.usd` of the service when it gives one.
- [The judge sees 12 floor pictures and 4 frames for each option: about 2.5 times the judge calls of trial 1.] → The judge calls use the login of the owner, not the image budget. The report gives the count of model calls.
- [#2665 and #2666 also change `baseline.ts` (the `gateOnlySlots` call, the sheet).] → This change keeps the final check call as it is. The change that merges second resolves the text.

## Migration Plan

None. A trial 1 run uses the commit of its pin. A run with no `--vision` works as before.
