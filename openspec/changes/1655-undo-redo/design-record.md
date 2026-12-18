# Design record

This file holds text that no implementer needs. The review of the plan and the final review read it.

## Open work in the same files

On 2026-12-17 these planned changes, with no task done, edit files of this change:

| File                                                       | Changes                |
| ---------------------------------------------------------- | ---------------------- |
| `workbench-app/src/Page.tsx` (not edited by this change)   | 1636, 2140, 2147       |
| `workbench-app/tests/style-guide.spec.ts`                  | 1448, 1636             |
| `nodejs/wishem/docs/designer-guide.md`                     | 1448, 1636, 2090, 2140 |
| `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` | 1448, 1636             |
| `agent/src/runner/attach.ts`                               | 2269                   |

Only the merge order applies: the change that merges second merges the code of the other and keeps its behavior.

## Related issues

- #2070 (Task, R1 Tech Debt): this change covers FR-M2 (one input for each step, no join over a rewind). FR-M3 is covered for `update/send`, `tasks/`, and `packages/install`. `packages/lock` and `packages/report` stay quiet (D2 gives the reason). The comment that closes #2070 gives this ruling. Close #2070 with the merge.
- #2056 (Task, R1 Tech Debt): not covered. The runner keeps the gap for a raw rewind into the window of a pending action. The field is `action` after this change, so the text of #2056 needs that name.
- #2174 (Bug): the focus race of `tests/structure.guide.spec.ts`. This change edits that file only to make the button names exact. It does not fix the race.
- No other open issue of the type `Bug` touches these files or this behavior.

## Alternatives

- **The mark as a field of each input in the hub** (`Input.group`). Rejected: it changes the hub, the link messages, and `sendInput` of the renderer. `changes/group` is an input of a subsystem that the workbench already has.
- **The redo target from the reports of the runners.** Rejected: the walk would parse two report forms, and a runner that stops between its rewind and its report leaves no mark. The mark in the rewind is in the same input.
- **The redo target as the input before the rewind.** Rejected: that state holds the pending action, so a redo would leave the action pending (see D1).
- **The change runner forwards the undo of a wish step to `agent/undo`.** Rejected: the runner would wait in its chain for an event that its own chain must handle. The page sends `agent/undo` as `Undo last wish` does.
- **Keep rule 4 of #1591 for the source `files`.** Rejected: it joins two saves (FR-M2). The storage sends one change input for each save of a file; only an asset with two image fields of one file sends two.
- **A stop at `packages/lock` and `packages/report`.** Rejected: the package storage sends them after a reload of the scripts, so each code save would have no undo.
- **One input type for undo and redo.** Rejected: two inputs give two refusal texts and two checks with no flag.

## The brainstorm

The planner does the brainstorm alone (`autonomous-flow.md`, "How a change is made"). The UI option keeps the bar of #1591 and its tokens and adds a second `Button`, with no new token. The open owner decisions are in design.md, each with a recommendation.
