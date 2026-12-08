# Design

## Context

A tick of the model of the full size (`fullSizeModel()` and `moverScript()` of `@thrashplay/wishem-bench`) moves 9 movers and writes 18 fields (`x` and `y` of each mover). The limit 1 of the milestone `[WSH] Smooth motion` is a 95th percentile below 4 ms with one link client, at each step. The report of 2026-12-08 gives 10.38 ms, 10.84 ms, and 10.91 ms.

Each write of a handler goes through `store.apply` two times: in the write session of the update subsystem (`createWriteSession`, `update/src/task-result.ts`), so that the next handler reads it, and in the wrapped store (`createWritesStore`, `update/src/write-store.ts`), one `store.apply` for each item of `writes`.

`setField` and `clearField` of `core/src/store.ts` call `withFields`, which runs `validateModel` on the whole model (`check`) and freezes the result.

The profile of one tick and the prototypes are in `design-record.md`. `validateModel` takes 87 % of the tick. A scalar write without that check gives a 95th percentile of 1.14 ms. A batch write alone does not reach the limit 1. So D1 removes the check for a scalar write, and D2 and D3 are the batch write of the issue.

## Goals / Non-Goals

Goals:

- A tick of the model of the full size below 4 ms (95th percentile, one link client) at each step.
- The store has a batch write, and the update subsystem uses it.
- Each result, each refusal, each problem message, and each fault stay the same.

Non-goals:

- No change of the write session: a handler reads the writes before it, and a refused write stays the fault of its own handler.
- No change of `componentOf`, of the link, or of a renderer. After D1, `componentOf` is the largest cost (33 % of a tick of about 1 ms), and the tick is far below the limit.
- No fix of #1058. D1 applies only to primitive values, and a list value still goes through `validateModel`, so #1058 does not get worse.

## Decisions

### D1: A scalar write needs no check of the whole model

The store gets one function that checks one write (`checkWrite`, not exported). It does the checks of `locate` as now. Then:

- `set-field` of a field of the type `string`, `number`, or `boolean`, with a value that agrees with the type (`typeof` string; finite number; boolean): the store makes the new component with the value, and runs no `validateModel`.
- `clear-field` of a field of one of these three types: the store removes the value, and runs no `validateModel`.
- Each other write, and a scalar value that does not agree with its type: the store runs `withFields` as now. So the problems of a refused write come from `validateModel`, with the same message and path as now.

Reason: the part of a store is always a correct model (the first model and each applied input are checked). A value of one of the three types that agrees with its field has no reference, no hash, no `accept`, and no `requires`, so the model after the write is correct, and `validateModel` gives the same component. The test "the same result as the check of the whole model" in "Tests and fixtures" proves it.

The check of the byte index (`checkBytes`) runs after each input as now. The early return of an equal value stays before the check.

### D2: The input write-fields

`<id>/write-fields` with the payload `{ writes }`. Each item is `{ type: 'set-field', payload: SetFieldPayload }` or `{ type: 'clear-field', payload: ClearFieldPayload }`, the form of `StoreWrite` of the update package without `script` and `store`. `storeInputs(id).writeFields({ writes })` makes the input.

- The store applies the writes in order, each with `checkWrite` (D1), to one working model. A later write reads the earlier writes.
- The result is equal to the result of the writes as single inputs in the same order. An owner or a component that no write changes is the same object as before. The store copies each changed owner one time and freezes the result one time.
- When no write changes a value, the part is the same object.
- When a write is refused, the store refuses the whole input, and the part does not change. The problems are the problems of the first refused write. A path that starts with `payload` becomes `payload`, `writes`, the index of the write, `payload`, and the rest of the path. An item with no `payload` object gives a problem at `payload`, `writes`, the index, `payload`. A path of the model (`entities`, ...) stays the same.
- A payload with no `writes` list, or an item with a type that is not `set-field` or `clear-field`, is refused with a problem at `payload`, `writes` or at `payload`, `writes`, the index, `type`. An empty list keeps the part.
- With a byte index: when each write is a scalar write of D1, `checkBytes` runs one time after the last write, with the part before the input as `before`. Else it runs after each write, with the model before that write, as for single inputs. Reason: a scalar write changes no hash, and the byte index does not change during one input, so one check gives the same result. The problems of the one check have the paths of the model, as for a single input.

