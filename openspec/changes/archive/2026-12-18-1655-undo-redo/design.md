# Design

## Context

#1591 added the model subsystem `changes` and the change runner in `agent/src/changes/`. The runner walks the live inputs of the record (`liveInputs` of `agent/src/runner/undo.ts`), keeps `last` of the part, and for `changes/undo` sends `hub/rewind` to the input before the step. The bar `Changes` of the page (`UndoBar`, `ChangeUndoTool`) has one button.

A rewind is a redo also: the hub accepts a target after an earlier rewind and gives the state after that input (spec `wishem/hub/record`, scenario "A rewind to a point after an earlier rewind"). Each rewind forces a checkpoint, so the replay from a checkpoint is correct for a target in a branch that a rewind left.

The wish undo of the agent runner (`handleUndo` of `agent/src/runner/attach.ts`) sends its own `hub/rewind` and keeps the entries of the part `agent` with `kept` and `reconcile`.

The rule 4 of the #1591 walk joins each run of inputs of one source. #2070 shows two faults of it (FR-M2, FR-M3). Each source now sends one change input for each action, except the pipeline plans of the page (`runPlan` of `image-pipeline`, called from `ProductTool.tsx` and `ImageTabTool.tsx`), which send several.

## Goals / Non-Goals

Goals: undo and redo of each step by hand and of each wish, in one list, with two buttons and the keys; a mark in the record for each rewind of an undo control and for each group of inputs of one action.

Non-goals: a history list; an undo of a package install or a secret; an undo over a wish into earlier hand changes; Cmd+Z on macOS; #2056 (a raw rewind into the window of a pending action).

## Decisions

### D1: The mark of a rewind

`RewindPayload` of `@thrashplay/wishem-hub` gets an optional mark. `{ seq, step: 'undo', redo }`: `redo` is the target that gives the state before the undo request. `{ seq, step: 'redo' }`: the rewind of a redo. The hub checks the form in `rewind()` of `hub.ts`, before the target check gives a result: `step` is absent, `'undo'`, or `'redo'` (else a problem at `payload.step`, `The step of a rewind is 'undo' or 'redo'.`); with `'undo'`, `redo` is an integer from the record start to `lastSeq` (else a problem at `payload.redo`, `The redo target must be an integer from <start> to <lastSeq>.`); with no `'undo'`, no `redo` (same path, `Only an undo rewind has a redo target.`). The hub uses only `seq` for the state. `hubInputs.rewind(seq, mark?)` adds the mark.

The target `redo` is the input before the request (`changes/undo` or `agent/undo`), not the input before the rewind. Reason: the state after the request holds the pending action, and a redo to it would leave the action pending.

### D2: The classes of an input

The walks skip each input of the source `reconciler` (`RECONCILER_SOURCE`). For each other input:

| Class      | Types                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| change     | `store/`, `product/`, `code/`, `product-code/`                                                                                                                                  |
| stop       | `constructs/start` (limit `start`); `packages/add`, `packages/remove`, `packages/set-files`, `packages/install` (limit `packages`); `update/send` and `tasks/` (limit `result`) |
| group mark | `changes/group`                                                                                                                                                                 |
| agent      | `agent/` (each type)                                                                                                                                                            |
| quiet      | each other type, for example `bytes/`, `hub/rewind`, `changes/undo`, `changes/redo`, `changes/report`, `constructs/send`, `packages/lock`, `packages/report`, `update/reload`   |

Reason for `update/send` and `tasks/` (FR-M3): a rewind over them removes the result of a script or a task with no note. A stop names the limit in the bar. `packages/lock` and `packages/report` stay quiet: the package storage sends them after a reload of the scripts, and a stop there would block the undo of each code save.

`stepClass(input)` in `agent/src/changes/classes.ts` gives the class and the limit.

### D3: The step walk

`lastStep(live, startSeq)` gives `{ step?: FoundStep; limit?: StepLimit }`:

