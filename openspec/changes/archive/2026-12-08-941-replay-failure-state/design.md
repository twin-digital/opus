# Design

## Context

See proposal.md, "Why".

The workbench construct runs the handlers of its scripts in the workbench script process. The update proxy (`createUpdateProxy`, `nodejs/wishem/construct-manager/src/script-host/proxy.ts`) is the model subsystem `update` of the workbench construct. For each input, it makes one synchronous call to the script process and keeps the answer in a `WeakMap` that the recorded input is the key of (`keep`). After a failure of the process, the proxy is down. A replayed input then gets its kept answer, and the proxy makes no call.

A rewind replays the inputs of the record. While the process runs, the proxy calls the process again for each replayed input, and `keep` replaces the kept answer with the new answer. When the call of a replayed input fails (timed out, ended, closed, an answer `error`, or an unknown answer), `keep` replaces the kept answer of the first run with a fault part (`faulted`): no writes, no marks, and the fault of the process. A later rewind while the process is down gives that fault part.

### How `main` was checked

Item 1 (reproduced on `main` at b3266374). A temporary test in `construct-manager/src/script-host/` used a real hub, `createUpdateProxy`, `createWritesStore`, and a fake call. Each rename adds 1 to `renames`. The history was `update/start` (1) and the renames `T2` to `T5` (2 to 5). Then the call for the input 3 gave `{ kind: 'ended', code: 3, signal: null }`.

- `hub/rewind` to 4: the replay call of the input 3 failed, and the proxy went down.
- `hub/rewind` to 3 while down: the title was `T3`, `renames` was `1` (first run: `2`), and the part `update` held the fault `The workbench script process ended with the exit code 3.` (first run: no fault). The test failed.

Item 2 is fixed on `main` by #1070. The proof is in `design-record.md`.

## Goals / Non-Goals

**Goals:**

- A rewind while the process is down gives the state of the first run at its target, also after a failure during an earlier replay.

**Non-Goals:**

- A restart of the script process after a failure.
- A change to the scripts port or to the reload (item 2 is fixed).
- A change to the text of a requirement. The requirement "A rewind after a failure of the script process gives the kept answers" of `wishem/workbench/workbench-scripts` gives the behavior. The delta spec adds one scenario.

## Decisions

### D1. A failed call gives the kept answer of its input

When a call of the proxy fails, the proxy goes down (`goDown`) as now. Then it gives the kept answer of the input when it has one. It keeps and gives the fault part only for an input with no kept answer.

The two failure paths of `apply` change:

- a result that is not `reply` (`timed-out`, `ended`, `closed`);
- an answer `error`, and an unknown answer.

Each path calls `goDown` first, so that `failure` is set and `onDown` is called one time. Then it gives `answers.get(input) ?? keep(input, faulted(part, input, message))`.

The other paths do not change:

- An answer `part` or `same` replaces the kept answer. A replay gives the same answer while the process runs, because the part `update` holds the version of the code.
- An answer `refused` keeps nothing and throws `InputRefusedError`.
- The path for a down proxy (a kept answer, a refusal, or a fault part for a new input) does not change.

Result: after a failure during a replay, each replayed input gets the answer of the first run. The rewind gives the state of the first run at its target. Each later rewind while down gives the same state. The next new input (its `seq` is higher than each answered input) gets the fault part, as now. The workbench prints `the workbench scripts stopped: ...` one time, as now. After a failure during a replay, the target holds no fault, so `ScriptFault.tsx` of `workbench-app` shows no callout `The workbench scripts stopped` until the next new input. Only the terminal line shows.

The alternatives are in `design-record.md`.

### D2. No code for item 2

Item 2 is fixed on `main`. The pull request closes #941 and names #1070 and the test file `update/src/scripts-port.refused-load.test.ts`.

## Interfaces

No change. `createUpdateProxy`, `UpdateProxyOptions`, `UpdateProxy`, and the protocol of the script process stay the same.

## Sequence

