# Design

## Context

See proposal.md - Why. The limits of a run are in `limits` of the run configuration (`src/config.ts`), and `init` copies them to `private/run.json`. Three parts read them:

- The gateway (`src/gateway.ts`) checks each image request in this order: the start, the time, `slotUsd`, `runUsd`, the target. It finds the slot of a request from `x-wishem-target`: the component, its asset, the asset file, and the manifest slot with that file. It keeps the cost of the run and of each slot in memory, and it reads them again from `private/gateway.jsonl` at each start.
- The model command (`src/model-command.ts`) refuses a call of the phase `run` when the count of the model calls of that phase is `modelCalls`. The judge calls of `submit` and the calls of the in-app agent have the phase `run`. So `modelCalls` is also a cap on the submits: at the safety stop, `submit` cannot judge, and the run ends with `model-calls`.
- `submit` and `status` (`src/submit.ts`) read `minutes` and `runUsd` only.

`compare` prints `limits` when two runs differ in them. A run folder of trial 1 has no slot group and a number in `modelCalls`. The fixture of trial 2 (#2664) is not merged yet. Its slot names come from the private trial files of the owner.

## Goals / Non-Goals

**Goals:**

- The operator can give a run of image trial 2 the limits of #2669: `runUsd` 25, `groupUsd` 3, `minutes` 300, and no safety stop of the model calls.
- A slot group has one image limit for all of its slots.
- A run folder of trial 1 works with no change.

**Non-Goals:**

- No change to the manifest `asset-slots.json` or to `@thrashplay/wishem-trial-game`.
- No group line in `status`, and no group field in the lines of `private/gateway.jsonl`.
- No new dollar limit on the model calls.
- The slot groups of the trial 2 fixture. #2664 makes the fixture, and the operator writes its groups into the run configuration of each run.
- The limits of the dry run of trial 2 (5 USD, 1.5 hours). #2671 sets them in its run configuration.

## Decisions

### D1: The run configuration holds the slot groups

`limits.groups` maps the name of a group to a list of slot names. The gateway finds the group of a slot from this map.

- Alternative: a field `group` on each slot of the manifest `asset-slots.json`. The judge of #2666 could read it too. Rejected for this change: the manifest belongs to the fixture of #2664, which is not merged, and the trial-game capability has no main spec yet (change 2507 is not archived). The run configuration is already where the operator writes the values of a trial. If #2666 needs the groups too, that change can move them to the manifest and let `init` read them from there.
- The groups are in `limits`, so `compare` shows a difference in the groups with no change to `compare`.

### D2: `groupUsd` is a new key, and `slotUsd` stays

`groupUsd` is the limit of one group. `slotUsd` stays the limit of one slot, and it applies to each slot, also a slot of a group. For trial 2 the example sets `slotUsd` 3 and `groupUsd` 3. Then a slot with no group can use 3 USD, and a group can use 3 USD for all of its slots.

- Alternative: one key for "the limit of one slot group", where a slot with no group is a group of its own. Rejected: it changes the meaning of `slotUsd` in the `run.json` of trial 1, and the gateway of a trial 1 run reads it.
- `groupUsd` is optional. It is required only when `groups` has one group or more, so a group never has no limit.

### D3: The cost of a group is the sum of the costs of its slots

The gateway already keeps the cost of each slot, also after a restart. The cost of a group is the sum over its slots at the time of the check. No new state and no new record field are necessary. A request reserves its price on its slot, so a reserved price also counts for its group.

### D4: The order of the checks

Start, time, slot, group, run, target. The group check comes after the slot check, so a request over both limits gives the smaller scope first, as the slot check does before the run check. The main spec lists the run check before the slot check, but the code checks the slot first; the delta states the order of the code.

### D5: `modelCalls` `null` means no safety stop

`modelCalls` stays a required key. The value `null` turns the safety stop off. A missing key stays a fault, so a run configuration cannot lose the safety stop by a typing error.

- Alternative: a missing `modelCalls` means no safety stop. Rejected for the reason above.
- Alternative: a separate cap on the count of submits. Rejected: #2669 asks for no cap on submits, and the only cap on submits is the safety stop.
- With `null`, the time limit (`minutes`) is the only limit on the model calls. The judge calls use the login of the owner, and no dollar limit applies to them (as before).

### D6: The example configuration holds the limits of trial 2

`run-config.example.json` gets the trial 2 limits and example groups of the current fixture slots: `enemy-a` (`enemy-a`, `enemy-a-2`) and `shield-block` (`shield-block`, `shield-block-2`, `shield-block-3`). The example test checks the group slots against the manifest of the fixture. When #2664 changes the slot names, that change updates the example groups and the test shows it.

## Interfaces

Package `@thrashplay/wishem-image-trial`, `src/config.ts`:

```ts
export interface RunLimits {
  runUsd: number
  slotUsd: number
  minutes: number
  /** `null`: no safety stop of the model calls. */
  modelCalls: number | null
  /** The slot groups: the name of a group to its slot names. Absent: no group. */
  groups?: Readonly<Record<string, readonly string[]>>
  /** The limit of one slot group. Present when `groups` has a group. */
  groupUsd?: number
}

export interface RunConfig {
  // ... the other keys do not change
  limits: RunLimits
}
```

Package `@thrashplay/wishem-image-trial`, `src/gateway.ts` (module-private):

```ts
/** The group of `slot` in `limits.groups`, or undefined. */
const groupOf = (limits: RunLimits, slot: string): string | undefined
```

## Data Model

`RunLimits` is new as a named type. `RunConfig` is modified. `run.json` (`RunFacts`) holds the new keys.

```mermaid
classDiagram
  class RunConfig {
    trial
    run
    slots
    limits
  }
  class RunLimits {
    runUsd: number
    slotUsd: number
    minutes: number
    modelCalls: number | null
    groupUsd?: number
    groups?: Record~group, slot[]~
  }
  class RunFacts {
    project
    createdAt
  }
  RunFacts --|> RunConfig
  RunConfig *-- RunLimits
```

## The flow of a refused request

```mermaid
sequenceDiagram
  participant S as Generate stage (workbench of the copy)
  participant G as Gateway of the run
  participant P as Image service
  S->>G: POST /v2/... x-wishem-target
  G->>G: locate asset and slot, then the group of the slot
  alt slot cost + price > slotUsd
    G-->>S: 402 The limit of the slot ...
  else group cost + price > groupUsd
    G-->>S: 402 The limit of the group ...
  else run cost + price > runUsd
    G-->>S: 402 The limit of the run ...
  else in the limits
    G->>P: forward with the real key
    P-->>G: answer with usage.usd
    G-->>S: answer
  end
```

## Examples

`init` with a group that has no limit:

```
$ wishem-image-trial init /home/ana/trials/t2-run-1 --project /home/ana/trials/t2-copy-1 --config t2-run-1.json --brief /home/ana/kit/brief.md --criteria /home/ana/kit/criteria.md
init: t2-run-1.json: limits.groupUsd is missing
$ echo $?
1
```

`init` with a slot that the manifest does not have:

```
init: t2-run-1.json: limits.groups names no slot of the manifest: floor-13
```

A request over the limit of a group (body of the 402 answer, which the stage shows as its problem):

```json
{ "detail": "The limit of the group enemy-a is $3.00: $2.95 is spent, and this request can cost $0.08." }
```

The line in `private/gateway.jsonl`:

```json
{
  "at": "2026-12-20T10:41:07.512Z",
  "method": "POST",
  "path": "/v2/create-image-pixen",
  "asset": "a-17",
  "slot": "enemy-a-2",
  "price": 0.08,
  "status": 402,
  "refused": "The limit of the group enemy-a is $3.00: $2.95 is spent, and this request can cost $0.08."
}
```

`status` of a run with `modelCalls` `null` after 40 submits does not change:

```
open
minutes left: 112
image money left: $9.35
submits: 40
last: submit 40: fail
```

## Failure Modes

| Failure                                                       | Result                                                                                                                             | Recovery                                                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The gateway stops and starts again during a run               | The start reads `private/gateway.jsonl` again; the cost of each slot, so of each group, is the same as before                      | None necessary                                                                            |
| The manifest of the copy cannot be read                       | The gateway finds no slot, so no slot limit and no group limit applies; the run limit still applies (as for the slot limit before) | The operator checks the copy; `init` already refused a configuration with an unknown slot |
| Two requests of one group arrive together                     | Each check reserves the price on its slot before the forward, so the second check sees the first price                             | None necessary                                                                            |
| A job answer gives a cost higher than the price               | The group cost goes over `groupUsd` by that difference; the next request of the group is refused                                   | Same as for the slot limit                                                                |
| `modelCalls` `null` and the in-app agent loops on model calls | The time limit ends the run at `minutes`; no dollar cost applies to a model call                                                   | The operator runs `status` every 5 minutes and can stop the designer agent                |

The checks are read-only on the record; the gateway writes one record line for each request, as before. A refused request is not forwarded, so it has no cost.

## Package Impact

| Package                          | Published or private | Bump  | Why                                                                                                                                                               |
| -------------------------------- | -------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-trial` | private              | minor | New keys `limits.groups` and `limits.groupUsd`, the group limit of the gateway, and `modelCalls` `null`. No breaking change: a trial 1 configuration stays valid. |
| `@thrashplay/wishem-docs-check`  | private              | patch | Dev dependent of image-trial; no behavior change.                                                                                                                 |

## The test guide

Each step has an automated test (see tasks 1.2, 2.1, and 2.2). Each result is the result after the change.

1. `init` with a group and no `limits.groupUsd`. Result: `init: <file>: limits.groupUsd is missing` and exit code 1. Test: 2.1.
2. `init` with a group slot `floor-13`. Result: `init: <file>: limits.groups names no slot of the manifest: floor-13` and exit code 1. Test: 2.1.
3. `init` with the two example groups, then `start` with a fake image service. Result: `run.json` holds `groups` and `groupUsd`. Record $1.40 for `enemy-a` and $1.55 for `enemy-a-2`, then send a request for `enemy-a-2` at $0.08. Result: status 402 with the text of the group limit. Test: 2.2.
4. Stop the gateway and start it again. Send the same request for `enemy-a`. Result: the same refusal, because the cost of each slot is read again from `private/gateway.jsonl` (1.40 and 1.55, not the start value 0). Test: 2.2.
5. `modelCalls` `null` with 500 model calls of the phase `run` in the record. Result: the model command runs the fake Claude command. With the time ended. Result: exit code 3 and `The time of the run ended.` Test: 1.2.

## Risks / Trade-offs

- [The groups of the fixture of #2664 are not known yet] → The operator writes them in the run configuration of each run; `init` refuses a slot name that the manifest of the copy does not have.
- [No safety stop of the model calls] → The time limit of 300 minutes stays, and the operator watches `status`. The dry run of #2671 shows the count of the model calls before run 1.
- [The 2668 plan (#2673) also changes the README of the package and the procedure spec] → This change modifies other requirements of those specs; the second merge resolves the README text by hand.
- [The designer does not see the cost of a group in `status`] → The 402 text names the group and the money spent. A group line in `status` is a follow-up if the dry run shows a need.

## Owner decisions (recommendations)

The owner has not decided these points. The plan uses the recommendation of each.

1. **Where the groups are (D1).** Recommendation: in `limits.groups` of the run configuration. Alternative: a `group` field in the manifest, shared with the judge of #2666.
2. **`slotUsd` for trial 2 (D2).** Recommendation: `slotUsd` 3, the same as `groupUsd`, so a slot with no group gets 3 USD. Alternative: a lower `slotUsd`, for example 1.5 as in trial 1.
3. **How to turn off the cap on submits (D5).** Recommendation: `modelCalls` `null`, with the key still required. Alternative: a very high number, which keeps a safety stop.
4. **The cost of a group in `status`.** Recommendation: not in this change. Alternative: one line `group <name>: $<left> left` for each group.