### D3: The wrapped store applies the writes of one input as one input

`createWritesStore` collects the items of `writes` whose store is its own store, in order. When the list is empty, it applies nothing (as now). Else it applies one `<id>/write-fields` input with these writes (without `script` and `store`), with the source and the sequence number of the input (as `writeInput` does now). An `add-asset` item is not a field write: the wrapped store applies it as its own input at its place in the list, and applies each run of field writes before and after it as one `write-fields` input, so the order of `writes` stays. When the store does not declare `<id>/write-fields` in `inputs`, the wrapped store applies one input for each write, as now. Reason: `createWritesStore` takes each `ModelSubsystem<Model>`, and a test can give a stand-in store.

`writeInput` stays exported. The write session does not change.

### D4: validateModel makes each pattern of an ID one time

`checkId` uses one regular expression for each prefix, made one time in the module (a `Map` from the prefix to the pattern). The messages do not change. Reason: the profile shows `new RegExp` for each ID as 30 % of the tick; the check of each other write (a list, a reference, a hash) and each other input still runs `validateModel`.

### D5: The report and the documents

After D1 to D3, the bench runs the 9 cases again, and `bench:report` writes `smooth-motion-measurement.md`. No code of the bench changes. The bench README keeps its text. `docs/concepts.md`, item "The cost of a tick": change the link text to the date of the new report, and add one sentence with its 95th percentile at 16 ms with one link client.

## Interfaces

`@thrashplay/wishem-core` (`src/store.ts`, exported from `src/index.ts`):

```ts
export type FieldWrite =
  | { readonly type: 'set-field'; readonly payload: SetFieldPayload }
  | { readonly type: 'clear-field'; readonly payload: ClearFieldPayload }

export interface WriteFieldsPayload {
  readonly writes: readonly FieldWrite[]
}

export interface StoreInputs {
  // ...each current function, and:
  writeFields(payload: WriteFieldsPayload): Input
}
```

`@thrashplay/wishem-update`: no change of a signature. `StoreWrite` is a `FieldWrite` or an `add-asset` write, with `script` and `store?`.

## Examples

A link client sends `store/write-fields` (step 4 of the test guide). `set(field, value)` is a `set-field` write of the hero:

```ts
await port.submit(storeInputs().writeFields({ writes: [set(x, 12), set(y, 34)] }))
// { ok: true, seq: <n> }. The hero has x 12 and y 34.

await port.submit(storeInputs().writeFields({ writes: [set(x, 56), set(y, 'far')] }))
// { ok: false, reason: 'invalid', problems: [{
//   message: 'Entity e_00000003-0000-4000-8000-000000000014 has the value "far" for the field "y" of "Mover", but the type of the field is "number"',
//   path: ['entities', 19, 'components', 0, 'fields', 'fld_00000002-0000-4000-8000-000000000006'] }] }
// x stays 12.
```

A write at the index 1 that names a component that does not exist gives a problem at `['payload', 'writes', 1, 'payload', 'component']`.

## Failure Modes

| Failure                                         | Behavior                                                                                  | Recovery                         |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------- |
| A write of a batch is refused                   | The hub refuses the input. The part and the record do not change.                         | The sender corrects the payload. |
| A handler writes a value that the store refuses | The write session refuses it as now: a fault of the script, and the input keeps no write. | As now (`update/resume`).        |
| A replay or a rewind                            | `write-fields` is in the record. A replay applies the same writes in the same order.      | None needed.                     |

A batch has no partial effect: the store gives one new part or refuses. `write-fields`, `set-field`, and `clear-field` are idempotent: each write sets or clears one value, so a second application of the same input does not change the part. A hub applies each input one time, and a replay applies the record in order.

