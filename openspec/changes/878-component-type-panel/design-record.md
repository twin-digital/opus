# Design record

This file holds the text that no implementer needs: the options, the alternatives, the reconciliation, and the open bugs. `design.md` holds the decisions.

## The brainstorm

The planner did the brainstorm alone, with no question to the owner (the brief of the plan). The question rule: ask only when more than one option is correct, none is clearly better, a user sees it, and a later change is very difficult. No decision of this change meets each condition. Each one below is easy to change later.

## The layout of the panel (UI)

1. **In place of the product panel, in the same column (selected).** The code has the width of the column (608 pixels at 1280). The run area and the wish dock stay in view. The product panel stays mounted, so the selection and the selection of a wish stay.
2. **In place of the inspector, inside the product panel.** The panel would be 320 pixels wide at 1280, and the code would need a horizontal scroll at each line. Rejected.
3. **A dialog over the page.** The stage and the wish dock would be under the dialog, and #870 says that the panel is a part of the shell, as the product panel is. Rejected.

The order of the rows: the sketch of #870 puts `Script`, `Views`, and `Used by` below the tabs. This change puts all rows above the tabs, so the content of a tab is at the end and can grow. A small change if the owner wants the sketch order.

## The views row

The `Views` row shows the React views that the workbench holds (R4). The PixiJS views of other renderers are not in the code part. The lead agent records this on #878 and opens a follow-up issue for the views of other renderers.

## The send label

`Make a wish` (D1). `Make it` would need a prop of the label in `PromptBox` (a change of a W1 component and its spec "The prompt box SHALL NOT know what a wish does") for a label that only the **Proposed** sketch names.

## The status

- **From the record (`lastCodeChange` of `code-state.ts`).** The record starts empty at each start, so each script would be "start" after a restart, and the page does not read the record. Rejected: the status must last.
- **A SHA-256 digest.** `crypto.subtle.digest` is asynchronous in the page, and `node:crypto` is not in the root entry of `scripts`. The status is not a security check. Rejected for FNV-1a of 64 bits.
- **The mark only for a wish of a component type.** A wish from the wish box that changes a script would then give `Hand-written`, which is false. Rejected: `From wish` means that a wish wrote the code last.
- **The system sets the mark at the end of each done wish of a component type**, also when the agent did not write. It needs a write after the close of the session. Rejected: the guide tells the agent to call `writeScript` (D5).
- **The mark covers only the code, and the start write keeps it.** A stored wish with no write after it (stop, failure, a model that skips `writeScript`) would show `From wish` for code that does not follow the new text. Rejected (R2): the mark covers the stored wish and the code, so that state shows `Hand-written` (or `None`).
- **The start write removes `wishCode`.** Same result for the status, but an undo of the start write would need the mark again. Rejected for the mark that covers both.

## Where the wish of the designer is written

- **One input of the page that writes the sidecar, then `agent/wish`.** A type with no script has no sidecar, and a sidecar with no code file is an error of the scripts. Two inputs are also two steps of undo. Rejected.
- **Only in `writeScript`.** When the agent writes no code (the code agrees), the new text would be lost. Rejected for the start write of D4 plus the write of D3 for a new script.
- **A new input type `agent/store-wish`.** A second path for the same file, outside the code part. Rejected.

## The rule of the wish of the agent

"A type that it makes from the wish box" is read as: a component type that a live input of the same wish added. A script for an existing type with no stored wish gets no wish of the agent. This is the strict reading of #870 and of the brief.

## Reconciliation with the archived changes

- #1013: the sidecar is a file of the code part, so the stored wish needs no new field (design record of #1013, line "#878 (needs this change)").
- #1015: `writtenSidecar` keeps the other keys of the state (the stored wish of #878); this change adds the mark and the rules of `wish`. Three requirements of `wishem/agent/code-write` change their scenarios because the mark changes the sidecar of each write of a script.
- #876: `WishPlace` `component-type` and its cap of 200 characters exist; the prompt line exists.
- #877: the panel uses `lastTurns`, `agentInputs`, `outcomeText`, the remount of the box, and the test adapter of the wish box.

## Open bugs that touch the same files or behavior

- **#1205** (`check-code.test.ts` fails under load). The agent test runs of Tasks 2 and 3 include it. A failure of that test only is not a failure of the task.
- **#1215** (the write tools guide test, a position one too high under load). This change changes `writeScript` (the sidecar now changes on each write). The implementer of Task 2 runs `start.write-tools.guide.test.ts` and updates each expected file list; it does not fix the flake. If the change of the files list changes the positions, the report says so.
- **#1213** (asset files lose a save). Not touched: the stored wish is in a code file, and the code storage already uses `prepareChange`.
- **#1063, #1039** (the e2e servers stay after a timeout). The new mode `--type-panel` is one more server of the same kind. Not fixed here; the mode removes its folders at a normal stop, as `--wish-box` does.
- **#1085** (a pause behind a rewind). The status `Error` reads the fault of the part; it shows what the part holds. Not fixed here.
- **#1007** (a component field after a refused selection). The inspector changes only the legend. Not touched.

## What was not run

The plan ran no step of the test guide: the behavior is not on `main`. The FNV-1a value of the empty text is the offset basis of the algorithm. The run area in the mode `--type-panel` comes from the mode `--wish-box`, whose Playwright test presses `Run`.
