# Design

## Context

See proposal.md for the reason. The brief of the milestone is issue #948, section "`changed` from a task result". Its items marked **Agreed** bind this design. The rulings of the lead on the outline (O1 to O4, 2026-12-06) are in `/workspace/.agent/wishem/reports/1264/1264-outline-rulings.txt`.

This change builds on the plan of #949 (branch `949-task-runner`, reviewed, apply in progress) and **merges after #949**. The delta of `wishem/update/tasks` modifies requirements that #949 adds, so the archive of #949 comes first. The interfaces of #949 that this change uses (design of #949, section Interfaces):

- `@thrashplay/wishem-update`: `TaskMark`, `TaskEntry`, `TasksPart`, `createTasks`, `TaskResultPayload`, the input names `TASKS_*`, `UpdatePart.marks`, `UpdatePart.taskResult`, `attachTaskRunner`, `TaskRunner`, `TaskExecutor`, `runTask`.
- The result conversion of #949 D4 (`writeResult` and `createWriteSession` in `update/src/task-result.ts`, called by `taskResult` in `update/src/update.ts`; the outcome has the named type `TaskOutcomeRecord`) and the mark of #949 D3 (`marks` with `seq`, read by `createTasks`).
- The fixture `workbench-app/tests/fixtures/tasks/`, the guide test `workbench-app/src/start.tasks.guide.test.ts` (for its helpers), and the dev dependency of `workbench-app` on `@thrashplay/wishem-fake-image-service` (#956).

The current state on `main` that shapes the design:

- `changedProps(before, after, propMapOf)` (`update/src/events.ts`) gives the changed mapped props of each component. `eventsOf` gives `changed` only for a started, live component. Only a store input calls them (`update.ts`, `isStoreInput`), so a write of a handler sends no `changed`.
- `throughWrites` (`update/src/through.ts`) skips a write whose value equals the current value.
- `validateModel` (`core/src/validate-model.ts`) collects each `component` value in `componentUses` and gives the warnings of references after the field checks. The storage subsystem of `host-nodejs` prints the warnings of a read of the model folder (`wishem: warning in state.json: ...`), at the start and after each change of the folder.

## Goals / Non-Goals

**Goals:** each item of #1264 that O1 keeps: `changed` from a task result, the path, the refusal of a cycle with the cycle in the part `tasks` of both components, two paths, no depth limit, the validation warning, and a real-process test of steps 8 and 9 of #948 at the data level.

**Non-Goals:** the views of the component of the task and of the target that show the cycle, step 9 in a view, and the end-to-end run of steps 1 to 9 of #948: these are in #1268. This change adds no UI.

## Decisions

### D1. The path

`TaskMark` and `TaskEntry` get `path: readonly Id[]`. The update subsystem makes the path when it puts a mark:

- In the input `tasks/result`, the mark of a target has `[...payload path, target]`.
- Each other mark has `[component]`.

The runner (`attachTaskRunner`) copies `path` of the entry into the payload of `tasks/result`. Thus the record holds the path of each result (Agreed). The update subsystem refuses a result whose `path` is present and differs from the path of the entry (as for a different `seq`). A payload with no `path` uses the path of the entry, so a record of #949 replays.

A path never holds a component two times (D3), so a chain ends. No limit applies to the length.

### D2. `changed` from a task result

After the result conversion of #949 D4 applies the writes, the update subsystem computes `changedProps(before, after, propMapOf)` of the own store and keeps only the components that a write `through` changed, without the task component. It gives this map to `eventsOf` with `tick: false`, and keeps only the `changed` events. It runs them with `runHandlers` of the input of the result:

- A pure handler runs and writes. Its writes through a reference send no `changed` (as on `main`).
- A task handler gets a mark with the path of D1.
- A target in a different store gets no event, because its scripts run in a different construct.

A write that `throughWrites` skips (the same value) changes nothing, so it sends no `changed` and is not checked by D3.

A fault of a target handler is held as for a store input: the writes of the result stay, `missed` keeps the `changed` of the live components, and the task entry becomes `idle`. The code keeps the writes of the result apart from the writes of the handlers, so `writes` of the faulted part holds the writes of the result only. A `changed` in `missed` starts a new path `[target]` at the resume. Reason: the task did its work; the fault belongs to the script of the target.

### D3. The refusal of a cycle

Before the conversion applies a write `through`, it checks the target component ID against the path of the result. When the write changes a value and the target is on the path, the conversion throws `TaskCycleError` with the prop and the cycle `[...path, target]`. The input applies no write of the result (the result is one input, as #949 D4). `taskResult` of the part `update` holds `{ seq, component, error, cycle }`. The `tasks` subsystem sets:

- the entry of the task component: `failed`, `error` `The write through the reference "<prop>" enters a cycle: <describeComponentCycle(cycle)>.`, `cycle`;
- the entry of the target: `cycle`, with no change of status. When the target has no entry, a new entry: `status: 'idle'`, `entity: ''`, `script: ''`, `event: null`, `path: [target]`, `pending: []`, `cycle`, `version` and `digest` of the part `update`, `timeLimit: 0`, `seq` of the input, `props: {}`, `error: null`, `progress: null`.

Each new mark of a component that is not a promotion (D4) sets its `cycle` to `null`. A write that sets the value that the field holds is not refused. This changes the Agreed item of #948 ("a write through a reference whose target is already on the path is refused"): such a write changes nothing and sends no `changed`, so no loop comes from it, and a later check is easy to add. The path includes the task component, so a write into its own component through a reference is a cycle `[A, A]` (the literal rule of #948; the validation warns about the same self-reference).

### D4. Two paths and the pending mark (ruling O2)

The update subsystem puts a mark for a `changed` from a task result also when the entry of the target is `working`. The `tasks` subsystem appends such a mark to `pending` of the entry. In one input, the `tasks` subsystem works in this order:

1. The result, stop, or interrupt of the input ends its entry (#949).
2. A `tasks/result` that ended an entry with `pending` makes the first pending mark the working task (a promotion), with `seq` of this input. The promotion keeps `cycle` of the entry and sets `error` to `null`. The outcome of the result decides:
   - success or error of the task, write problem, or cycle: the promotion follows (the other path is a different chain; the failure stays in the record, the terminal line, and `cycle`);
   - a fault held at the end of the input: no promotion, and `pending` becomes empty. The fault is held when the result comes (the result applies no write, and the entry becomes `failed` as in #949), or a handler of a target in the same input made it (the writes of the result stay, and the entry becomes `idle`).

   `tasks/stop` and `tasks/interrupt` make `pending` empty.

3. The new marks of the input with `seq` of this input: an entry that is not `working` becomes `working` with `cycle` `null`; a `working` entry gets the mark in `pending` when the input is a `tasks/result`, and ignores it otherwise (#949 D5).

The runner of #949 starts each entry that is `working` with the `seq` of the applied input, so it starts a promoted mark with no change. The context of a promoted task reads the joined state of the promotion input, and the props of the pending mark. A rewind that ends the run of an entry (the entry is not `working` with its `seq`) makes the runner send `tasks/interrupt`, which drops `pending`. A rewind that keeps the run of the entry keeps the `pending` marks of the restored state, and a pending mark starts one time after the result of that run. The attach of the runner on a record sends `tasks/interrupt` for each `working` entry (#949), so no task starts from a record. No service is called two times. Reason: a person who stops a task stops what waits behind it.

Alternative: drop the second path (#949 D5 as it is). Rejected: it breaks the Agreed item "D runs one time for each path".

### D5. The cycle warning (ruling O4)

`validateModel` builds one graph after the reference checks: a node for each component of the model (entities and assets), and an edge for each `component` value whose target is a component of the same model. It finds the strongly connected components with an iterative Tarjan algorithm (an explicit stack, no recursion). Each group with two or more components, or with a component that refers to itself, gives one warning. The warning uses the first component of the group in the model order, and its first `component` field (in the order of the fields) whose target is in the group. The cycle is the shortest path in the group from that target back to that component (a breadth-first search inside the group).

The reference check of `main` is quadratic: for each `component` value, `findComponent` (`references.ts`) scans each component of each model (20000 `next` values take 27 to 38 s). Task 1 removes this scan (see #1227). It builds one `Map` of the component IDs of the own model and of the models of `targets` in `validateModel`, and uses it for the reference warnings and for the graph. The cost of the reference check and of the cycle check is then O(C + R): the map, Tarjan, and the search each visit each component and each reference a fixed number of times. The expected time for a ring of 20000 is 100 to 400 ms on CI.

The test of a large model (Task 1): rings of 5000 and 20000 entities, each with one `Stage` component and a `next` value. It expects one cycle warning with the cut text, no `RangeError`, a time below 2000 ms for 20000, and a time for 20000 that is at most 12 times the time for 5000 (a quadratic check gives 16; the smaller time has a floor of 50 ms). A chain of 20000 with no cycle gives no cycle warning. The report gives the times.

`describeComponentCycle(ids)` of `core` makes the text of a cycle (see the spec). The update subsystem uses it for the error of D3.

## Interfaces

`@thrashplay/wishem-core` (root entry):

```ts
export const describeComponentCycle: (ids: readonly Id[]) => string
```

`@thrashplay/wishem-update` (changes of the types of #949):

```ts
// TaskMark gets:          readonly path: readonly Id[]
// TaskEntry:              omits `event` of TaskMark; readonly event: ScriptEvent | CustomEvent | null   (null only for an entry of D3)
//                         readonly pending: readonly TaskMark[]              (initial [])
//                         readonly cycle: readonly Id[] | null               (initial null)
// TaskResultPayload gets: path?: readonly Id[]
// UpdatePart.taskResult:  { seq: number; component: Id; error: string | null; cycle: readonly Id[] | null } | null
export class TaskCycleError extends Error {
  readonly prop: string
  readonly cycle: readonly Id[]
}
```

`attachTaskRunner`, `runTask`, `TaskExecutor`, and the task process of #949 keep their signatures.

## Data Model

Modified: `TaskMark` (`path`), `TaskEntry` (`path`, `pending` of marks, `cycle`, `event` can be `null`), `UpdatePart.taskResult` (`cycle`).

```mermaid
stateDiagram-v2
  [*] --> working: mark
  [*] --> idle: target of a refused write (cycle)
  working --> working: tasks/result with pending (promotion keeps cycle)
  working --> idle: tasks/result, no pending
  working --> failed: tasks/result with error, write problem, or cycle
  working --> failed: tasks/stop (pending dropped)
  working --> interrupted: tasks/interrupt (pending dropped)
  idle --> working: mark
  failed --> working: mark
  interrupted --> working: mark
```

## Sequence

```mermaid
sequenceDiagram
  participant V as View
  participant H as Hub
  participant U as Update subsystem
  participant T as tasks subsystem
  participant R as Task runner
  V->>H: update/send generate A (input 50)
  H->>U: mark A, path [A]
  U-->>T: A working
  R->>H: tasks/result A, path [A] (input 52)
  H->>U: writes of A; through next into B
  U->>U: changed to B; B is a task: mark, path [A, B]
  U-->>T: A idle, B working
  R->>H: tasks/result B, path [A, B] (input 54)
  alt next of B refers to A
    H->>U: write into A: A is on the path
    U-->>T: B failed, cycle [A, B, A]; A gets cycle
  else no cycle
    H->>U: writes of B
    U-->>T: B idle
  end
```

## Examples

The record of step 9 of the test guide (IDs cut):

```json
{ "seq": 61, "source": "link-2", "type": "update/send", "payload": { "component": "c_a1…", "name": "generate" } }
{ "seq": 62, "source": "files", "type": "bytes/add", "payload": { "hash": "sha256-5c0e…", "mediaType": "image/png", "size": 1180, "width": 32, "height": 32 } }
{ "seq": 63, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_a1…", "seq": 61, "path": ["c_a1…"], "result": { "image": "sha256-5c0e…", "round": 2, "through": { "next": { "image": "sha256-5c0e…", "round": 2 } } } } }
{ "seq": 64, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_b2…", "seq": 63, "path": ["c_a1…", "c_b2…"], "result": { "seen": 2, "through": { "next": { "round": 3 } } } } }
```

The entry of `B` after input 64: `{ "status": "failed", "error": "The write through the reference \"next\" enters a cycle: c_a1… -> c_b2… -> c_a1….", "path": ["c_a1…", "c_b2…"], "cycle": ["c_a1…", "c_b2…", "c_a1…"], "pending": [], "seq": 63, … }`. The terminal: `wishem: the task changed of c_b2… failed: The write through the reference "next" enters a cycle: c_a1… -> c_b2… -> c_a1….`

The warning at a start: `wishem: warning in state.json: Entity e_b2… has the field "next" of "Stage", which refers to the component "c_a1…", and the component references make a cycle: c_a1… -> c_b2… -> c_a1…`.

## Failure Modes

| Failure                                               | Behavior                                                                                | Recovery                         |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------- |
| A write enters a cycle                                | result applies no write; task `failed` with `cycle`; target gets `cycle`                | change the reference; send again |
| A result with a path that is not of its entry         | refused (`invalid`), as a wrong `seq`                                                   | none needed                      |
| A pure handler of a target throws                     | fault held; the writes of the result stay; task `idle`; `missed` starts path `[target]` | correct the script; resume       |
| A result with pending marks fails                     | entry shows the failure; first pending mark starts (a fault held at the end drops them) | none needed                      |
| A second path while the target works                  | pending mark; it starts when the result of the working task applies                     | none needed                      |
| A stop, an interrupt, or a restart with pending marks | pending dropped; no task starts                                                         | send the event again             |
| A rewind that keeps the run of the entry              | pending marks of the restored state stay; each starts one time                          | none needed                      |
| A very long chain or a large reference graph          | no limit; the path grows; the warning text is cut (`describeComponentCycle`)            | none needed                      |

The marks and the refusal are a function of the record, so a replay gives the same state and calls no service. A task is not idempotent (#949); each pending mark calls its service one time.

## Migration Plan

No data migration. A record of #949 has no `path` in `tasks/result`; the entry gives it.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                 |
| -------------------------------------- | -------------------- | ----- | ----------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | private              | minor | the cycle warning, `describeComponentCycle`                                         |
| `@thrashplay/wishem-update`            | private              | minor | `changed` from a task result, the path, the pending mark, the refusal of a cycle    |
| `@thrashplay/wishem-agent`             | private              | patch | `guide/script-api.md`: a write through a reference in a task result sends `changed` |
| `@thrashplay/wishem-construct-manager` | private              | patch | the field `cycle` of the task outcome of the proxy                                  |
| `@thrashplay/wishem-workbench-app`     | private              | none  | a test and a fixture only                                                           |

No published package changes. The dependents of these packages get a patch bump through a dependents changeset. The architecture document does not change.

## The test guide

The expected results are the results after the change. The fixture `workbench-app/tests/fixtures/chains/` has one component type `Stage` (fields `service` text, `image` bytes with `accept: ['image/png']`, `round` number, `seen` number, `next` component that requires `image: bytes` with `accept: ['image/png']` and `round: number`), two entities `A` and `B` with one `Stage` each (`next` of `A` refers to `B`, `next` of `B` has no value, `round` 0), and the workbench script `Stage`:

- `generate: task(...)`: posts to `service`, puts the PNG, and returns `{ image, round: round + 1 }` and, when `next` has a value, `through: { next: { image, round: round + 1 } }`.
- `changed: task(...)`: returns nothing when `event.props` has no `round`; otherwise `{ seen: round }` and, when `next` has a value, `through: { next: { round: round + 1 } }`.
- A React view with a button that calls `wishem.send('generate')`, and the fields `round` and `seen`.

1. Run `WISHEM_FAKE_IMAGE_KEY=test-key pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --log /tmp/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`. The URL of the service is `http://127.0.0.1:<port>/v2/create-image-pixen`.
2. Copy the fixture to `/tmp/chains`. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/chains/model --scripts /tmp/chains/scripts --views /tmp/chains/views`. Open the page. Set `service` of `A` to the URL of the service of step 1. The terminal shows `the task changed of <A> started` and `... ended` (no `round` in the event, no write).
3. Click `generate` of `A`. The terminal shows `the task generate of <A> started`, `... ended`, then `the task changed of <B> started` and `... ended`. `round` of `A` and of `B` is `1`, `seen` of `B` is `1`, and `/tmp/fake.log` has one line.
4. Set `next` of `B` to `A` in the panel. The terminal shows `the task changed of <B> started` and `... ended` (no `round` in the event, no write). The terminal also shows the cycle warning `wishem: warning in state.json: ...` after the change that sets `next` of `B` (the test does not check in which step), because the storage subsystem prints the warnings after each change of the folder.
5. Click `generate` of `A`. The terminal shows `the task changed of <B> failed: The write through the reference "next" enters a cycle: <A> -> <B> -> <A>.` `round` of `A` and of `B` is `2`, `seen` of `B` stays `1`, and `fault` of the part `update` is `null`. If the terminal did not show the cycle warning in step 4, it shows it now.
6. Stop the workbench with Ctrl+C and start it again with the command of step 2. The terminal shows `wishem: warning in state.json: Entity <entity of A> has the field "next" of "Stage", which refers to the component "<B>", and the component references make a cycle: <A> -> <B> -> <A>`.

The automated test `workbench-app/src/start.chains.guide.test.ts` does steps 1 to 6 with real processes, the in-process fake service, the workbench on `--port 0 --hub-port 0`, and a copy of the fixture in a temporary folder. It sends the inputs of the clicks and of the panel through the link, and reads the parts `tasks`, `update`, and `store` and the record:

- Step 3: the record holds the `tasks/result` of `B` with `path` `[A, B]`; the entry of `B` has `path` `[A, B]`.
- Step 4: the input is `store/set-field` of `next` of `B`.
- Step 5: the entry of `B` is `failed` with `cycle` `[A, B, A]`, the entry of `A` is `idle` with the same `cycle`, and the record holds the `tasks/result` of `B` with `path` `[A, B]`.
- Step 6: the test stops the process group with `SIGTERM`, does not expect exit code 0 (#1188), waits for the exit of the process group, and reads the warning line at the second start.
- Limits: the expected time of the test is 25 s on CI (about 2 s on a fast machine). Each wait has its own limit, at least 3 times its expected time. The test has 3 start waits of 25 s (expected 8 s), 1 link wait of 10 s, 12 task or state waits of 8 s (expected 2 s), and 4 stop waits of 5 s (expected 1 s). That is 20 waits. The sum of the limits is 75 s + 10 s + 96 s + 20 s = 201 s. The test timeout is 240 s, above the sum. The test kills the process group of each start, also on a failure. It uses no fixed port. No hold point is needed: no event comes during a start, and no signal is sent during a task.

The test runs on Node.js 24 and 26. The rewind and the replay of a chain and of a cycle, with restored values that differ from the current values, are tests of `update` (Task 3), because a replay needs a new hub with the scripts in the test process.

## Other work and open bugs

- #973 (`973-image-list-field`, plan): it changes `core/src/validate-model.ts`, `update/src/through.ts`, the spec `wishem/core/model`, and `agent/guide/script-api.md`, as this change does. Both ADD requirements, so no requirement is shared. The change that merges second rebases, and keeps the map of D5 if #973 changes the reference loop.
- #949 (`949-task-runner`, apply): this change merges after it and its archive. Each task rebases onto `main` after #949 merges. The delta of `wishem/update/tasks` needs the main spec of #949 at the archive.
- #950 (secrets, on `main`): the result conversion has no guard of #950. A later guard goes before the cycle check.
- #951 (the status in views, no plan): `wishem.task` and `taskOf` give the entry of this change, with `path`, `pending`, `cycle`, and an `event` that can be `null`. #1268 shows the cycle in the views.
- #952 (the guide topic of tasks): whichever merges second writes the chains (`changed` from a task result, the path, the cycle) in the topic. This change updates `agent/guide/script-api.md`.
- #956 (`956-generator-guide`, finish): the fake service; it merges before #949 Task 4, so it is on `main` here.
- #971 (`971-agent-package-tools`) and #1231 (`1231-player-start`): no shared file with this change. `pnpm-lock.yaml` does not change.
- #1268: the views of a cycle and the end-to-end run of steps 1 to 9 of #948. It is blocked by #950, #951, and this change.
- Open bugs: #1227 (the validation is slow with many fields and values): Task 1 removes the quadratic reference check (D5); the field checks of #1227 stay. #1188 (a SIGTERM test of the workbench scripts gave exit code 1): the test of Task 4 does not expect exit code 0. #1222 (a full test run of `workbench-app` fails on the Vite cache): the checks of each task run only the packages that the task changes. #1058 (a list value with `toJSON` or a `Proxy` in a handler result): a task result is a JSON copy (#949), so the path of D2 does not reach it; a pure handler of a target keeps the bug. #979 (the message of a prop that is not in the prop map): unchanged. #941 (the state of the update subsystem after a failure of the script process during a replay): a target handler of D2 runs in the same proxy call as the result; the change keeps the proxy rules. #1085 (a pause behind a rewind): the change sends no pause.

## Risks / Trade-offs

- [The pending list grows with the number of paths, which can grow fast in a graph of many diamonds] → No limit, as #948 agrees. Each path is finite (D1), and a stop drops the list.
- [A write that sets the same value into a component on the path is not refused] → See D3: it changes the Agreed item of #948. The validation warns about the cycle of references.
- [An entry with `event: null` is new for the readers of #951] → The type says it, and #951 is not planned yet.