1. Go back from the end to the last change input or stop input `E`. None: `{}`.
2. `E` is a stop, and it is not between the open mark and the close mark of a closed group of its source (rule 4): `{ limit }` of `E`. A stop inside such a group is part of the group.
3. The source `W` of `E` is a wish (`isWishId`): `first` is the first live input of `W`. When `laterChanges(live, W, first.seq)` has a `seq`: `{ limit: 'wish' }`. When `first.seq - 1 < startSeq`: `{ limit: 'record' }`. Else a wish step `{ kind: 'wish', seq: E.seq, first: first.seq, source: W, wish: W }`.
4. The source `S` of `E` is not a wish. Find the last group mark of `S` in `live`. When it is open: `{ limit: 'group' }`. When it is a close `K` and the open mark `O` of `S` before it has `O.seq < E.seq < K.seq`, and no live `hub/rewind` is between `O` and `E`: the inputs are each change input and stop input of `S` between `O` and `K`, and `first` is the first of them. Else the inputs are `E` only, and `first` is `E`.
5. When a change input, a stop input, or an agent input of another source is live between `first` and `E`: `{ limit }` of the first such input (`wish` for an agent input, `group` for a change input).
6. When a live agent input has a `seq` after `first - 1`: `{ limit: 'wish' }` (the rewind would change the part `agent`).
7. When `first - 1 < startSeq`: `{ limit: 'record' }`.
8. Else a change step `{ kind: 'change', seq: E.seq, first, source: S, inputs, group }`, with `group` the label of `O` when it has one.

Reason for one input (FR-M2): the walk does not join two saves, and it does not cross a rewind.

### D4: The redo walk

`nextStep(record, startSeq)` gives `{ seq, target }` or `undefined`. Go back over `liveInputs(record)`:

- Skip each quiet input that is not `hub/rewind`, each group mark, each input of `reconciler`, and each agent input except `agent/wish`.
- Skip each `hub/rewind` with `step: 'redo'`.
- At a `hub/rewind` with `step: 'undo'`: when `redo >= startSeq`, give `{ seq: <its seq>, target: redo }`; else `undefined`.
- Each other input (a change input, a stop input, `agent/wish`, `constructs/stop`, `constructs/rewind`, a `hub/rewind` with no mark): `undefined`.

The label of `next` is the label of `lastStep(liveInputs(<record to target>), startSeq).step`, or `the last undo` when it gives no step.

### D5: Labels

`createNames()` in `agent/src/changes/step-label.ts` keeps the names that it saw: the name of each entity and asset (`nameOf` of core), the label of each type and field, and the owner and type of each component, for the parts `store` and `product`. The runner gives it the joined state after each applied input (`see(state)`). `labelOf(step, state)` gives the label. A name is cut at 24 characters with `…`. An unknown name gives the noun only.

| Input                                                                     | Label                                                                                                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `set-field`, `clear-field`                                                | `set <field label>`, `clear <field label>`                                                                                      |
| `write-fields`                                                            | `set <field label>` for one write, `set <n> fields` for more                                                                    |
| `add-entity`, `remove-entity`                                             | `add <name>`, `remove <name>` (`add an entity`, `remove an entity`)                                                             |
| `set-entity-name`, `set-asset-name`                                       | `rename <new name>`                                                                                                             |
| `set-entity-enabled`, `set-component-enabled`, `set-asset-enabled`        | `turn on <name>` or `turn off <name>`                                                                                           |
| `add-reference`, `remove-reference`                                       | `change <field label>`                                                                                                          |
| `add-asset`                                                               | `add <asset name>` (`add an asset`)                                                                                             |
| `remove-asset`                                                            | `remove <asset name>` (`remove an asset`)                                                                                       |
| `add-component`, `remove-component`                                       | `add <type label>`, `remove <type label>`                                                                                       |
| `add-component-type`, `remove-component-type`, `set-component-type-label` | `add type <label>`, `remove type <label>`, `rename type <label>`                                                                |
| `add-field`, `remove-field`, `set-field-label`                            | `add field <label>`, `remove field <label>`, `rename field <label>`                                                             |
| `replace-model`, `replace-definitions`                                    | `edit the model`, `edit the types`                                                                                              |
| `code/` and `product-code/` `set-files`                                   | source `code-new`: `new <first .ts or .tsx path>`; one path: `save <path>` (`remove <path>` for `null`); more: `save <n> files` |
| a stop input in a group                                                   | the label of the first change input                                                                                             |
| a group with a label                                                      | the label of the open mark                                                                                                      |
| a wish step                                                               | `wish "<text of the entry>"` (the text cut at 24 characters)                                                                    |

### D6: The part and its inputs

The part `changes` is `{ last?, limit?, next?, action? }` (see "Interfaces"). The subsystem applies:

- `changes/undo { seq }`: refused with `The seq of the change is not correct.` (not an integer), `There is no change to undo.` (no `last`), `The last step is a wish. Undo it with agent/undo.` (a wish step), `The last change is not the same now.` (other `seq`), `An action is pending.`. Else `action = { kind: 'undo', seq: <input seq>, step: last.seq, status: 'pending' }`.
- `changes/redo { seq }`: the same checks with `next`: `There is no change to redo.`, `The next change is not the same now.`. Else `action = { kind: 'redo', ... }`.
- `changes/group { open: true, label? } | { open: false }`: refused when the form is not correct (`label` a string of 1 to 60 characters). The part does not change.
- `changes/report` from `change-runner` only: `{ kind: 'state', last?, limit?, next? }` sets the three keys; `{ kind: 'undo' | 'redo', seq, step, status, problem?, rewind? }` sets `action` with no check.

### D7: The runner

`attachChangeUndo` keeps its ports, its chain, and its close. Changes:

- After each applied input that is not `changes/report`, it calls `names.see(reader.read())`, computes `lastStep` and `nextStep`, and the labels, and sends `{ kind: 'state', ... }` when the result differs from the part.
- For an applied `changes/undo` or `changes/redo` that the part holds as pending: refuse with `Stop the wish before you undo a change.` or `Stop the wish before you redo a change.` while a wish runs or stops; refuse with `The last change is not the same now.` or `The next change is not the same now.` when the walk differs from `action.step`; else send `hubInputs.rewind(first - 1, { step: 'undo', redo: <seq of changes/undo> - 1 })` or `hubInputs.rewind(next.target, { step: 'redo' })`; report `done` with `rewind`, or `refused` with the problems of the hub.
- At the attach, a pending action is refused with `The workbench restarted.`.

### D8: The mark of the wish undo

`handleUndo` of `agent/src/runner/attach.ts` sends `hubInputs.rewind(plan.rewind, { step: 'undo', redo: recorded.seq - 1 })`, where `recorded` is the input `agent/undo`. The rest of the wish undo stays. After a redo rewind, `reconcile` gives the entry with no `undone`, because the rewind of the undo is not live.

### D9: The page

- `ChangeUndoTool` reads the parts `changes` and `agent`. `Undo` sends `changesInputs.undo(last.seq)` for a change step, and `agentInputs.undo({ wish: last.wish })` for a wish step. `Redo` sends `changesInputs.redo(next.seq)`. The tool keeps `own = { kind, seq, label }` and ends the busy state when `changes.action.seq === own.seq` (or `agent.undo.seq === own.seq` for a wish) with a status that is not `pending`. A done action gives the line `Undone: <label>.` or `Redone: <label>.`; a refusal gives `Not undone. <problem>` or `Not redone. <problem>`.
- `undoKeyOf(event)` and `useUndoKeys(onKey)` in `workbench-app/src/tools/undo-keys.ts`, after the model of `run-keys.ts`: Ctrl+Z gives `undo`; Ctrl+Shift+Z and Ctrl+Y give `redo`; Alt, Meta, and `isComposing` give none. The listener is on `window` in the capture phase. In a text box, a select, a `contentEditable` element (the code editor), or an element in `[role="dialog"]`, it does nothing. Else it prevents the default action, ignores a repeat, and calls the press of the tool. `takesText` moves from `run-keys.ts` to `undo-keys.ts` and `run-keys.ts` imports it.
- `runGroupedPlan(plan, input, label?)` in `workbench-app/src/tools/pipeline-host.ts` sends `changes/group` open before `runPlan` and closed after it (also after a failure), when the plan has two inputs or more. A refused mark (for example `unknown-type` in a hub with no part `changes`) does not stop the plan. Each call of `runPlan` in `ProductTool.tsx` and `ImageTabTool.tsx` uses it, with the name of its action as the label.

## Interfaces

Package `@thrashplay/wishem-hub`:

```ts
export interface RewindPayload {
  seq: number
  step?: 'undo' | 'redo'
  redo?: number // only with step 'undo'
}
export type RewindMark = { step: 'undo'; redo: number } | { step: 'redo' }
export const hubInputs: { rewind: (seq: number, mark?: RewindMark) => Input /* ... */ }
```

Package `@thrashplay/wishem-agent`, exported from `src/index.ts` and `src/changes/index.ts`:

