# Design

## Context

The hub of the workbench construct records each input. The input `hub/rewind` returns the joined state to the state after an earlier input. The storage subsystems then write the model files, the code files, and the asset files of that state, and keep a copy of each hand edit that the rewind replaces (`.wishem/replaced/`). The product construct gets the restored values. So a rewind is the undo; only the control is missing.

`Undo last wish` (`agent/undo`) is the model to follow: a model subsystem holds the state that the page reads, and a runner reads the record (`hub.record()`), decides the target, and sends `hub/rewind`. The functions `liveInputs` and `itemsOf` of `agent/src/runner/undo.ts` already walk the record and name a change.

The page cannot read the record. So the runner tells the page which change an undo removes.

## Goals / Non-Goals

Goals: a person undoes the last change that no wish made with one button. The change can come from the page (a field, an entity, an import), from an editor of code in the page, or from a different program that saved a file of the project folder. Each further press undoes the change before it.

Non-goals: redo, keys, a mark of the limits of a step in the record, one list for wishes and changes (#1655). An undo of a change of the packages or of a start of a product construct.

## Decisions

### D1: The subsystem `changes` in the agent package

The agent package owns the record walk of the wish undo. The new code goes next to it, in `agent/src/changes/`. The part `changes` is separate from the part `agent`, so the wish list does not change. #1655 can join the two lists later.

### D2: A change step

A **change input** is an input whose type starts with `store/`, `product/`, `code/`, or `product-code/`. A **blocking input** is an input that `isLaterType` of `undo.ts` gives as a later change and that is not a change input and not `bytes/` (for example `constructs/start`, `packages/add`). A **wish source** is a source for which `isWishId` is true. A **page source** matches `^page-[0-9a-f]{16}-input$`.

`lastStep(live, startSeq)` walks the live inputs (`liveInputs(record)`) from the end:

1. Skip each input that is not a change input and not a blocking input. This skips `bytes/`, reports, and `hub/rewind`.
2. The first other input is `C`. When `C` is a blocking input, or its source is a wish source, there is no step.
3. When the source `S` of `C` is a page source, the step is `C` only.
4. Else the step goes back from `C` over each live input. Each input of the source `S` is in the step. The walk skips each input of another source that rule 1 skips (for example `changes/report` and `bytes/` of other sources). It stops at the first change input or blocking input of another source.
5. `first` is the first input of `S` in the step. When `first.seq - 1 < startSeq`, there is no step (the record no longer holds the state before it).
6. When a live input whose type starts with `agent/` (for example `agent/wish`, `agent/report`, `agent/ask`, `agent/undo`) has a `seq` after `first - 1`, there is no step. The rewind would change the part `agent`: it would remove the entry of a wish, or return an ended entry to `running`.

The step is `{ seq: C.seq, first: first.seq, source: S, items }`. `items` are the names that `itemsOf` gives for each input of the step that `isLaterType` accepts, each name one time, in the order of the record.

Reason for rule 4: one save of an asset file gives `bytes/add` and one `product/set-field` for each value that holds the old hash, all from the source `files`, each with its own submit. The runner can send `changes/report` between two of them. The undo must remove all of them. A page sends one input for each action, so rule 3 keeps each action one step.

### D3: The input `changes/undo`

The page sends `changes/undo` with `{ seq }`, the `seq` of the step that the part shows. The subsystem refuses the input when `seq` is not an integer, when the part has no step, when `seq` is not the `seq` of the step, or when an undo is pending. Else it sets `undo` to `{ seq: <input seq>, step: <seq>, status: 'pending' }`.

`changes/report` with kind `'undo'` from `change-runner` sets `undo` to the report without `kind`. It does no check against the current `undo`: after the rewind, the part `changes` holds the state before the step, with no pending undo.

### D4: The runner

`attachChangeUndo({ hub, log })` attaches an output reader and the input subsystem `change-runner`. It handles each applied input in one chain, in order:

- After each applied change input, blocking input, `hub/rewind`, and `agent/` input, it computes `lastStep` (one record walk for each of these inputs, not for each input). When the result differs from `last` of the part (compare `seq`, `first`, and `items`), it sends `changes/report` with `{ kind: 'last', last? }`. At the attach, it does the same one time. When the part holds a pending undo at the attach, the runner refuses it with `The workbench restarted.`
- For an applied `changes/undo` that the part holds as pending, it computes `lastStep` again. It refuses with `Stop the wish before you undo a change.` when an entry of the part `agent` runs or stops. It refuses with `The last change is not the same now.` when the step differs from `undo.step`. Else it sends `hub/rewind` to `first - 1`, and reports `done` with `step` and `rewind` (the `seq` of the rewind), or `refused` with `step` and the problems of the hub.

Only the source `change-runner` can send `changes/report`.

## Interfaces

Package `@thrashplay/wishem-agent`, exported from `src/index.ts`:

```ts
export const CHANGES_ID = 'changes'
export const CHANGE_RUNNER_ID = 'change-runner'

export interface ChangeStep {
  seq: number // the seq of the last change input of the step
  first: number // the seq of the first input of the step
  source: string
  items: readonly string[]
}

export interface ChangeUndo {
  seq: number // the seq of the input changes/undo
  step: number // the seq of the step that the undo removes
  status: 'pending' | 'done' | 'refused'
  problem?: string
  rewind?: number
}

export interface ChangesPart {
  last?: ChangeStep
  undo?: ChangeUndo
}

export type ChangesReport =
  | { kind: 'last'; last?: ChangeStep }
  | { kind: 'undo'; seq: number; step: number; status: 'done' | 'refused'; problem?: string; rewind?: number }

export const lastStep: (live: readonly RecordedInput[], startSeq: number) => ChangeStep | undefined
export const createChangeList: () => ModelSubsystem<ChangesPart>
export const changesInputs: {
  undo: (seq: number) => Input
  report: (payload: ChangesReport) => Input
}
export interface ChangeUndoOptions {
  hub: Hub
  log?: (line: string) => void
}
export const attachChangeUndo: (options: ChangeUndoOptions) => { close: () => Promise<void> }
```

`agent/src/runner/undo.ts` exports `itemsOf` and `isLaterType` for `lastStep`.

Package `@thrashplay/wishem-workbench-app`:

```ts
// src/components/UndoBar.tsx
export interface UndoBarProps {
  items?: readonly string[] // the items of the step; no value: no step
  disabledReason?: string // for example 'A wish runs.' or 'Not connected.'
  busy: boolean
  line?: string // 'Not undone. <problem>'
  onUndo: () => void
}
export const UndoBar: (props: UndoBarProps) => JSX.Element

// src/tools/ChangeUndoTool.tsx
export const ChangeUndoTool: (props: { port: PagePort; input: InputPort | undefined }) => JSX.Element | null
```

## The flow

```mermaid
sequenceDiagram
  participant P as Page (ChangeUndoTool)
  participant H as Hub (workbench)
  participant R as change-runner
  participant S as Storage subsystems
  S->>H: product/set-field (hand edit of gem.png)
  H-->>R: applied
  R->>H: changes/report {kind: last, last}
  H-->>P: part changes.last
  P->>H: changes/undo {seq}
  H-->>R: applied (undo pending)
  R->>H: hub/rewind {seq: first - 1}
  H-->>S: applied rewind: write the old files
  R->>H: changes/report {kind: undo, step, status: done}
  H-->>P: part changes.undo done, new last
  Note over R,H: refusal path: R sends status refused with the problem; the page shows "Not undone. <problem>"
```

## Failure modes

| Failure                                                 | Behavior                                                                                                     | Recovery                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| A new change arrives between the press and the undo     | The subsystem or the runner refuses (`seq` or step differs). No rewind.                                      | The bar shows the new step; the person presses again.                                         |
| A wish starts before the runner acts                    | The runner refuses: `Stop the wish before you undo a change.`                                                | Stop the wish, then press again.                                                              |
| The hub refuses the rewind                              | The runner reports `refused` with the problems of the hub.                                                   | The line shows the problem.                                                                   |
| Two presses                                             | The button shows its loading state and sends one input. A second input is refused while the undo is pending. | None needed.                                                                                  |
| The runner closes with an undo pending                  | The undo stays pending until the next start.                                                                 | The new runner refuses a pending undo that it finds at the attach: `The workbench restarted.` |
| The record no longer holds the state before the step    | No step: the button is disabled.                                                                             | None.                                                                                         |
| A wish input or a wish report comes after a hand change | No step (rule 6): the rewind would change the part `agent`. The button is disabled.                          | None. #1655 joins the wish list and the change list.                                          |

The undo is not idempotent: each `changes/undo` names one step `seq`, and a step that is gone is refused, so a repeated input removes nothing more.

## Examples

The person saves a green image over `assets/gem.png`. The part:

```json
{ "last": { "seq": 41, "first": 40, "source": "files", "items": ["the asset bytes", "the model of the product"] } }
```

`bytes/add` is in the step, so `itemsOf` names it. The page shows `Last change: the asset bytes, the model of the product.` The person presses `Undo last change`. The page sends `{"type":"changes/undo","payload":{"seq":41}}`. After seq 41 the runner sent `changes/report` (seq 42), so the input `changes/undo` is seq 43. The runner sends `{"type":"hub/rewind","payload":{"seq":39}}` (seq 44) and reports `{ "kind": "undo", "seq": 43, "step": 41, "status": "done", "rewind": 44 }` (seq 45). `gem.png` is red again; the terminal says `wishem: product: the rewind replaced hand edits of assets/gem.png. ...`.

A refusal: a wish starts after the press. The line says `Not undone. Stop the wish before you undo a change.`

## UI

The option: a bar of its own below the views of the app bar, so that the control is in view with each tab and each width. The wish dock and the run controls stay as they are. #1655 adds `Redo` to the same bar.

```
+-----------------------------------------------------------------------+
| wishem.  My game                                                       |  <- views (app bar)
+-----------------------------------------------------------------------+
| [Undo last change]  Last change: the model of the product.             |  <- UndoBar (section "Changes")
|                     Not undone. The last change is not the same now.   |  <- only after a refusal
+-----------------------------------------------------------------------+
| product panel ...                         | run ...                    |
```

- Components: `Button` of `ui` (default variant, `size` of the run controls). Text: `text-small`, `text-fg-muted` for the line, `text-danger-text` for `Not undone.`. Border: `border-b border-line`, padding `px-4 py-2`. No new token.
- States: a step (enabled, line `Last change: <items>.`); no step (disabled, line `No change to undo.`); a wish runs (disabled, line `A wish runs.`); not connected (disabled, line `Not connected.`); busy (loading); refused (enabled or disabled as above, plus the danger line). Light and dark.
- Height: the bar takes height from the stage, and the stage keeps at least 212 px.
- Narrow (below 640 px): the line goes below the button (`flex-wrap`). The line wraps with `break-words`.
- Keyboard and focus: the button is in the tab order. After a done undo, the focus stays on the button when it is still enabled. Else the focus goes to the section (`tabIndex` -1). The lines are in an `aria-live='polite'` element.
- The tool renders nothing when the port reads no part `changes`.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                               |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | The subsystem `changes`, `lastStep`, the runner, the exports.                                     |
| `@thrashplay/wishem-workbench-app` | private   | minor | The start script adds the subsystem and the runner; `UndoBar`; `ChangeUndoTool`; the style guide. |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes closes each construct and process that it starts, also on a failure.
- Each new test with a real workbench or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A server that a test starts uses port 0 or the ports that `test:ui` selects, never a port of `docs/flow/ports.md`.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.

## The test guide

Each step is an automated test, except step 4. The results are the results after the change.

1. The rule of a step. `nodejs/wishem/agent/src/changes/last-step.test.ts`: each rule of D2 gives the expected step or no step.
2. The runner. `nodejs/wishem/agent/src/changes/attach.test.ts` and `nodejs/wishem/agent/src/changes/change-list.test.ts`: with an in-process hub, a hand change gives `last`, `changes/undo` rewinds to `first - 1`, and each refusal of D3 and D4 shows.
3. The workbench. `nodejs/wishem/workbench-app/src/start.change-undo.guide.test.ts`: a real workbench; a saved image, a code file, and a field of the page each undo to the old content.
4. The test guide of the milestone. `nodejs/wishem/docs/milestones/assets.md` section 4 uses the button `Undo last change` in place of the raw rewind, and has no known fault.
5. The style guide. `test:ui --project=style-guide --grep "undo-bar"` in `nodejs/wishem/workbench-app`: the screenshots and axe in light and dark.

## Risks / Trade-offs

- Rule 4 of D2 joins two saves of one program that come with no change input and no blocking input of another source between them. #1655 decides a mark in the record for the limits of a step.
- The bar names a change with the coarse names of `itemsOf` (for example `the model of the product`). #1655 names the step (`Undo: set x`).

## Migration Plan

None. The part is new, and a construct with no runner has no bar.
