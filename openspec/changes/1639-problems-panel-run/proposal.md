---
issue: https://github.com/twin-digital/opus/issues/1639
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A fault of a running script shows only in the run area and in the inspector, and its message names no line (finding F6 of the review #1613). A script that waits for a field shows only in the inspector. A task that fails shows only in a product view that reads `TaskStatus`. A person who looks for the cause of a fault must know where each kind of message shows. The owner asked on 2026-12-08 for one table of the problems (marker issue #1634). This change adds the problems of the run to the problems panel (#1636), next to the problems of the model files and of the views (#1638).

## What Changes

- The fault of a script in the part `update` gets the line of the throw in the code file of the script, when the stack of the error names that file. The stack text stays in the process.
- The page makes rows of the run from the stage link: one error row for a held fault (with the file and the line), one warning row for each script that waits for a field (with the sidecar file), and one error row for each task that failed (part `tasks`). Each row names its entity and component, or its component type.
- The page makes one error row for the run state `Failed` when no other row holds the same fault.
- A row leaves when its cause leaves the part: after Resume, when the field comes back, at the next result of the task, and at Stop.
- No row holds an absolute path or a stack. The page adds no row for a failed reload of the scripts (#1637 gives that row).
- The callouts, the badge `Script error`, and Resume do not change.
- The style guide, the specifications, the READMEs, the designer guide, and the test guide of the milestone give the rows of the run.

## Capabilities

### New Capabilities

- `wishem/workbench/run-problems`: the rows of the run in the problems panel, their values, when they leave, and the rules for paths and stacks.

### Modified Capabilities

- `wishem/update/update-subsystem`: a new requirement: the fault of a handler has the line of the throw.
- `wishem/workbench/problems-panel`: the requirements "The panel follows the part" and "Only a failed task of the workbench gives a row" name the rows of the run. The row of a failed task of the product is in `wishem/workbench/run-problems`.

## Impact

- Packages: `update` (`ScriptFault.line`) and `workbench-app` (the rows, one stage link for the page, the style guide, the browser test guide). `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` depend on `workbench-app` and get a patch. Each dependent of `update` gets a patch.
- No new process, store, package, or part. The page component "Problems panel" of the architecture document also reads the stage link.