## Package Impact

| Package                                | Published or private | Bump  | Why                       |
| -------------------------------------- | -------------------- | ----- | ------------------------- |
| `@thrashplay/wishem-core`              | private              | minor | The input `write-fields`. |
| `@thrashplay/wishem-core`              | private              | patch | D1.                       |
| `@thrashplay/wishem-core`              | private              | patch | D4.                       |
| `@thrashplay/wishem-update`            | private              | patch | D3.                       |
| `@thrashplay/wishem`                   | private              | patch | Dependent.                |
| `@thrashplay/wishem-agent`             | private              | patch | Dependent.                |
| `@thrashplay/wishem-bench`             | private              | patch | Dependent.                |
| `@thrashplay/wishem-clock`             | private              | patch | Dependent.                |
| `@thrashplay/wishem-command`           | private              | patch | Dependent.                |
| `@thrashplay/wishem-construct-manager` | private              | patch | Dependent.                |
| `@thrashplay/wishem-docs-check`        | private              | patch | Dependent.                |
| `@thrashplay/wishem-host-nodejs`       | private              | patch | Dependent.                |
| `@thrashplay/wishem-pixi-page`         | private              | patch | Dependent.                |
| `@thrashplay/wishem-product-build`     | private              | patch | Dependent.                |
| `@thrashplay/wishem-renderer-godot`    | private              | patch | Dependent.                |
| `@thrashplay/wishem-renderer-pixi`     | private              | patch | Dependent.                |
| `@thrashplay/wishem-renderer-react`    | private              | patch | Dependent.                |
| `@thrashplay/wishem-sample-product`    | private              | patch | Dependent.                |
| `@thrashplay/wishem-scripts`           | private              | patch | Dependent.                |
| `@thrashplay/wishem-three-renderers`   | private              | patch | Dependent.                |
| `@thrashplay/wishem-ui`                | private              | patch | Dependent.                |
| `@thrashplay/wishem-workbench`         | private              | patch | Dependent.                |
| `@thrashplay/wishem-workbench-app`     | private              | patch | Dependent.                |

Changesets: `676-01-core-write-fields` (`core`, minor), `676-02-core-scalar-check` (`core`, D1), `676-05-validate-model-patterns` (`core`, D4), `676-03-update-write-fields` (`update`), and `676-04-dependents` (each dependent). Each dependent depends on `core` or on `update`. `bench` also gets a new test file (Task 3).

The documents in `docs/` belong to no package. No package is published, and no change is breaking.

## Tests and fixtures

Task 1, in `core`:

- `src/store.test.ts`: each scenario of the delta spec `wishem/core/store`. The working model of a batch is not shared: a reader that keeps the part before the input sees no change.
- `src/store.write-check.test.ts` (new): the same result as the check of the whole model. For each of the three scalar types, and for `clear-field`, the test applies the write with the store and compares the part with `validateModel` of the same model with the value by hand (`isEqual`). For a value that does not agree (a string in a number field, `NaN`, `Infinity`, a number in a boolean field), it compares the problems with the problems of the store before the change (the message and the path, as literals in the test).
- The same file, with `vi.mock('./validate-model.js')` that wraps the real function in a spy: one `set-field` of a number, and one `write-fields` with 18 scalar writes, call `validateModel` 0 times. One `set-field` of a `reference` field calls it 1 time. This test guards the cost without a time limit.
- `src/store.hub.test.ts`: a hub applies `write-fields`, and a second hub replays the record: equal parts. A rewind to the position before the input restores each value; the batch sets values that differ from the values before.
- A byte index: a batch of scalar writes in a store whose model holds a `bytes` value that the index lacks is refused (as each single input is), with a problem of the model path.

Task 2, in `update`:

- `src/write-store.test.ts`: the scenarios of the new requirement of `wishem/update/update-subsystem`. A spy store records the inputs that the wrapped store applies: one `store/write-fields` for a tick with three writes, none for a tick with no write, and one input for each write for a stand-in store without `write-fields`.
- The current tests of a fault (`fault.test.ts`) and of the order of the writes pass with no change. The test "A value of the wrong type" keeps its message.

