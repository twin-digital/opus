# Ledger

Plan of #1850. Base: `origin/main` at `281e35ffa`.

## Decisions of the planner

- Ruling: one change with 3 tasks. No part merges alone: Task 2 needs the field of Task 1, and Task 3 describes the behavior of Task 2.
- Ruling: the views folder of a project is `workbench/views/react/` (D1). The issue left this open. The form follows `product/views/react/`, and the start already supports a project views folder. Cost if wrong: one path in one package and in the docs.
- Ruling: no copy of the built-in views into the project. The page merges the built-in views and the project views (D1).
- Ruling: `writeViews: false` stays an option of `runWorkbench`. The specs of `code-state` and `start` name the option, not `wishem workbench`.

## Progress

Worktree: `.claude/worktrees/1850-apply`, branch `1850-apply`, base `0280cab26`.

- T1: done, review T1-M1 fixed (text-only), no re-review
- T1 pushed fb627b3ce, draft PR #1926
- T2: done; I1,I3,I4 fixed (2 rounds), I2 escalated (guide test: not run: UI run), 3 Minor deferred
- T3: done; I1 and M1 fixed (text-only), M2 deferred. All 3 tasks done; gate runner: run project.guide.test.ts 5 times (gate: run 5 times, see triage), check T2-I2 limits, run the milestone guide
- Gate 2: guide test `project.guide.test.ts` run 5 times with no CI and 1 time with CI=1, 8 of 8 pass each; step 12 takes 2.9 to 3.0 s (limit sum 106 s). A run with the views folder broken on purpose fails 4 of 8, and passes after the restore. Milestone guide: not run: no secret pixellab.
