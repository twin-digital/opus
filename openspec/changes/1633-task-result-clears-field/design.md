# Design

## Context

See proposal.md, "Why". The current state on `main`:

- `writeResult` (`update/src/task-result.ts`) already applies `undefined` of an own prop and of a name of `through` as a `clear-field` write (`through.ts`, `throughWrites`). The pure handler path (`update.ts`, the call with no options) uses this.
- `runTask` (`update/src/run-task.ts`) checks the result with `checkResult`. `isJsonData(undefined)` is `false`, so a result with an `undefined` value gives `{ error: 'The task gives a value that is not JSON data.' }`.
- The outcome goes from the task process to the construct manager over IPC with `serialization: 'json'` (`construct-manager/src/task-process.ts`). The hub copies each payload as JSON (`hub/src/hub.ts`, `copyPayload`), and the record holds that copy. `undefined` cannot cross either step.
- `FieldValue` of `wishem-core` has no `null`. `PropValue` of `wishem-scripts` has `undefined`, so the types of a task result already permit `undefined`.
- The select step `Latest` of `agent/guide/generators.md` pushes only the names of `PUSHED` that the candidate gives. The target keeps a stale `prompt`.

## Goals / Non-Goals

**Goals:**

- A script clears a field from a task with `undefined`, with the same words as a pure handler.
- The clear survives the IPC step, the hub copy, the record, a rewind, and a replay.
- `Latest` clears each name of `PUSHED` that it does not write a value to.

**Non-Goals:**

- No change of the result of a pure handler. A `null` of a pure handler stays refused, as on main: `not a prop value` for an own prop, and the refusal of the store for a name of `through`.
- No change of `undefined` at other places of a task result (`newAssets`, a list item, a note). These stay `not JSON data`.
- No change of the public types of `wishem-scripts`.

## Decisions

### D1. The wire form of a clear is `null` at two places

`runTask` replaces `undefined` with `null` at exactly two places of the result: the value of an own key (each key but `through` and `newAssets`), and the value of a name of `through.<prop>` when `through` and `through.<prop>` are plain objects. It does this in `checkResult`, before `isJsonData`, on a new object. It does not change the object of the script. `isJsonData` then checks the copy, so `undefined` at each other place still gives `NOT_JSON`.

Alternative: a separate list of clears in the payload (`clears: { props, through }`). Rejected: it adds a key to `TaskOutcome`, `TaskResultPayload`, the IPC message, and `madeOf`, and the record holds the same fact two times. `null` is free, because `FieldValue` has no `null`.

Alternative: a marker object such as `{ $clear: true }`. Rejected: a script can return the same object, and it needs a check in each reader.

### D2. `runTask` refuses a `null` of the script at the two places

Before D1, `checkResult` looks at the same two places. A `null` of the script there gives `{ error }`:

- own prop: `The value of the prop "<name>" is not a prop value.` (the text of `writeResult`);
- name of `through`: `The value of "through.<prop>.<name>" is not a prop value.`

So only `undefined` clears, as for a pure handler, and the update subsystem can read each `null` at these places as a clear. Write the two texts inline, as `writeResult` does.

### D3. `writeResult` reads `null` as a clear for a task result

`WriteResultOptions` gets `clearNull?: boolean`. With `true`, `writeResult` makes a copy of `result` in which `null` at the two places of D1 is `undefined`, and goes on with the copy. The task path in `update.ts` passes `{ newAssets: true, clearNull: true }`. The pure handler path passes nothing. A `null` of a pure handler stays refused, as on main: `not a prop value` for an own prop, and the refusal of the store for a name of `through`. `madeOf` keeps its code: it reads only the keys of `result`, and a cleared prop keeps its key.

### D4. `Latest` pushes `undefined` for each name of `PUSHED` that it does not write

In `generators.md`, the select step builds `shared` from each name of `PUSHED`, with the value of the candidate field or `undefined`:

```ts
const shared = Object.fromEntries(PUSHED.map((name) => [name, fields[name]])) as Partial<Refs['target']>
```

The text of "## The select step" replaces "The target keeps its other fields, because a task cannot clear a field." with: "Each other name of `PUSHED` gets `undefined`, which clears the field of the target, so the target holds no stale value." Line 28 of the topic ("The rule of the push of one image") adds: "A shared field that the image component does not give is cleared." The topic `tasks` adds, after "A task that returns no value, or `undefined`, writes nothing.", a paragraph with the rule and the two error texts of D2.

## Interfaces

Package `@thrashplay/wishem-update` (private):

```ts
// task-result.ts
export interface WriteResultOptions {
  readonly newAssets?: boolean
  /**
   * `true` for the payload of `tasks/result`: `null` of an own prop or of a name of `through` clears the field.
   */
  readonly clearNull?: boolean
}
```

`runTask`, `TaskOutcome`, and `TaskResultPayload` keep their signatures. The value of `TaskOutcome.result` can now hold `null` at the two places of D1.

## Sequence

```mermaid
sequenceDiagram
  participant S as task handler
  participant R as runTask (task process)
  participant M as construct manager
  participant H as hub (record)
  participant U as update subsystem
  S->>R: { prompt: undefined }
  alt a null of the script at a place of D1
    R-->>M: { error: not a prop value }
  else
    R->>M: { result: { prompt: null } } (IPC json)
    M->>H: tasks/result { result: { prompt: null } }
    H->>U: apply (and again at a replay)
    U->>U: writeResult(clearNull) -> clear-field
  end
```

## Examples

The terminal of the workbench for step 7 of "The test guide" (input numbers vary):

```
wishem: the task changed of c_latest started
wishem: the script Latest set bytes of c_pi in the product (input 41, tasks/result)
wishem: the script Latest cleared prompt of c_pi in the product (input 41, tasks/result)
wishem: the task changed of c_latest ended
```

An error case: a script returns `{ through: { target: { prompt: null } } }`:

```
wishem: the task changed of c_latest failed: The value of "through.target.prompt" is not a prop value.
```

## Failure Modes

| Failure                                                       | Behavior                                                                           | Recovery                       |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------ |
| The script returns `null` at a place of D1                    | `runTask` gives `{ error }`; no write                                              | The script returns `undefined` |
| `undefined` at another place                                  | `NOT_JSON`, as on `main`                                                           | The script removes the key     |
| A clear of a field with no value                              | No write (the check of `writeResult` and `throughWrites`)                          | None needed                    |
| A clear through a reference that is not valid                 | `ReferenceWriteError`, as for a set                                                | As on `main`                   |
| A record made before this change with `null` at a place of D1 | On `main` that result failed with `not a prop value`; a replay now applies a clear | See "Risks / Trade-offs"       |

The writes of one task result apply as one input, so a refused write rolls back the clears too. The result is recorded, so a replay is idempotent.

## Package Impact

| Package                                                                                                                                                                                                                                    | Published | Bump  | Why                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-update`                                                                                                                                                                                                                | private   | minor | A task result clears a field with `undefined` (D1 to D3). Changeset `1633-01`.                                                    |
| `@thrashplay/wishem-agent`                                                                                                                                                                                                                 | private   | minor | The select step `Latest` clears stale fields; the topic `tasks` gives the clear (D4). Changeset `1633-02`.                        |
| `@thrashplay/wishem-bench`, `-docs-check`, `-construct-manager`, `-workbench-app`, `-three-renderers`, `@thrashplay/wishem`, `-command`, `-workbench`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-sample-product`, `-trial-game` | private   | patch | Dependents of `wishem-update`: a task that they run clears a field with `undefined`. Changeset `1633-03`, one consumer changeset. |

`1633-03` also covers the dependents of `wishem-agent` (`-docs-check`, `-workbench-app`, `-three-renderers`, `@thrashplay/wishem`), which are in the list. The list is the output of `pnpm ls -r --depth -1 --filter "...@thrashplay/wishem-update"` on 2026-12-09; check it again before the changeset.