Task 3, in `bench`:

- `src/write-fields.test.ts` (new): the step 4 of the test guide as a program, with a real construct and a real WebSocket link (`startBenchConstruct` and `connectLink`). It checks the two results, the path of the problem, the values, and the count in the record. Margin rule: the wait for the link has its own limit of 10 seconds (expected: below 1 second), and the test timeout is 30 seconds. The test closes the link and the construct in a `finally` block, also after a failure, and leaves no process. The implementer runs it 5 times: 3 plain runs and 2 runs with `under-load.mjs` (`node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-bench exec vitest run src/write-fields.test.ts`), and reports the 5 result lines. The test starts no process, so it needs no hold point, and it restores no state.
- No test compares a time with a limit, because the time depends on the load of the computer (as in #1441). The spy test of Task 1 is the automated form of the step 2 of the test guide.

## The test guide

Run each command from the root of the repository with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, except the `node` commands of the steps 3 and 4. The bench and the construct select free ports by themselves. Make each folder with `mktemp -d`. The two scripts of the steps 3 and 4 are files of this change.

1. `pnpm exec turbo run build --filter @thrashplay/wishem-bench`. Result: exit code 0.
2. `pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 16 --out <folder>`. Result on `main` (655ddef12, a real run): `bench: tick, 16 ms, one link client: median 10.18 ms, p95 11.94 ms, max 32.81 ms (1000 ticks)` and `no client: median 10.14 ms, p95 11.41 ms`. Result after the change: the p95 of each line is below 4 ms (expected about 1 to 2 ms).
3. The refused write of a handler. In `nodejs/wishem/bench`, run `node --input-type=module - < ../../../openspec/changes/676-batch-write/guide-refused.mjs`. Result on `main` (a real run), and the same after the change:

   ```text
   result true
   fault Mover Entity e_00000003-0000-4000-8000-000000000016 has the value "far" for the field "x" of "Mover", but the type of the field is "number"
   x unchanged true
   ```

4. A batch through the link of a construct. In `nodejs/wishem/bench`, run `timeout 60 node --input-type=module - < ../../../openspec/changes/676-batch-write/guide-batch.mjs`. Result after the change (on `main` the input type does not exist):

   ```text
   good true 12 34
   bad false ["entities",19,"components",0,"fields","fld_00000002-0000-4000-8000-000000000006"] 12 34
   record 1
   ```

5. Run the 9 cases: `pnpm --filter @thrashplay/wishem-bench bench --kind <kind> --step <step> [--mode <mode>]`, one command for each case, as in the bench README. Then `pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md`. Result after the change: `Limit 1 (tick below 4 ms): pass`, and the line of #676 says `not needed (the limit 1 passes)`. The frame cases need Docker. After the command, `docker ps` shows no container of the browser image.

Step 3 is the test "A value of the wrong type" of `update` (it stays). Step 4 is `bench/src/write-fields.test.ts` (Task 3), and the hub tests of Task 1 (`store.hub.test.ts`): the scenarios "Two writes through the hub" and "A refused write in the list". Step 2 is the spy test of Task 1 (no time limit). Step 5 is `report.test.ts` of the bench, which does not change.

## Risks / Trade-offs

- D1 depends on the rule that the part of a store is a correct model. Each path of the store that makes a part runs the check (the first model and each input). A hub that starts from a record takes the part of `record.start` as it is, and the caller checks it (`replay-record.ts` does this with `createStore`). A test that gives `apply` a part that is not correct gets no problem from a scalar write. Mitigation: the comparison tests of Task 1.
- The numbers depend on the load of the computer. The report holds the load average and the commit.
- A new input type is visible to each input subsystem and in the record. A link client can send it, as it can send `set-field`.

The meeting points with #1556 and the open `Bug` issues in the same files are in `design-record.md`.