```mermaid
sequenceDiagram
  participant C as Client
  participant H as Hub (workbench construct)
  participant P as Update proxy
  participant S as Script process
  C->>H: hub/rewind to 4
  H->>P: apply input 2 (replay)
  P->>S: apply
  S-->>P: part (same writes as first run)
  H->>P: apply input 3 (replay)
  P->>S: apply
  S--xP: ended (exit code 3)
  P->>P: goDown, onDown one time
  P-->>H: kept answer of input 3 (first run)
  H->>P: apply input 4 (replay)
  P-->>H: kept answer of input 4, no call
  C->>H: hub/rewind to 3
  H->>P: apply inputs 2 and 3 (replay)
  P-->>H: kept answers, no call
```

## Failure Modes

| Failure                                              | Behavior after the change                                                                                                                                                                                                                                                                         | Recovery               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| The process ends during the call of a replayed input | The proxy goes down. The input gets its kept answer. The rewind gives the first run. After a failure during a replay, the target holds no fault, so `ScriptFault.tsx` of `workbench-app` shows no callout `The workbench scripts stopped` until the next new input. Only the terminal line shows. | Restart the workbench. |
| The call of a replayed input times out               | The same. The message says that the process did not answer.                                                                                                                                                                                                                                       | Restart the workbench. |
| The process answers `error` or an unknown answer     | The same, with the message of the answer.                                                                                                                                                                                                                                                         | Restart the workbench. |
| The call of a new input fails                        | As now: the fault part, kept for that input.                                                                                                                                                                                                                                                      | Restart the workbench. |
| A replayed input with no kept answer, while down     | As now: `InputRefusedError`, and the hub rejects the rewind.                                                                                                                                                                                                                                      | None needed.           |

Each operation is idempotent: a second rewind to the same target while down gives the same state and makes no call.

## Package Impact

| Package                                | Published | Bump  | Why                                                              |
| -------------------------------------- | --------- | ----- | ---------------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private   | patch | The update proxy keeps the first-run answer after a failed call. |
| `@thrashplay/wishem`                   | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-agent`             | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-command`           | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-docs-check`        | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-pixi-page`         | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-product-build`     | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-renderer-godot`    | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-three-renderers`   | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-workbench`         | private   | patch | It uses the update proxy of construct-manager.                   |
| `@thrashplay/wishem-workbench-app`     | private   | patch | It uses the update proxy of construct-manager.                   |

## The test guide

The fault needs a failure of the script process during a replay. A person reaches a rewind of the workbench construct only through the undo of a wish, which needs the Claude command. So the steps use the test with real processes of Task 1: a real script process, a real workbench construct with a model folder, and a script `AppBar` that ends its process at its 6th call of `changed`. Run each command from the root of the worktree. The expected results are the results after the change. On `main`, step 4 fails with `renames` `1` and a fault.

1. Build the shared config one time: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm build --filter "./nodejs/devtools/*" --filter ./tooling/scripts`. Result: exit code 0.
2. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/construct-manager exec vitest run src/script-host/host-rewind.test.ts`. The test does steps 3 to 5.
3. The start and the renames `T2` to `T5` (4 calls of `changed`). Then `hub/rewind` to 4. Result: the replay calls `changed` for `T2` (call 5) and `T3` (call 6). The 6th call ends the process with the exit code 3. The rewind is accepted (input 6). The title is `T4`, `renames` is `3`, and the part `update` equals the part after the input 4 of the first run (no fault). The workbench prints `the workbench scripts stopped: ...` one time.
4. `hub/rewind` to 3 while the process is down. Result: the rewind is accepted (input 7). The title is `T3`, `renames` is `2`, and the part `update` equals the part after the input 3 of the first run.
5. `state.json` of the model folder. Result: in 10 seconds or less, it holds the title `T3` and `renames` `2`.
6. The test result. Result: `Test Files  1 passed`, and no script process is left (`untilNone` of the scripts folder gives `[]`).