## The test guide

The results are the results after the change. Use Node.js 26 and the root of the repository. The names `<G>`, `<L>`, `<I>`, `<P>`, `<PI>`, `HAND`, and `SHOW` have the meanings of "The test guide" of the archived change `2026-12-09-1615-select-pushes-shared-image-fields`.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Exit code 0.
2. Do steps 2 to 6 of the test guide of #1615. The results are the same. `SHOW` prints `{"bytes":"<hash of PNG 4>","prompt":"a small red fox"}`.
3. Run `HAND` with `<L> <I> plain`. It prints `true`. The terminal shows `the task changed of <L> started`, one line `set` and one line `cleared prompt` for `<PI>`, and `ended`. `SHOW` prints `{"bytes":"<hash of PNG 1>","prompt":null}`.
4. Run `HAND` with `<L> <I> other`. It prints `true`. The terminal shows one line `set` and no line `cleared` for `<PI>`. `SHOW` prints `{"bytes":"<hash of PNG 2>","prompt":null}`.
5. Click `Generate` (batch 1, prompt "a small blue fox"). The terminal shows one line `set` for `bytes` and one for `prompt` of `<PI>`. `SHOW` prints `{"bytes":"<hash of PNG 6>","prompt":"a small blue fox"}`: a later push sets the cleared field again.
6. Rewind to the input of step 4 with `link-rewind.ts`, as in step 12 of #974. `SHOW` prints `{"bytes":"<hash of PNG 2>","prompt":null}`. Rewind to the input before step 3. `SHOW` prints `{"bytes":"<hash of PNG 4>","prompt":"a small red fox"}`: the rewind restores the cleared value.
7. Stop the workbench with Ctrl+C, and start it again with the same folders. The replay gives the state of step 6. `$W/service.log` has no new line.
8. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts`. It gives `1 passed`. A run on Node.js 24 is `not run: not installed`.

Automated test: `start.generators.guide.test.ts`, changed. Steps 7, 8, and 9 of the test change. Steps 7 and 8 check the results of steps 3 and 4 above: `productImage(P)` gives `[H1, undefined]` and `[H2, undefined]`, and the count of `latestLines('cleared')` for the product image grows by 1 at step 7 and by 0 at step 8. Step 9 expects `[H2, undefined]`. Change the comments at lines 479 and 491. The test keeps its rewind check, and adds no wait. The limits of the table of #1615 do not change, so the test timeout stays 360 s. The test kills each process that it started, on a pass and on a failure. No hold point is needed: it sends no signal and no event during a start. The rewind of the guide test restores `a small blue fox` over `a small green fox`. The rewind of a clear (a value against no value) is the test of Task 1.1 in `tasks.replay.test.ts`, which is the automated test of step 6 of the test guide.

## Other work and open bugs

- #954 (marker issue of `[WSH] Image generation`): the push of one image now clears stale fields. No other change.
- #1615 (closed): its test guide steps 7 and 8 change their results, as this change says.
- Open `Bug` issues of `app:wishem` on 2026-12-09: none touches `run-task.ts`, `task-result.ts`, `through.ts`, `generators.md`, or `start.generators.guide.test.ts`. #1843 and #1842 touch the generator view, not the select step.
- #1058: the pure handler path. D3 copies the result only with `clearNull`, which is the task path. A task result has already passed `isJsonData` in `runTask`. No change.
- #1864 (a write that a cycle refused; `update.ts`): not touched.

## Risks / Trade-offs

- [A record from before this change holds a task result with `null` at a place of D1, which failed with `not a prop value`. A replay now applies a clear, so the replay differs.] → The case needs a script that returned `null`, which the types of `wishem-scripts` refuse. Accept it, and name it in the changeset of `1633-01`.
- [A hand-made `tasks/result` through the link can send `null` and clear a field.] → It is the same right as `undefined` in a script, and the input is recorded.