```ts
export type StepLimit = 'start' | 'packages' | 'result' | 'wish' | 'record' | 'group'
export type StepClass =
  | { kind: 'change' }
  | { kind: 'stop'; limit: 'start' | 'packages' | 'result' }
  | { kind: 'group' }
  | { kind: 'agent' }
  | { kind: 'quiet' }
export const stepClass: (input: RecordedInput) => StepClass | undefined // undefined for the reconciler

export type FoundStep =
  | { kind: 'change'; seq: number; first: number; source: string; inputs: readonly RecordedInput[]; group?: string }
  | { kind: 'wish'; seq: number; first: number; source: string; wish: string }
export const lastStep: (live: readonly RecordedInput[], startSeq: number) => { step?: FoundStep; limit?: StepLimit }
export const nextStep: (
  record: readonly RecordedInput[],
  startSeq: number,
) => { seq: number; target: number } | undefined

export interface StepNames {
  see: (state: JoinedState) => void
  labelOf: (step: FoundStep, state: JoinedState) => string
}
export const createNames: () => StepNames

export interface ChangeStep {
  kind: 'change' | 'wish'
  seq: number // the last input of the step
  first: number
  source: string
  label: string
  wish?: string // with kind 'wish'
}
export interface RedoStep {
  seq: number // the undo rewind
  target: number
  label: string
}
export interface ChangeAction {
  kind: 'undo' | 'redo'
  seq: number // the input changes/undo or changes/redo
  step: number // last.seq or next.seq
  status: 'pending' | 'done' | 'refused'
  problem?: string
  rewind?: number
}
export interface ChangesPart {
  last?: ChangeStep
  limit?: StepLimit
  next?: RedoStep
  action?: ChangeAction
}
export type ChangesReport =
  | { kind: 'state'; last?: ChangeStep; limit?: StepLimit; next?: RedoStep }
  | { kind: 'undo' | 'redo'; seq: number; step: number; status: 'done' | 'refused'; problem?: string; rewind?: number }
export const changesInputs: {
  undo: (seq: number) => Input
  redo: (seq: number) => Input
  group: (mark: { open: true; label?: string } | { open: false }) => Input
  report: (payload: ChangesReport) => Input
}
```

`attachChangeUndo`, `createChangeList`, `CHANGES_ID`, and `CHANGE_RUNNER_ID` keep their signatures. `ChangeUndo` is gone; `ChangeAction` replaces it.

Package `@thrashplay/wishem-workbench-app`:

```ts
// src/components/UndoBar.tsx
export interface UndoBarProps {
  undo?: string // the label of last; no value: Undo disabled
  redo?: string // the label of next; no value: Redo disabled
  note?: string // the text of the limit; default 'No change to undo.'
  disabledReason?: string // 'A wish runs.' or 'Not connected.'
  busy?: 'undo' | 'redo'
  line?: { text: string; tone: 'done' | 'refused' }
  onUndo: () => void
  onRedo: () => void
}
// src/tools/undo-keys.ts
export type UndoKey = 'undo' | 'redo'
export const undoKeyOf: (event: RunKeyEvent) => UndoKey | undefined
export const takesText: (target: EventTarget | null) => boolean
export const useUndoKeys: (onKey: (key: UndoKey) => void) => void
// src/tools/pipeline-host.ts
export const runGroupedPlan: (plan: Plan, input: InputPort, label?: string) => ReturnType<typeof runPlan>
```

## Data model

New or changed: `ChangesPart`, `ChangeStep`, `RedoStep`, `ChangeAction`, `RewindPayload`.

```mermaid
classDiagram
  class ChangesPart {
    last? ChangeStep
    limit? StepLimit
    next? RedoStep
    action? ChangeAction
  }
  class ChangeStep { kind; seq; first; source; label; wish? }
  class RedoStep { seq; target; label }
  class ChangeAction { kind; seq; step; status; problem?; rewind? }
  class RewindPayload { seq; step?; redo? }
  ChangesPart --> ChangeStep
  ChangesPart --> RedoStep
  ChangesPart --> ChangeAction
  RedoStep ..> RewindPayload : seq names an undo rewind
```

```mermaid
stateDiagram-v2
  [*] --> pending: changes/undo or changes/redo
  pending --> done: runner rewinds
  pending --> refused: runner or hub refuses
  done --> pending: next press
  refused --> pending: next press
```

## The flow

```mermaid
sequenceDiagram
  participant P as Page (ChangeUndoTool)
  participant H as Hub (workbench)
  participant R as change-runner
  participant A as agent-runner
  P->>H: product/set-field x=20 (seq 40)
  H-->>R: applied
  R->>H: changes/report {kind: state, last: set x}
  P->>H: changes/undo {seq: 40} (seq 42)
  H-->>R: applied (action pending)
  R->>H: hub/rewind {seq: 39, step: undo, redo: 41} (seq 43)
  R->>H: changes/report {kind: undo, status: done, rewind: 43}
  R->>H: changes/report {kind: state, next: {seq: 43, target: 41}}
  P->>H: changes/redo {seq: 43} (seq 46)
  R->>H: hub/rewind {seq: 41, step: redo}
  R->>H: changes/report {kind: redo, status: done}
  Note over P,A: wish step: P sends agent/undo {wish}; A rewinds with {step: undo, redo: <agent/undo seq> - 1}
  Note over R,H: refusal: R reports status refused; the page shows "Not undone. <problem>"
```

## Failure modes

| Failure                                                  | Behavior                                                                                         | Recovery                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| A new change between the press and the runner            | The subsystem or the runner refuses (`seq` or step differs). No rewind.                          | The bar shows the new step; press again.  |
| A wish starts before the runner acts                     | Refused: `Stop the wish before you undo a change.` (or `redo`).                                  | Stop the wish, press again.               |
| The hub refuses the rewind                               | `refused` with the problems of the hub.                                                          | The line shows the problem.               |
| Two presses, or a key and a press                        | The first press makes the tool busy; the second sends nothing.                                   | None.                                     |
| The runner closes with an action pending                 | The next runner refuses it at the attach: `The workbench restarted.`                             | Press again.                              |
| A page closes inside a group                             | The group stays open: the source of that page has `limit: 'group'`. A new page has a new source. | Reload the page.                          |
| The redo target is before the record start               | No `next`.                                                                                       | None.                                     |
| A raw rewind into the window of a pending action (#2056) | The action stays pending; each press is refused with `An action is pending.`.                    | Restart the workbench. #2056 corrects it. |

Undo and redo are not idempotent: each input names one step `seq`, and a step that is gone is refused, so a repeated input changes nothing more.

## Examples

The page sets `x` from 10 to 20 (seq 40). The part:

```json
{ "last": { "kind": "change", "seq": 40, "first": 40, "source": "page-0123456789abcdef-input", "label": "set x" } }
```

The person presses Ctrl+Z with the focus on the entity list. The page sends `{"type":"changes/undo","payload":{"seq":40}}` (seq 42). The runner sends `{"type":"hub/rewind","payload":{"seq":39,"step":"undo","redo":41}}` (seq 43) and reports `done`. The bar shows `Undo` (disabled), `Redo: set x`, and the line `Undone: set x.`. Ctrl+Shift+Z sends `{"type":"changes/redo","payload":{"seq":43}}`, and the runner sends `{"type":"hub/rewind","payload":{"seq":41,"step":"redo"}}`.

A refusal: a different program saves `state.json` after the press. The line says `Not redone. The next change is not the same now.`

A limit: the person selects **Run** after the edit. The bar shows `Undo` (disabled) and the line `Undo stops at the start of the run.`.

The texts of the limits: `start`: `Undo stops at the start of the run.`; `packages`: `Undo stops at a change of the packages.`; `result`: `Undo stops at the result of a script or a task.`; `wish`: `Undo stops at a wish.`; `record`: `The record no longer holds the change before.`; `group`: `A change is in progress.`.

## UI

The option: the bar of #1591 keeps its place, its section, and its tokens, and gets a second button. The buttons name the step, so the line holds only a reason, a limit, or a result.

```
+-----------------------------------------------------------------------+
| [Undo: set x] [Redo: add Hero]   Undone: set y.                        |  <- UndoBar (section "Changes")
+-----------------------------------------------------------------------+
| [Undo] [Redo]   Undo stops at the start of the run.                    |  <- no step, a limit
+-----------------------------------------------------------------------+
```

- Components: two `Button` of `ui` (default variant). Text: `text-small`; `text-fg-muted` for the note and a done line; `text-danger-text` for a refusal line. Border `border-b border-line`, padding `px-4 py-2`. No new token.
- States: both steps; an undo step only; a redo step only; no step (`No change to undo.`); a limit; a disabled reason (`A wish runs.`, `Not connected.`); busy (the pressed button loading, the other disabled); a done line; a refusal line. Light and dark.
- `aria-keyshortcuts`: `Control+Z` on `Undo`, `Control+Shift+Z Control+Y` on `Redo`.
- Narrow (below 640 px): `flex-wrap` for the buttons and the line; the line wraps with `break-words`.
- Keyboard and focus: both buttons are in the tab order. After a done press, the focus stays on the pressed button when it is enabled, else it goes to the section (`tabIndex` -1). A key does not move the focus. The lines are in an `aria-live='polite'` element.
- The tool renders nothing when the port reads no part `changes`.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                                                              |
| ---------------------------------- | --------- | ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-hub`           | private   | minor | The rewind mark and its check, `hubInputs.rewind(seq, mark?)`.                                                                   |
| `@thrashplay/wishem-agent`         | private   | major | The part `changes` has a new form (`ChangeUndo` and `last.items` are gone); the walks, the labels, the redo, the wish undo mark. |
| `@thrashplay/wishem-workbench-app` | private   | minor | `UndoBar`, `ChangeUndoTool`, the keys, the group marks, the style guide.                                                         |

Each dependent of these packages that `check-change.mjs` names gets a patch in the changeset of its task.

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes closes each construct and process that it starts, also on a failure.
- Each new test with a real workbench or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test of a restore uses a history in which each restored value differs from the current value (10, 20, 30 for three changes).
- A server that a test starts uses port 0 or the ports that `test:ui` selects, never a port of `docs/flow/ports.md`.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.

## The test guide

Each step is an automated test, except step 6. The results are the results after the change.

1. The mark. `nodejs/wishem/hub/src/hub.rewind.test.ts`: each scenario of "A rewind can carry the mark of an undo control".
2. The walks and the labels. `nodejs/wishem/agent/src/changes/last-step.test.ts`, `next-step.test.ts`, `step-label.test.ts`: each rule of D2 to D5.
3. The runner. `nodejs/wishem/agent/src/changes/attach.test.ts`: undo, redo, three undos and three redos, a new change drops `next`, the redo of a wish undo, each refusal.
4. The workbench. `nodejs/wishem/workbench-app/src/start.change-undo.guide.test.ts`: a real workbench; `x` 10 to 20 undo and redo in `state.json` and in the construct `play` while it runs; an added entity; a code save through `/@wishem/code/save`; three changes, three undos, three redos.
5. The page. `nodejs/wishem/workbench-app/tests/undo-keys.guide.spec.ts`: Ctrl+Z and Ctrl+Shift+Z after a field edit; Ctrl+Z in the box changes only the text; a new change disables `Redo`.
6. The test guide of the milestone. The section "Undo and redo" of `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`.
7. The style guide. `test:ui --project=style-guide --grep "undo-bar"` in `nodejs/wishem/workbench-app`.

## Risks / Trade-offs

- [A save of two values of one asset file sends two inputs, so it is two steps.] → Only an asset with two image fields of one file does this. Two presses undo it.
- [A step of a stop input blocks the undo of each earlier step.] → The bar names the limit. A person sees why.
- [The label of a removal after a restart has no name.] → The record does not survive a restart, so the list is empty after it.
- [Ctrl+Z on the stage acts on the workbench, not on the game.] → The issue gives this rule. A game key with Ctrl is rare.

## Migration Plan

None. The part `changes` is in memory. Its old form has no reader after the change.

## Open owner decisions

Each item is a recommendation. The apply follows it unless the owner decides otherwise.

1. **An undo over a wish into earlier hand changes.** Recommendation: no. The walk stops with `Undo stops at a wish.`. Reason: the rewind would remove the entries of the wish dock, and the agent runner keeps them only for its own undo. This includes a wish that is undone: the report of its undo is a live `agent/` input, so the walk gives `limit: 'wish'` for each earlier hand change until a redo of the wish.
2. **A wish step with a hand change inside the wish.** Recommendation: no step, `limit: 'wish'`, and `Undo last wish` with its list of later changes stays the control for it.
3. **The keys on macOS.** Recommendation: Ctrl only, as the run keys. Cmd+Z is a follow-up.
4. **A stop at `update/send` and `tasks/`.** Recommendation: yes (FR-M3). A rewind over a result of a script or a task removes it with no note.
